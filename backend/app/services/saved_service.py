from datetime import datetime, timezone

from bson import ObjectId

from app.core.exceptions import NotFoundException
from app.db.database import database
from app.schemas.saved import SavedNoteCreate, SavedNoteResponse

collection = database["saved_notes"]


def serialize_note(doc: dict) -> SavedNoteResponse:
    return SavedNoteResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        content=doc["content"],
        category=doc.get("category", "note"),
        document_id=doc.get("document_id"),
        document_name=doc.get("document_name"),
        created_at=doc["created_at"],
    )


async def list_notes() -> list[SavedNoteResponse]:
    notes = []
    async for doc in collection.find().sort("created_at", -1):
        notes.append(serialize_note(doc))
    return notes


async def create_note(data: SavedNoteCreate) -> SavedNoteResponse:
    doc = {
        "title": data.title,
        "content": data.content,
        "category": data.category,
        "document_id": data.document_id,
        "document_name": data.document_name,
        "created_at": datetime.now(timezone.utc),
    }
    result = await collection.insert_one(doc)
    doc["_id"] = result.inserted_id
    return serialize_note(doc)


async def delete_note(note_id: str) -> dict:
    if not ObjectId.is_valid(note_id):
        raise NotFoundException("Invalid saved note ID")
    existing = await collection.find_one({"_id": ObjectId(note_id)})
    if not existing:
        raise NotFoundException("Saved note not found")
    await collection.delete_one({"_id": ObjectId(note_id)})
    return {"message": "Saved note deleted", "id": note_id}
