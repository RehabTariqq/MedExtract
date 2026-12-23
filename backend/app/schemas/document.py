from datetime import datetime
from typing import Optional

from pydantic import BaseModel

from app.schemas.medical_test import MedicalTest


class DocumentResponse(BaseModel):
    id: str
    filename: str
    status: str  # uploaded | processing | processed | failed
    uploaded_at: datetime
    error: Optional[str] = None
    report_date: Optional[str] = None
    lab_name: Optional[str] = None
    notes: str = ""
    starred: bool = False
    test_count: int = 0


class DocumentUpdateRequest(BaseModel):
    filename: Optional[str] = None
    report_date: Optional[str] = None
    lab_name: Optional[str] = None
    notes: Optional[str] = None
    starred: Optional[bool] = None


class TestsUpdateRequest(BaseModel):
    tests: list[MedicalTest]
