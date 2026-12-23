from fastapi import APIRouter
from app.api.v1.routes import agent, auth, comparison, documents, qa, saved, search, users

api_router = APIRouter()

api_router.include_router(documents.router, prefix="/documents", tags=["Documents"])
api_router.include_router(users.router, prefix="/users", tags=["Users"])
api_router.include_router(qa.router, tags=["Q&A"])
api_router.include_router(comparison.router, tags=["Comparison"])
api_router.include_router(search.router, tags=["Search"])
api_router.include_router(agent.router, tags=["Agent"])
api_router.include_router(auth.router, prefix="/auth", tags=["Auth"])
api_router.include_router(saved.router, prefix="/saved", tags=["Saved Notes"])