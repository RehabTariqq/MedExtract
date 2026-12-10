from app.services.embedding_service import embed_query
from app.services.vector_store import search_similar


def retrieve_relevant_chunks(query: str, document_id: str | None = None, top_k: int = 5) -> list[dict]:
    query_vector = embed_query(query)
    results = search_similar(query_vector, document_id=document_id, top_k=top_k)

    chunks = []
    for r in results:
        payload = r.payload or {}
        chunks.append({
            "chunk_id": payload.get("chunk_id"),
            "document_id": payload.get("document_id", ""),
            "page_number": payload.get("page_number", 0),
            "text": payload.get("text", ""),
            "score": r.score,
        })
    return chunks
