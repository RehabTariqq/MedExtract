import logging
import threading
import uuid
from contextlib import nullcontext
from pathlib import Path

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    FilterSelector,
    MatchValue,
    PayloadSchemaType,
    PointStruct,
    VectorParams,
)

from app.core.config import QDRANT_API_KEY, QDRANT_HOST, QDRANT_PORT, QDRANT_URL
from app.services.embedding_service import EMBEDDING_DIM

logger = logging.getLogger("medextract.qdrant")

COLLECTION_NAME = "medextract_chunks_v2"
LOCAL_QDRANT_DIR = Path(__file__).resolve().parents[2] / "storage" / "qdrant"

_client: QdrantClient | None = None
_client_mode: str = "pending"
_collection_ready = False
_lock = threading.Lock()
_local_io_lock = threading.Lock()


def get_qdrant_mode() -> str:
    return _client_mode


def get_qdrant_client() -> QdrantClient:
    """Create the Qdrant client lazily, falling back to local embedded Qdrant when no server is configured."""
    global _client, _client_mode
    if _client is not None:
        return _client
    with _lock:
        if _client is not None:
            return _client
        if QDRANT_URL:
            _client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY or None, timeout=15)
            _client_mode = "qdrant_cloud"
        elif QDRANT_HOST and QDRANT_HOST != "localhost":
            _client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT, timeout=15)
            _client_mode = "qdrant_server"
        else:
            # Check if a local Qdrant server is running; otherwise use Qdrant's built-in local storage.
            try:
                probe = QdrantClient(host=QDRANT_HOST or "localhost", port=QDRANT_PORT, timeout=2)
                probe.get_collections()
                _client = probe
                _client_mode = "qdrant_server"
            except Exception:
                LOCAL_QDRANT_DIR.mkdir(parents=True, exist_ok=True)
                _client = QdrantClient(path=str(LOCAL_QDRANT_DIR))
                _client_mode = "local_embedded"
                logger.info("No external Qdrant server configured; using local embedded Qdrant at %s", LOCAL_QDRANT_DIR)
        return _client


def ensure_collection() -> None:
    global _collection_ready
    if _collection_ready:
        return
    qdrant = get_qdrant_client()
    existing = {c.name for c in qdrant.get_collections().collections}
    if COLLECTION_NAME not in existing:
        qdrant.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=EMBEDDING_DIM, distance=Distance.COSINE),
        )
    try:  # Qdrant Cloud needs an index to filter on a field efficiently
        qdrant.create_payload_index(
            collection_name=COLLECTION_NAME,
            field_name="document_id",
            field_schema=PayloadSchemaType.KEYWORD,
        )
    except Exception:
        pass  # already exists
    _collection_ready = True


def upsert_chunks(chunks: list[dict], embeddings: list[list[float]]) -> None:
    if not chunks:
        return
    ensure_collection()
    qdrant = get_qdrant_client()
    points = [
        PointStruct(
            # Deterministic id: re-processing the same chunk overwrites instead of duplicating
            id=str(uuid.uuid5(uuid.NAMESPACE_URL, chunk["chunk_id"])),
            vector=vector,
            payload={
                "chunk_id": chunk["chunk_id"],
                "document_id": chunk["document_id"],
                "page_number": chunk["page_number"],
                "text": chunk["text"],
            },
        )
        for chunk, vector in zip(chunks, embeddings)
    ]
    lock = _local_io_lock if _client_mode == "local_embedded" else nullcontext()
    with lock:
        for i in range(0, len(points), 64):
            qdrant.upsert(collection_name=COLLECTION_NAME, points=points[i : i + 64])


def search_similar(query_vector: list[float], document_id: str | None = None, top_k: int = 5):
    ensure_collection()
    qdrant = get_qdrant_client()
    query_filter = None
    if document_id:
        query_filter = Filter(must=[FieldCondition(key="document_id", match=MatchValue(value=document_id))])
    # qdrant-client >= 1.16 removed .search(); query_points() is the replacement
    lock = _local_io_lock if _client_mode == "local_embedded" else nullcontext()
    with lock:
        response = qdrant.query_points(
            collection_name=COLLECTION_NAME,
            query=query_vector,
            query_filter=query_filter,
            limit=top_k,
            with_payload=True,
        )
    return response.points


def delete_document_chunks(document_id: str) -> None:
    """Remove all vector chunks belonging to a deleted document."""
    try:
        qdrant = get_qdrant_client()
        existing = {c.name for c in qdrant.get_collections().collections}
        if COLLECTION_NAME not in existing:
            return
        selector = FilterSelector(
            filter=Filter(must=[FieldCondition(key="document_id", match=MatchValue(value=document_id))])
        )
        lock = _local_io_lock if _client_mode == "local_embedded" else nullcontext()
        with lock:
            qdrant.delete(collection_name=COLLECTION_NAME, points_selector=selector)
    except Exception as e:
        logger.warning("Could not delete vector chunks for %s: %s", document_id, e)
