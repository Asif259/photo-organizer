# Photo Organizer

Sort photos into `YYYY/MM` folders with descriptive filenames such as `2025/08/2025-08-summer-trip-001.jpg`.

The web app does the whole job in your browser: it reads capture dates, previews every change, and downloads a ZIP. Your photos never leave your device, and the backend is not needed. A local Python tool can copy the same layout into a real folder, with recovery if a run is interrupted.

## Features

- **Browser app (Next.js)**
  - Select photos by drag-and-drop, file picker, or folder picker (where the browser supports it).
  - Capture dates come from EXIF `DateTimeOriginal`. Without EXIF, the file's modification date is used and labeled "Modified date".
  - Thumbnails, camera model, and an editable description for every photo.
  - A preview table of every change before anything is built.
  - Monthly grouping. Duplicate drops are skipped.
  - Download a ZIP of `YYYY/MM/<proposed name>`. Originals are read, never changed.
- **AI analysis (beta, optional, runs in the browser)**
  - Suggests a short description from an image caption (Florence-2), a folder from scene scores (CLIP), and Solo / Duo / Group from person detection (DETR). Nothing is uploaded: the models run on your device in a Web Worker.
  - Organize by date, people first (Solo, Duo, Group, then scene), or scene first (e.g. `Beach/Group`). One folder per photo; other labels are kept as tags. Folders with no photos are never created.
  - Uncertain photos go to Needs Review. You can change any photo's category and description, and rename folders, before building the ZIP.
  - Manual categories and descriptions work without AI.
- **Local tool (Python)**
  - `organize_cli.py` is a dry run by default. `--apply` copies; nothing is moved or renamed.
  - Never overwrites a file. Every copy is checksum-verified.
  - Re-running after an interruption skips finished copies. A plan that conflicts with an earlier run is refused before anything is copied.
- **Optional API (FastAPI):** `/health`, `/api/photos`, `/api/plan`, for sample images only.

## Architecture

```
            ┌─────────────────────── Browser (Vercel in production) ───────────────────────┐
  Photos →  │ File API → exifr (dates) → planPhotos (names) → preview → JSZip → ZIP download │
  (local)   └──────────────────────────────────────────────────────────────────────────────┘
                                         │ optional: GET /health only (status label)
                                         ▼
            ┌─────────────────── FastAPI backend (optional, separate deploy) ───────────────┐
            │ /health  ·  /api/photos  ·  /api/plan   (server-chosen folder only)          │
            └──────────────────────────────────────────────────────────────────────────────┘

  Local CLI (no server):  backend/organize_cli.py → planner → organizer → destination folder
                                                   (copy, sha256 verify, .organize-log.jsonl)
```

Key rules:

- The core workflow runs entirely in the browser. Nothing waits on the backend, so a cold start or an outage never blocks it.
- Clients never send server paths. The API reads one folder that the server configures.
- Python and TypeScript share the naming rules in `shared/naming-cases.json`, and both test suites check them.

## Project structure

```
frontend/        Next.js app (TypeScript, Tailwind, shadcn/ui, exifr, JSZip)
  app/           pages
  components/    UI (dropzone, cards, preview table, dashboard)
  lib/           pure logic: photos (plan), metadata (EXIF), zip, concurrency, api
  tests/         unit tests and the ZIP round-trip integration test
  scripts/       naming check against the shared fixture
backend/         FastAPI app and local CLI
  main.py        HTTP routes, CORS, environment settings
  photos.py      scanning and date detection (EXIF, then file dates)
  planner.py     grouping, numbering, naming, description validation
  organizer.py   copy engine: no-overwrite, checksums, recovery log
  organize_cli.py  command-line entry point
  tests/         pytest suite
shared/          naming-cases.json: rules that both languages must follow
sample_photos/   local test images (git-ignored; never commit originals)
```

## Requirements

- Node.js 24 or newer (uses the built-in test runner and `.mts` scripts)
- Python 3.13 (the version pinned in `backend/.python-version`)

## Installation

```bash
# Frontend
cd frontend
npm install

# Backend (optional for the web app, required for the CLI and API)
cd ../backend
python3.13 -m venv ../.venv
../.venv/bin/python -m pip install -r requirements-dev.txt
```

## Running locally

Frontend only (the core app):

```bash
cd frontend
npm run dev            # http://localhost:3000
```

Frontend with the backend:

```bash
cd backend
../.venv/bin/python -m uvicorn main:app --reload --port 8000

cd ../frontend
cp .env.example .env.local   # sets NEXT_PUBLIC_API_URL=http://127.0.0.1:8000
npm run dev
```

## Configuration

| Variable | Where | Purpose |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | frontend build | Backend base URL. Unset means no backend calls at all. **Inlined at build time**: after changing it, rebuild or redeploy. |
| `CORS_ORIGINS` | backend runtime | Comma-separated frontend origins allowed to call the API. Default `http://localhost:3000`. Never `*`. |
| `SAMPLE_DIR` | backend runtime | Folder the API reads. Default `sample_photos/`. Clients cannot choose it. |

Copy `frontend/.env.example` and `backend/.env.example` for local use. Real `.env` and `.env.local` files are git-ignored.

## Usage

**In the browser**

1. Open the app and drop photos on the drop zone, or use "Choose photos" or "Choose folder".
2. Check capture dates. Items labeled "Modified date" had no capture date in their metadata.
3. Type an optional description per photo. Allowed: letters, digits, spaces, hyphens; up to 40 characters; empty means `photo`.
4. Review "Preview all changes".
5. Click **Organize** (builds the ZIP in memory), then **Download ZIP**. Editing any photo after organizing turns Download off until you organize again.

