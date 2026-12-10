import re

from starlette.concurrency import run_in_threadpool

from app.db.database import database
from app.services.retrieval_service import retrieve_relevant_chunks

collection = database["documents"]


async def keyword_search(query: str) -> list[dict]:
    if not query or not query.strip():
        return []
    results = []
    escaped = re.escape(query.strip())
    cursor = collection.find({
        "$or": [
            {"filename": {"$regex": escaped, "$options": "i"}},
            {"tests.test_name": {"$regex": escaped, "$options": "i"}},
        ]
    })
    async for doc in cursor:
        results.append({
            "type": "keyword",
            "document_id": str(doc["_id"]),
            "filename": doc["filename"],
            "matched_tests": [t["test_name"] for t in doc.get("tests", []) if re.search(escaped, t["test_name"], re.IGNORECASE)],
        })
    return results


def semantic_search(query: str) -> list[dict]:
    if not query or not query.strip():
        return []
    chunks = retrieve_relevant_chunks(query.strip(), document_id=None, top_k=5)
    return [
        {
            "type": "semantic",
            "document_id": c["document_id"],
            "page_number": c["page_number"],
            "text": (c.get("text") or "")[:200],
            "score": c["score"],
        }
        for c in chunks
    ]


async def combined_search(query: str) -> dict:
    if not query or not query.strip():
        return {"keyword_results": [], "semantic_results": []}
    keyword_results = await keyword_search(query)
    semantic_results = await run_in_threadpool(semantic_search, query)
    return {"keyword_results": keyword_results, "semantic_results": semantic_results}