# Photo Organizer

Full-stack practice project: Next.js frontend, FastAPI backend.

## Layout
- `frontend/` — Next.js app (TypeScript, Tailwind, shadcn/ui)
- `backend/` — FastAPI app (`main.py`), `requirements.txt`, `tests/`
- `sample_photos/` — local test photos (contents git-ignored)

## Run backend
```
cd backend
../.venv/bin/python -m uvicorn main:app --reload --port 8000
```
Check: http://localhost:8000/health

## Run frontend
```
cd frontend
npm run dev
```
Open: http://localhost:3000

## Tests
```
cd backend
../.venv/bin/python -m pytest
```
