from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, EmailStr, Field

from app.core.security import create_access_token, hash_password, verify_password
from app.db.database import database

router = APIRouter()
collection = database["users_auth"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=72)


@router.post("/register")
async def register(request: RegisterRequest):
    existing = await collection.find_one({"email": request.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    try:
        hashed = hash_password(request.password)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    result = await collection.insert_one({"email": request.email, "password": hashed})
    token = create_access_token({"sub": str(result.inserted_id)})
    return {"access_token": token, "token_type": "bearer"}


@router.post("/login")
async def login(request: LoginRequest):
    user = await collection.find_one({"email": request.email})
    if not user or not verify_password(request.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_access_token({"sub": str(user["_id"])})
    return {"access_token": token, "token_type": "bearer"}