**Local CLI**

```bash
cd backend

# 1. Dry run: prints every planned copy, copies nothing
../.venv/bin/python organize_cli.py ../sample_photos /path/to/organized --description "summer trip"

# 2. Copy for real
../.venv/bin/python organize_cli.py ../sample_photos /path/to/organized --description "summer trip" --apply
```

Exit codes: `0` success, `1` some files conflicted or errored, or the plan conflicts with an earlier run (nothing copied), `2` bad input.

**API (sample folder)**

```bash
curl -s http://127.0.0.1:8000/health
curl -s http://127.0.0.1:8000/api/photos
curl -s -X POST http://127.0.0.1:8000/api/plan \
  -H "Content-Type: application/json" \
  -d '{"description": "summer trip"}'
```

Interactive docs: http://127.0.0.1:8000/docs

## Testing

```bash
# Backend: API, planner, organizer, shared naming rules
cd backend && ../.venv/bin/python -m pytest

# Frontend: unit tests + ZIP round-trip against sample_photos/
cd frontend
npm test
npm run check:naming     # shared naming rules, run by Node
npm run lint
npx tsc --noEmit
npm run build
```

The browser flow was also checked end to end on a production build (`npm run build && npm run start`) with the backend stopped.

## Deployment

**Frontend on Vercel (recommended first step).** The app does not need the backend, so deploy only the frontend.

1. Push the repository to GitHub. A Hobby (free) Vercel account can only import repositories owned by your personal GitHub account, not by an organization.
2. In Vercel, choose **Add New Project**, import the repository, and set **Root Directory** to `frontend`. Next.js is detected automatically.
3. Leave `NEXT_PUBLIC_API_URL` empty for a frontend-only deploy. Click **Deploy**.
4. Open the deployment URL and run a test with a few photos.

**Backend on Vercel (optional).** Deployed as a second Vercel project with **Root Directory** `backend`; `/health` is verified. Vercel's Python runtime supports FastAPI (entrypoint `app` in `main.py`, dependencies from `requirements.txt`, Python 3.13 pinned by `.python-version`). Limits on the free plan: function duration 300 seconds, 2 GB memory, 500 MB bundle. Known constraints for this app:

- `sample_photos/` is git-ignored, so it is not deployed. `/api/photos` and `/api/plan` would return 500 unless `SAMPLE_DIR` points at bundled data. Only `/health` is useful as deployed.
- Serverless cold starts add latency. The frontend treats a slow response as "unreachable" after 3 seconds and keeps working.
- The deployed app imports and serves `/health` (Pillow included). `/api/photos` and `/api/plan` still need sample data and return 500 without it.
- Vercel Deployment Protection, if enabled on the frontend project, shows a login page to anyone outside your Vercel team. Turn it off for Production if the app should be public.

To connect them: set `CORS_ORIGINS` on the backend project to the frontend URL, set the frontend's `NEXT_PUBLIC_API_URL` to the backend URL, and redeploy the frontend (the variable is built in). The backend is never needed for photos, AI, or the ZIP.

## Limitations

- **Date sources differ between web and CLI.** The browser cannot read file creation time, so it uses the modification date. The CLI prefers creation time. For a photo with no EXIF date, the month folder can differ between the two.
- **No HEIC support.** Only JPEG and PNG are accepted.
- **The ZIP is built in memory.** Large libraries (over about 500 photos or 1 GB) may be slow or fail. The app shows a warning; use the CLI for big collections.
- **Numbering shifts when photos are added.** Adding an earlier photo renumbers later ones. A re-run then refuses the plan instead of guessing. Start a new destination folder for a changed set.
- **One description per CLI run.** The browser allows one per photo; the CLI applies one to the whole batch.
- **Copy only.** The CLI never moves or renames originals.
- **No authentication on the API.** It is safe to expose only with the sample folder. Do not point `SAMPLE_DIR` at real photos on a public server.
- **Secure-context requirement.** `crypto.randomUUID` is unavailable on plain-HTTP origins other than localhost. The app falls back to a different ID generator, so it still works on a phone over LAN HTTP.
- **Browser support for folder picking** depends on `webkitdirectory` support.
- **AI categories are a beta and often wrong.** On 54 held-out photos (one annotator, small sample) the folder was right 68.5% of the time (95% interval 55–79%): people photos 17 of 20, scene photos 20 of 34. Sand dunes, sunsets, old or black-and-white photos, and crowds are weak spots. Always review categories before building the ZIP. Details and method: `frontend/eval/RESULTS.md`.
- **AI model download.** The first analysis downloads about 512 MB of model files (measured: Florence-2 321 MB, CLIP 149 MB, DETR 42 MB) from huggingface.co, then the browser caches them. It needs a device with enough memory; if the models cannot run, the app says so and manual categories still work. Per-photo time in the browser has not been measured.
- **AI captions can be wrong** (for example, a street scene described as a cartoon). They only suggest the filename text, and you can edit it.
- **AI is browser-only.** The Python CLI does not analyze image content.

## Security notes

- Clients send descriptions, never paths. The description pattern rejects `/`, `..`, and other path-like input on both the server and in the browser.
- ZIP entry names come from generated names, not from the original filenames, so a crafted filename cannot write outside its folder.
- Filenames and descriptions are rendered as text by React, not as HTML.
- CORS allows only the configured origins.
- AI analysis never sends photos anywhere. The only network requests it makes are downloads of public model files from huggingface.co.
- Errors do not echo server paths.

## Learning notes

`LEARNING.md` explains the concepts behind each phase. `CLAUDE.md` holds the project rules.
