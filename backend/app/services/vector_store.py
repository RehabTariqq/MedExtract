import uuid

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    MatchValue,
    PayloadSchemaType,
    PointStruct,
    VectorParams,
)

from app.core.config import QDRANT_API_KEY, QDRANT_HOST, QDRANT_PORT, QDRANT_URL
from app.services.embedding_service import EMBEDDING_DIM

COLLECTION_NAME = "medextract_chunks_v2"

_client: QdrantClient | None = None
_collection_ready = False


def get_qdrant_client() -> QdrantClient:
    """Create the Qdrant client lazily so startup/import does not hang or fail if Qdrant is down."""
    global _client
    if _client is None:
        if QDRANT_URL:
            _client = QdrantClient(url=QDRANT_URL, api_key=QDRANT_API_KEY or None, timeout=15)
        else:
            _client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT, timeout=15)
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
    for i in range(0, len(points), 64):
        qdrant.upsert(collection_name=COLLECTION_NAME, points=points[i : i + 64])


def search_similar(query_vector: list[float], document_id: str | None = None, top_k: int = 5):
    ensure_collection()
    qdrant = get_qdrant_client()
    query_filter = None
    if document_id:
        query_filter = Filter(must=[FieldCondition(key="document_id", match=MatchValue(value=document_id))])
    # qdrant-client >= 1.16 removed .search(); query_points() is the replacement
    response = qdrant.query_points(
        collection_name=COLLECTION_NAME,
        query=query_vector,
        query_filter=query_filter,
        limit=top_k,
        with_payload=True,
    )
    return response.points
