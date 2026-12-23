from datetime import datetime
from typing import Optional

from pydantic import BaseModel, field_validator


class SavedNoteCreate(BaseModel):
    title: str
    content: str
    category: str = "note"  # note | insight | doctor_question
    document_id: Optional[str] = None
    document_name: Optional[str] = None

    @field_validator("title", "content")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("must not be empty")
        return cleaned

    @field_validator("category")
    @classmethod
    def _valid_category(cls, v: str) -> str:
        cleaned = v.strip().lower()
        return cleaned if cleaned in {"note", "insight", "doctor_question"} else "note"


class SavedNoteResponse(BaseModel):
    id: str
    title: str
    content: str
    category: str
    document_id: Optional[str] = None
    document_name: Optional[str] = None
    created_at: datetime
