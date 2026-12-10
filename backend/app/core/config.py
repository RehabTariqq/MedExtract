import os
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017").strip()
DATABASE_NAME = os.getenv("DATABASE_NAME", "medextract").strip()

GROQ_API_KEY = os.getenv("GROQ_API_KEY", "").strip()
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b").strip()
COHERE_API_KEY = os.getenv("COHERE_API_KEY", "").strip()

JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY", "").strip()

QDRANT_URL = os.getenv("QDRANT_URL", "").strip()
QDRANT_API_KEY = os.getenv("QDRANT_API_KEY", "").strip()
QDRANT_HOST = os.getenv("QDRANT_HOST", "localhost").strip()
QDRANT_PORT = int(os.getenv("QDRANT_PORT", "6333"))

# Comma-separated list of allowed browser origins
CORS_ORIGINS = [
    o.strip().rstrip("/")
    for o in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,https://medextract-frontend.onrender.com",
    ).split(",")
    if o.strip()
]
