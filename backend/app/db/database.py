import logging

import certifi
from motor.motor_asyncio import AsyncIOMotorClient

from app.core.config import DATABASE_NAME, MONGO_URI

logger = logging.getLogger("medextract.db")

_client_kwargs: dict = {
    "serverSelectionTimeoutMS": 5000,
    "connectTimeoutMS": 5000,
    "socketTimeoutMS": 20000,
}

# Python 3.12 slim / Linux containers often need certifi's CA bundle for MongoDB Atlas TLS
if MONGO_URI.startswith("mongodb+srv://") or "tls=true" in MONGO_URI.lower() or "ssl=true" in MONGO_URI.lower():
    _client_kwargs["tlsCAFile"] = certifi.where()

client = AsyncIOMotorClient(MONGO_URI, **_client_kwargs)
database = client[DATABASE_NAME]


async def check_connection() -> bool:
    try:
        await client.admin.command("ping")
        return True
    except Exception as e:
        logger.warning("MongoDB connection error: %s: %s", type(e).__name__, e)
        return False