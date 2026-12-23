import os
import uuid
from pathlib import Path

UPLOAD_DIR = str(Path(__file__).resolve().parents[2] / "storage" / "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)

MAX_FILE_SIZE = 20 * 1024 * 1024  # 20 MB


def save_upload_file(file_content: bytes, original_filename: str) -> str:
    ext = os.path.splitext(os.path.basename(original_filename))[1].lower() or ".pdf"
    if ext != ".pdf":
        ext = ".pdf"
    unique_name = f"{uuid.uuid4()}{ext}"
    file_path = os.path.join(UPLOAD_DIR, unique_name)
    with open(file_path, "wb") as f:
        f.write(file_content)
    return file_path


def delete_upload_file(file_path: str | None) -> None:
    if not file_path:
        return
    try:
        if os.path.exists(file_path):
            os.remove(file_path)
    except OSError:
        pass