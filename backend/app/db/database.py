from __future__ import annotations

import asyncio
import logging

import certifi
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo.errors import PyMongoError

from app.core.config import DATABASE_NAME, MONGO_URI
from app.db.local_store import LocalSQLiteStore

logger = logging.getLogger("medextract.db")

_client_kwargs: dict = {
    "serverSelectionTimeoutMS": 3000,
    "connectTimeoutMS": 3000,
    "socketTimeoutMS": 20000,
}

# Python 3.12 slim / Linux containers often need certifi's CA bundle for MongoDB Atlas TLS
if MONGO_URI.startswith("mongodb+srv://") or "tls=true" in MONGO_URI.lower() or "ssl=true" in MONGO_URI.lower():
    _client_kwargs["tlsCAFile"] = certifi.where()

client = AsyncIOMotorClient(MONGO_URI, **_client_kwargs)
_mongo_db = client[DATABASE_NAME]
_local_store: LocalSQLiteStore | None = None
_use_fallback: bool | None = None
_probe_lock: asyncio.Lock | None = None


def _get_local_store() -> LocalSQLiteStore:
    global _local_store
    if _local_store is None:
        _local_store = LocalSQLiteStore()
    return _local_store


async def _ensure_backend() -> bool:
    """Return True if MongoDB is active, False if local SQLite fallback should be used."""
    global _use_fallback, _probe_lock
    if _use_fallback is not None:
        return not _use_fallback
    if _probe_lock is None:
        _probe_lock = asyncio.Lock()
    async with _probe_lock:
        if _use_fallback is not None:
            return not _use_fallback
        connected, err = await check_connection_status()
        if connected:
            _use_fallback = False
            logger.info("Using MongoDB database '%s'", DATABASE_NAME)
        else:
            _use_fallback = True
            logger.warning("MongoDB unreachable (%s); using local SQLite fallback", err)
        return not _use_fallback


class _SmartCursor:
    def __init__(self, collection: _SmartCollection, filt: dict | None):
        self._collection = collection
        self._filt = filt
        self._sort_args: list[tuple[str, int]] = []
        self._limit_val: int | None = None
        self._inner = None
        self._yielded = False

    def sort(self, key: str, direction: int = 1):
        self._sort_args.append((key, direction))
        return self

    def limit(self, count: int):
        self._limit_val = count
        return self

    def _build_cursor(self, target):
        cursor = target.find(self._filt)
        for key, direction in self._sort_args:
            cursor = cursor.sort(key, direction)
        if self._limit_val is not None:
            cursor = cursor.limit(self._limit_val)
        return cursor.__aiter__()

    def __aiter__(self):
        self._inner = None
        self._yielded = False
        return self

    async def __anext__(self):
        global _use_fallback
        if self._inner is None:
            target = await self._collection._target()
            self._inner = self._build_cursor(target)
        try:
            item = await self._inner.__anext__()
            self._yielded = True
            return item
        except PyMongoError as e:
            if self._yielded:
                raise
            logger.warning("MongoDB cursor failed (%s); switching to SQLite fallback", type(e).__name__)
            _use_fallback = True
            self._inner = self._build_cursor(_get_local_store()[self._collection._name])
            item = await self._inner.__anext__()
            self._yielded = True
            return item


class _SmartCollection:
    def __init__(self, name: str):
        self._name = name

    async def _target(self):
        if await _ensure_backend():
            return _mongo_db[self._name]
        return _get_local_store()[self._name]

    async def find_one(self, filt: dict | None = None):
        global _use_fallback
        target = await self._target()
        try:
            return await target.find_one(filt)
        except PyMongoError as e:
            logger.warning("MongoDB find_one failed (%s); switching to SQLite fallback", type(e).__name__)
            _use_fallback = True
            return await _get_local_store()[self._name].find_one(filt)

    async def insert_one(self, doc: dict):
        global _use_fallback
        target = await self._target()
        try:
            return await target.insert_one(doc)
        except PyMongoError as e:
            logger.warning("MongoDB insert_one failed (%s); switching to SQLite fallback", type(e).__name__)
            _use_fallback = True
            return await _get_local_store()[self._name].insert_one(doc)

    async def update_one(self, filt: dict, update: dict):
        global _use_fallback
        target = await self._target()
        try:
            return await target.update_one(filt, update)
        except PyMongoError as e:
            logger.warning("MongoDB update_one failed (%s); switching to SQLite fallback", type(e).__name__)
            _use_fallback = True
            return await _get_local_store()[self._name].update_one(filt, update)

    async def delete_one(self, filt: dict):
        global _use_fallback
        target = await self._target()
        try:
            return await target.delete_one(filt)
        except PyMongoError as e:
            logger.warning("MongoDB delete_one failed (%s); switching to SQLite fallback", type(e).__name__)
            _use_fallback = True
            return await _get_local_store()[self._name].delete_one(filt)

    def find(self, filt: dict | None = None) -> _SmartCursor:
        return _SmartCursor(self, filt)


class _SmartDatabase:
    def __getitem__(self, name: str) -> _SmartCollection:
        return _SmartCollection(name)


database = _SmartDatabase()


def get_storage_mode() -> str:
    if _use_fallback is True:
        return "local_sqlite_fallback"
    if _use_fallback is False:
        return "mongodb"
    return "pending"


async def check_connection() -> bool:
    connected, _ = await check_connection_status()
    return connected


async def check_connection_status() -> tuple[bool, str | None]:
    try:
        await client.admin.command("ping")
        return True, None
    except Exception as e:
        logger.warning("MongoDB connection error: %s: %s", type(e).__name__, e)
        return False, type(e).__name__