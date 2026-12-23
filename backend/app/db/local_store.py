"""Lightweight SQLite-backed fallback that mirrors the Motor collection API used by MedExtract."""
from __future__ import annotations

import copy
import json
import re
import sqlite3
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bson import ObjectId

DB_PATH = Path(__file__).resolve().parents[2] / "storage" / "medextract.db"


def _encode(value: Any) -> Any:
    if isinstance(value, datetime):
        dt = value if value.tzinfo else value.replace(tzinfo=timezone.utc)
        return {"__type__": "datetime", "value": dt.isoformat()}
    if isinstance(value, ObjectId):
        return {"__type__": "objectid", "value": str(value)}
    if isinstance(value, dict):
        return {k: _encode(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_encode(v) for v in value]
    return value


def _decode(value: Any) -> Any:
    if isinstance(value, dict):
        if value.get("__type__") == "datetime" and isinstance(value.get("value"), str):
            return datetime.fromisoformat(value["value"])
        if value.get("__type__") == "objectid" and isinstance(value.get("value"), str):
            return ObjectId(value["value"])
        return {k: _decode(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_decode(v) for v in value]
    return value


def _match_condition(val: Any, cond: Any) -> bool:
    if isinstance(cond, dict) and "$regex" in cond:
        if val is None:
            return False
        flags = re.IGNORECASE if "i" in str(cond.get("$options", "")) else 0
        return re.search(cond["$regex"], str(val), flags) is not None
    if isinstance(val, ObjectId) or isinstance(cond, ObjectId):
        return str(val) == str(cond)
    return val == cond


def _match_path(obj: Any, parts: list[str], cond: Any) -> bool:
    if not parts:
        return _match_condition(obj, cond)
    if isinstance(obj, list):
        return any(_match_path(item, parts, cond) for item in obj)
    if not isinstance(obj, dict):
        return False
    head = parts[0]
    if head not in obj:
        return False
    return _match_path(obj[head], parts[1:], cond)


def _matches(doc: dict, filt: dict | None) -> bool:
    if not filt:
        return True
    for key, cond in filt.items():
        if key == "$or":
            if not any(_matches(doc, sub) for sub in cond):
                return False
        elif not _match_path(doc, key.split("."), cond):
            return False
    return True


def _sort_key(val: Any):
    if val is None:
        return (0, 0.0, "")
    if isinstance(val, datetime):
        dt = val if val.tzinfo else val.replace(tzinfo=timezone.utc)
        return (1, dt.timestamp(), "")
    if isinstance(val, (int, float)):
        return (1, float(val), "")
    return (2, 0.0, str(val))


@dataclass
class _InsertOneResult:
    inserted_id: ObjectId


@dataclass
class _UpdateResult:
    matched_count: int
    modified_count: int


@dataclass
class _DeleteResult:
    deleted_count: int


class LocalCursor:
    def __init__(self, docs: list[dict]):
        self._docs = docs
        self._index = 0
        self._limit: int | None = None

    def sort(self, key: str, direction: int = 1) -> LocalCursor:
        self._docs.sort(key=lambda d: _sort_key(d.get(key)), reverse=(direction < 0))
        return self

    def limit(self, count: int) -> LocalCursor:
        self._limit = count
        return self

    def __aiter__(self) -> LocalCursor:
        self._index = 0
        return self

    async def __anext__(self) -> dict:
        cap = len(self._docs) if self._limit is None else min(len(self._docs), self._limit)
        if self._index >= cap:
            raise StopAsyncIteration
        item = self._docs[self._index]
        self._index += 1
        return item


class LocalCollection:
    def __init__(self, store: LocalSQLiteStore, name: str):
        self._store = store
        self._name = name

    async def find_one(self, filt: dict | None = None) -> dict | None:
        for doc in self._store.load_all(self._name):
            if _matches(doc, filt):
                return doc
        return None

    async def insert_one(self, doc: dict) -> _InsertOneResult:
        to_save = copy.deepcopy(doc)
        oid = to_save.get("_id")
        if not isinstance(oid, ObjectId):
            oid = ObjectId(str(oid)) if oid else ObjectId()
        to_save["_id"] = oid
        self._store.upsert(self._name, str(oid), to_save)
        return _InsertOneResult(inserted_id=oid)

    async def update_one(self, filt: dict, update: dict) -> _UpdateResult:
        for doc in self._store.load_all(self._name):
            if _matches(doc, filt):
                if "$set" in update:
                    for k, v in update["$set"].items():
                        doc[k] = copy.deepcopy(v)
                self._store.upsert(self._name, str(doc["_id"]), doc)
                return _UpdateResult(matched_count=1, modified_count=1)
        return _UpdateResult(matched_count=0, modified_count=0)

    async def delete_one(self, filt: dict) -> _DeleteResult:
        for doc in self._store.load_all(self._name):
            if _matches(doc, filt):
                self._store.delete(self._name, str(doc["_id"]))
                return _DeleteResult(deleted_count=1)
        return _DeleteResult(deleted_count=0)

    def find(self, filt: dict | None = None) -> LocalCursor:
        matched = [doc for doc in self._store.load_all(self._name) if _matches(doc, filt)]
        return LocalCursor(matched)


class LocalSQLiteStore:
    def __init__(self, db_path: Path = DB_PATH):
        db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(db_path), check_same_thread=False)
        with self._lock:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS documents (
                    collection TEXT NOT NULL,
                    id TEXT NOT NULL,
                    data TEXT NOT NULL,
                    PRIMARY KEY (collection, id)
                )
                """
            )
            self._conn.commit()

    def load_all(self, collection: str) -> list[dict]:
        with self._lock:
            rows = self._conn.execute(
                "SELECT data FROM documents WHERE collection = ?",
                (collection,),
            ).fetchall()
        return [_decode(json.loads(row[0])) for row in rows]

    def upsert(self, collection: str, doc_id: str, doc: dict) -> None:
        payload = json.dumps(_encode(doc))
        with self._lock:
            self._conn.execute(
                """
                INSERT INTO documents (collection, id, data)
                VALUES (?, ?, ?)
                ON CONFLICT(collection, id) DO UPDATE SET data = excluded.data
                """,
                (collection, doc_id, payload),
            )
            self._conn.commit()

    def delete(self, collection: str, doc_id: str) -> None:
        with self._lock:
            self._conn.execute(
                "DELETE FROM documents WHERE collection = ? AND id = ?",
                (collection, doc_id),
            )
            self._conn.commit()

    def __getitem__(self, name: str) -> LocalCollection:
        return LocalCollection(self, name)
