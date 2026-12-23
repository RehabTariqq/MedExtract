from datetime import datetime, timezone

from bson import ObjectId
from starlette.concurrency import run_in_threadpool

from app.core.exceptions import NotFoundException, ValidationException
from app.db.database import database
from app.schemas.document import DocumentResponse, DocumentUpdateRequest
from app.schemas.medical_test import MedicalTest
from app.services import storage_service, vector_store

collection = database["documents"]


def serialize_document(doc: dict) -> DocumentResponse:
    return DocumentResponse(
        id=str(doc["_id"]),
        filename=doc["filename"],
        status=doc["status"],
        uploaded_at=doc["uploaded_at"],
        error=doc.get("error"),
        report_date=doc.get("report_date"),
        lab_name=doc.get("lab_name"),
        notes=doc.get("notes") or "",
        starred=bool(doc.get("starred", False)),
        test_count=len(doc.get("tests") or []),
    )


async def _get_doc_or_404(document_id: str) -> dict:
    if not ObjectId.is_valid(document_id):
        raise NotFoundException("Invalid document ID")
    doc = await collection.find_one({"_id": ObjectId(document_id)})
    if not doc:
        raise NotFoundException("Document not found")
    return doc


async def create_document(filename: str, file_path: str) -> DocumentResponse:
    doc = {
        "filename": filename,
        "file_path": file_path,
        "status": "processing",
        "uploaded_at": datetime.now(timezone.utc),
        "pages": [],
        "tests": [],
        "error": None,
        "report_date": None,
        "lab_name": None,
        "notes": "",
        "starred": False,
    }
    result = await collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return serialize_document(doc)


async def update_document_pages(document_id: str, pages: list[dict], status: str) -> None:
    await collection.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"pages": pages, "status": status}},
    )


async def set_status(document_id: str, status: str, error: str | None = None) -> None:
    await collection.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"status": status, "error": error}},
    )


async def get_file_path(document_id: str) -> str:
    doc = await _get_doc_or_404(document_id)
    return doc["file_path"]


async def list_documents() -> list[DocumentResponse]:
    docs = []
    async for doc in collection.find().sort("uploaded_at", -1):
        docs.append(serialize_document(doc))
    return docs


async def get_document(document_id: str) -> DocumentResponse:
    doc = await _get_doc_or_404(document_id)
    return serialize_document(doc)


async def update_document(document_id: str, data: DocumentUpdateRequest) -> DocumentResponse:
    await _get_doc_or_404(document_id)
    updates = data.model_dump(exclude_unset=True)
    if "filename" in updates:
        cleaned_name = (updates["filename"] or "").strip()
        if not cleaned_name:
            raise ValidationException("Filename cannot be empty")
        updates["filename"] = cleaned_name
    for key in ("report_date", "lab_name"):
        if key in updates and updates[key] is not None:
            updates[key] = updates[key].strip() or None
    if updates:
        await collection.update_one({"_id": ObjectId(document_id)}, {"$set": updates})
    return await get_document(document_id)


async def delete_document(document_id: str) -> dict:
    doc = await _get_doc_or_404(document_id)
    await collection.delete_one({"_id": ObjectId(document_id)})
    storage_service.delete_upload_file(doc.get("file_path"))
    await run_in_threadpool(vector_store.delete_document_chunks, document_id)
    return {"message": "Report deleted", "id": document_id}


async def get_document_pages(document_id: str) -> list[dict]:
    doc = await _get_doc_or_404(document_id)
    return doc.get("pages", [])


async def save_extracted_tests(document_id: str, tests: list[dict]) -> None:
    await collection.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"tests": tests}},
    )


async def replace_document_tests(document_id: str, tests: list[MedicalTest]) -> list[dict]:
    await _get_doc_or_404(document_id)
    serialized = [t.model_dump() for t in tests]
    await save_extracted_tests(document_id, serialized)
    return serialized


async def get_document_tests(document_id: str) -> list[dict]:
    doc = await _get_doc_or_404(document_id)
    return doc.get("tests", [])


async def save_summary(document_id: str, summary: str) -> None:
    await collection.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"summary": summary}},
    )


async def get_summary(document_id: str) -> str:
    doc = await _get_doc_or_404(document_id)
    return doc.get("summary", "")