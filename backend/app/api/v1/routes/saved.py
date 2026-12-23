from fastapi import APIRouter

from app.schemas.saved import SavedNoteCreate, SavedNoteResponse
from app.services import saved_service

router = APIRouter()


@router.get("/", response_model=list[SavedNoteResponse])
async def list_saved_notes():
    return await saved_service.list_notes()


@router.post("/", response_model=SavedNoteResponse)
async def create_saved_note(request: SavedNoteCreate):
    return await saved_service.create_note(request)


@router.delete("/{note_id}")
async def delete_saved_note(note_id: str):
    return await saved_service.delete_note(note_id)
