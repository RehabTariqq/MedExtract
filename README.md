# MedExtract 2

**AI-powered medical document intelligence.** Upload PDF lab reports, extract structured test results (with OCR fallback for scanned PDFs), track biomarkers over time, and ask grounded questions backed by citations from your own documents.

> **Medical Disclaimer:** MedExtract is an informational document-analysis tool. It does not diagnose medical conditions, recommend treatment, or replace professional medical advice..

---

## Live Deployment

| Service | URL | Notes |
| --- | --- | --- |
| **Frontend** | https://medextract-frontend.onrender.com/ | React + TypeScript Static Site on Render |
| **Backend API** | https://medextract-backend-mjjf.onrender.com/health | FastAPI + Docker Web Service on Render |
| **API Docs (Swagger)** | https://medextract-backend-mjjf.onrender.com/docs | Interactive OpenAPI documentation |
| **Service Diagnostics** | https://medextract-backend-mjjf.onrender.com/health/services | Safe connectivity check (MongoDB, Qdrant, Groq, Cohere) |

---

## Features

- **PDF Upload & Background Processing** — Upload PDF lab reports (up to 20 MB); text extraction (`pdfplumber` + `pytesseract` / `poppler` OCR fallback for scanned pages), chunking, vector indexing, structured test extraction, and summary generation run asynchronously in the background with live status updates (`processing`, `processed`, `failed` + retry).
- **Structured Lab Test Extraction** — Extracts `test_name`, `value`, `unit`, `reference_range`, `status` (`normal`, `high`, `low`, `unclear`), `category`, `page_number`, and `source_text` strictly from the uploaded report.
- **Plain-Language Report Summary** — Generates a structured 5-section overview highlighting key findings, out-of-range values, and neutral questions to ask a clinician.
- **Grounded Q&A with Evidence Citations** — Ask questions about a single report or across all uploaded reports using RAG (`Cohere` embeddings + `Qdrant` vector search + `Groq` LLM), with page-level source excerpts.
- **Test History & Trend Charts** — Track any lab marker (e.g., Hemoglobin, Glucose) across multiple reports with numeric comparisons and interactive charts (`Recharts`).
- **Hybrid Search** — Combine MongoDB keyword matching (filenames and extracted test names) with Qdrant semantic search.
- **Tool-Calling AI Assistant** — Conversational assistant with session memory that calls `search_documents`, `get_test_history`, `compare_reports`, and `search_evidence` (plus an optional LangGraph workflow endpoint).
- **Report Management, Editing & Export** — Pin/star reports, filter by status or filename, edit and save report metadata (`report_date`, `lab_name`, personal notes), manually edit/add/remove extracted test rows, export results to CSV, or delete a report (cleaning up database records, vector chunks, and uploaded files).
- **Saved Notes & Insights** — Bookmark AI answers/insights directly from Q&A or the assistant, or write personal health notes and doctor questions on the `/saved` page.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, React Router, Recharts |
| **Backend** | Python 3.12, FastAPI, Uvicorn, Pydantic v2, Motor (MongoDB) + SQLite fallback |
| **AI & RAG** | Groq (`openai/gpt-oss-120b`), Cohere (`embed-english-v3.0`), Qdrant (Cloud/Server/Embedded), LangGraph, Tiktoken |
| **PDF & OCR** | pdfplumber, pdf2image, Poppler, Tesseract OCR |
| **Infrastructure** | Docker, Docker Compose, Nginx, Render |

---

## Project Structure

```text
MedExtract/
├── backend/
│   ├── app/
│   │   ├── agent/          # Tool-calling agent, LangGraph workflow, session memory
│   │   ├── api/v1/         # FastAPI routers (documents, qa, comparison, search, agent, saved, auth, users)
│   │   ├── core/           # Config, JWT auth helpers, custom exceptions
│   │   ├── db/             # Async MongoDB client (Motor + certifi TLS) + SQLite fallback
│   │   ├── schemas/        # Pydantic request/response models
│   │   └── services/       # PDF/OCR, chunking, embeddings, Qdrant, LLM, extraction, RAG, search, saved
│   ├── Dockerfile
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── api/client.ts   # Typed API client
│   │   ├── components/     # DocumentQA, EvidencePanel
│   │   └── pages/          # DocumentDetail, AskAllReports, TestHistory, Search, AgentChat, SavedNotes
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
├── docker-compose.yml
└── render.yaml
```

---

## Running Locally (Docker Compose)

1. **Configure environment variables:**
   ```bash
   cp backend/.env.example backend/.env
   ```
   Fill in your keys in `backend/.env`:
   - `GROQ_API_KEY` — from https://console.groq.com
   - `COHERE_API_KEY` — from https://dashboard.cohere.com
   - `JWT_SECRET_KEY` — any long random secret string

2. **Start all services** (MongoDB, Qdrant, FastAPI backend, and Nginx + React frontend):
   ```bash
   docker compose up --build
   ```

3. **Open the app:**
   Visit http://localhost:5173 and upload a PDF lab report. In Docker Compose, Nginx proxies `/api/` requests from port `5173` directly to `backend:8000`.

---

## Environment Variables

| Variable | Required | Description |
| --- | --- | --- |
| `MONGO_URI` | Yes | MongoDB connection string (local Docker or MongoDB Atlas `mongodb+srv://...`) |
| `DATABASE_NAME` | No | MongoDB database name (default: `medextract`) |
| `GROQ_API_KEY` | Yes | Groq API key for extraction, summaries, RAG, and agent chat |
| `GROQ_MODEL` | No | Groq model ID (default: `openai/gpt-oss-120b`) |
| `COHERE_API_KEY` | Yes | Cohere API key for `embed-english-v3.0` embeddings |
| `QDRANT_URL` | Prod | Qdrant Cloud URL (leave empty for local Docker `QDRANT_HOST`/`QDRANT_PORT`) |
| `QDRANT_API_KEY` | Prod | Qdrant Cloud API key |
| `JWT_SECRET_KEY` | Yes | Secret key used for signing JWT tokens |
| `CORS_ORIGINS` | Yes | Comma-separated allowed browser origins |
| `VITE_API_URL` | Frontend | Backend base URL for production builds (use `"/"` for Docker Nginx proxy) |

---

## Deploying on Render

A Blueprint configuration is provided in [render.yaml](render.yaml).

1. **Backend Web Service (`backend/` Docker):**
   - Set `GROQ_API_KEY`, `COHERE_API_KEY`, `JWT_SECRET_KEY`, and `CORS_ORIGINS=https://medextract-frontend.onrender.com,http://localhost:5173`.
   - For persistent cloud storage, also set `MONGO_URI` (MongoDB Atlas with `0.0.0.0/0` Network Access allowed) and `QDRANT_URL` + `QDRANT_API_KEY` (Qdrant Cloud). If MongoDB or Qdrant Cloud is unreachable or unset, the backend automatically falls back to local SQLite and embedded Qdrant storage (ephemeral across Render container restarts).
   - Health check path: `/health` (use `/health/db` and `/health/services` to verify live dependencies).

2. **Frontend Static Site (`frontend/`):**
   - **Build Command:** `npm ci && npm run build`
   - **Publish Directory:** `dist`
   - **Environment Variable:** `VITE_API_URL=https://medextract-backend-mjjf.onrender.com`
   - Uses `HashRouter` so all routes (`/`, `/#/ask`, `/#/documents/:id`, `/#/search`, `/#/tests/history`, `/#/agent`) work directly on static hosts without extra rewrite rules.
