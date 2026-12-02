# LEARNING.md

Short notes on concepts we meet while building. One entry per concept: what it is, a simple analogy, and where we used it.

## Index
- [Virtual environment](#virtual-environment)
- [Client and server](#client-and-server)
- [HTTP endpoint and health check](#http-endpoint-and-health-check)

## Virtual environment
**Phase:** 1
**What:** An isolated folder (`.venv/`) holding one project's Python packages, so projects don't clash.
**Analogy:** Each project gets its own toolbox instead of one shared junk drawer.
**Where:** `.venv/`, `backend/requirements.txt`.

## Client and server
**Phase:** 1
**What:** The frontend (Next.js) runs in the browser's side; the backend (FastAPI) runs as a separate process and answers requests over HTTP.
**Analogy:** A waiter (frontend) takes orders from you and fetches food from the kitchen (backend).
**Where:** `frontend/` on port 3000, `backend/main.py` on port 8000.

## HTTP endpoint and health check
**Phase:** 1
**What:** A route (`GET /health`) that returns a small JSON answer. A health check proves the server is up and responding.
**Analogy:** A doorbell test: press it, hear a ring, know the power works.
**Where:** `backend/main.py`, `backend/tests/test_health.py`.

<!-- Entry template:
## Concept name
**Phase:** N
**What:** one or two sentences.
**Analogy:** one sentence.
**Where:** file or function in this project.
-->
