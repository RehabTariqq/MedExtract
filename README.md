# MedExtract

An AI-powered medical document intelligence system. Upload medical reports (PDF), extract structured test data, and ask grounded questions about your results using RAG and an AI agent.

This project is being built on Ubuntu Linux, using Python, FastAPI, MongoDB, React, and modern AI/RAG tooling.

## Status
Deployed on Render:
- Frontend: https://medextract-frontend.onrender.com/
- Backend API: https://medextract-backend-mjjf.onrender.com/health

**In active development, following a structured build roadmap.**




## Development Environment
- OS: Ubuntu Linux (24.04)
- Backend: Python, FastAPI, MongoDB
- Frontend: React, TypeScript, Vite, Tailwind CSS
- AI: LLM (OpenAI/Gemini), RAG, Qdrant vector database, LangGraph agents
- DevOps: Docker, Docker Compose

## Disclaimer
MedExtract is an informational document-analysis tool. It does not diagnose conditions, recommend treatment, or replace professional medical advice.

## Running locally (Docker)

1. Copy the env template and fill in your keys:
   ```
   cp backend/.env.example backend/.env
   ```
   - `GROQ_API_KEY` from https://console.groq.com
   - `COHERE_API_KEY` from https://dashboard.cohere.com
   - `JWT_SECRET_KEY`: any long random text
2. Start everything:
   ```
   docker compose up --build
   ```
3. Open http://localhost:5173 and upload a PDF lab report.

Uploads are processed in the background. The report page shows `processing`, then `processed`, or `failed` with the reason and a "Try again" button.

## Deploying on Render

A Blueprint configuration is included in [render.yaml](render.yaml).

1. **Backend Web Service (`backend/` Docker)**:
   - Set `MONGO_URI` (MongoDB Atlas — ensure Network Access allows `0.0.0.0/0` so Render can connect), `GROQ_API_KEY`, `COHERE_API_KEY`, `QDRANT_URL`, `QDRANT_API_KEY`, `JWT_SECRET_KEY`, and `CORS_ORIGINS=https://medextract-frontend.onrender.com,http://localhost:5173`.
   - Health check path: `/health` (and `/health/db` to verify MongoDB connectivity).
2. **Frontend Static Site (`frontend/`)**:
   - Build command: `npm ci && npm run build`
   - Publish directory: `dist`
   - Environment variable: `VITE_API_URL=https://medextract-backend-mjjf.onrender.com`
   - Add a **Rewrite** rule (`/*` → `/index.html`) in Render Redirects/Rewrites so deep links (e.g. `/ask`, `/documents/:id`) work on refresh.
