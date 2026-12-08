# Photo Organizer

[![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000000?logo=nextdotjs)](https://nextjs.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24.x-339933?logo=nodedotjs)](https://nodejs.org/)
[![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python)](https://www.python.org/)

Sort photos into `YYYY/MM` folders with descriptive filenames such as `2025/08/2025-08-summer-trip-001.jpg`.

The web app does the whole job in your browser: it reads capture dates, previews every change, and downloads a ZIP. Without AI, your photos never leave your device and the backend is not needed. AI organizing is optional and calls your chosen provider from the browser with your own API key. A local Python tool can copy the same layout into a real folder, with recovery if a run is interrupted.

## Features

- **Browser app (Next.js)**
  - Select photos by drag-and-drop, file picker, or folder picker (where the browser supports it).
  - Capture dates come from EXIF `DateTimeOriginal`. Without EXIF, the file's modification date is used and labeled "Modified date".
  - Thumbnails, camera model, and an editable description for every photo.
  - A preview table of every change before anything is built.
  - Monthly grouping. Duplicate drops are skipped.
  - Download a local JSON report of the current plan with original names, destinations, timestamps, date sources, camera, descriptions, AI provider and sizes. The ZIP and report use the same plan.
  - Download a ZIP of `<folder>/<proposed name>`. Originals are read, never changed.
- **AI organizing (optional, your own API key, no backend)**
  - Gemini, Claude, OpenAI, OpenRouter, Groq, DeepSeek, or a custom OpenAI-compatible address (https, and it must allow browser requests). When you run the app on your computer, also Ollama and LM Studio. Providers are tried in your order.
  - Describe what you want. The AI proposes folders and a filename pattern, which you can edit.
  - It then picks one folder and a short description per photo. Anything unclear goes to Needs Review. The AI only classifies; it cannot touch files.
  - **Privacy:** a resized copy (at most 1024 px, metadata removed) of each photo is sent to the provider that answers. Running locally with only Ollama or LM Studio keeps photos on your computer; the local server must allow the page's origin.
  - Filename pattern tokens: `{year} {month} {day} {description} {folder} {seq}`.
- **Optional advanced review:** compare similar shots, inspect blur and exposure, split, merge or rename events, and group by GPS. No AI model is used.
- **Local tool (Python)**
  - `organize_cli.py` is a dry run by default. `--apply` copies; nothing is moved or renamed.
  - Never overwrites a file. Every copy is checksum-verified.
  - Re-running after an interruption skips finished copies. A plan that conflicts with an earlier run is refused before anything is copied.
- **Optional API (FastAPI):** `/health`, `/api/photos`, `/api/plan`, for sample images only.

There is one public route (`/`). The repository does not contain login, user accounts, role-based access control, or an admin panel. The API is a local/sample-folder utility, not an admin surface.

## Screenshots

Screenshots below were captured from the local production build at desktop (1440 px) and mobile (390 px) widths. The example collection uses the bundled demo images; the advanced-review view uses the generated JPEG fixture in `frontend/tests/fixtures/`.

### Main workspace

![Photo Organizer desktop workspace showing the sample collection, editable descriptions, organization settings, and export preview](docs/screenshots/01-organizer-desktop.png)

The desktop view keeps photo cards in the wide pane and organization and export controls together in the inspector.

![Photo Organizer mobile workspace showing the responsive sample collection](docs/screenshots/02-organizer-mobile.png)

On narrow screens, the workspace stacks while the collection, organization controls, and export actions remain available.

## Architecture

```
            ┌─────────────────────── Browser (Vercel in production) ───────────────────────┐
  Photos →  │ File API → exifr (dates) → planPhotos (names) → preview → JSZip → ZIP download │
  (local)   └──────────────────────────────────────────────────────────────────────────────┘
                                         │ optional: status label and AI requests
                                         ▼
            ┌─────────────────── FastAPI backend (optional, separate deploy) ───────────────┐
            │ /health · /api/photos · /api/plan · /api/ai/* (AI: this computer only)       │
            └──────────────────────────────────────────────────────────────────────────────┘

  Local CLI (no server):  backend/organize_cli.py → planner → organizer → destination folder
                                                   (copy, sha256 verify, .organize-log.jsonl)
```

Key rules:

- The core workflow (without AI) runs entirely in the browser. Nothing waits on the backend, so a cold start or an outage never blocks it.
- Clients never send server paths. The API reads one folder that the server configures.
- Python and TypeScript share the naming rules in `shared/naming-cases.json`, and both test suites check them.

## Tech stack

| Area | Technology |
|---|---|
| Web app | Next.js 16.4.6, React 19.3.0, TypeScript, Tailwind CSS 4.3.3, shadcn/ui |
| Browser metadata and export | exifr 7.1.3, JSZip 3.10.2 |
| AI | `frontend/lib/ai/` (plain `fetch`) |
| Optional local service | Python 3.13, FastAPI 0.165.0, Uvicorn 0.55.0, Pillow 13.0.0 |
| Database | None |
| Tests and tooling | Node's built-in test runner, pytest, ESLint 9, TypeScript 5, Playwright Core 1.65.2 |

Versions above come from the checked-in dependency manifests and Python version pin. Tailwind and shadcn are styling/component tools; the application does not use a database.

## Project structure

```
frontend/        Next.js app (TypeScript, Tailwind, shadcn/ui, exifr, JSZip)
  app/           pages
  components/    UI (dropzone, cards, preview table, dashboard)
  lib/           pure logic: photos (plan), metadata (EXIF), zip, concurrency, api
  lib/ai/        provider calls, failover, answer validation, key storage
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
docs/screenshots/ README images
.github/workflows/checks.yml  read-only CI checks
```

The only web route is `frontend/app/page.tsx` (`/`). FastAPI routes are defined in `backend/main.py`; there are no database migrations or seed commands.

## Requirements

- Node.js 24.x (uses the built-in test runner and `.mts` scripts)
- Python 3.13 (the version pinned in `backend/.python-version`)
- npm (the frontend lockfile is `frontend/package-lock.json`)

## Installation

```bash
git clone https://github.com/Asif259/photo-organizer.git
cd photo-organizer
```

```bash
# Frontend
cd frontend
npm ci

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

| Variable | Required | Description | Example |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | No | Optional FastAPI base URL. If unset, the browser makes no backend calls. It is inlined during the frontend build. | `http://127.0.0.1:8000` |
| `CORS_ORIGINS` | No | Comma-separated frontend origins allowed by FastAPI; defaults to `http://localhost:3000`. | `http://localhost:3000` |
| `SAMPLE_DIR` | No | Server-configured directory scanned by the optional API; defaults to the repository's `sample_photos/`. Clients cannot choose a path. | `/absolute/path/to/sample_photos` |

Copy `frontend/.env.example` and `backend/.env.example` for local use. Real `.env` and `.env.local` files are git-ignored.

For AI organizing, open the app, add a provider, enter your key, choose a model that reads images, and press **Test**. No backend is needed. Keys stay in your browser until the tab closes, unless you tick **Remember on this device**.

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

## Demo and production checks

1. Start the frontend. Choose the generated image at `frontend/tests/fixtures/capture.jpg` and a copy of a JPEG or PNG without EXIF. Compare their date-source labels.
2. Select AI folders, type a folder name, choose it for a photo, rename its folder and edit a description. Download the JSON report, then organize and download the ZIP. Compare the paths. An edit invalidates the previous ZIP.
3. With additional sample photos, open advanced review. Compare repeated shots, then apply an event or location grouping. Every input remains in the export.

From `frontend/`, run the following after the unit checks above. The browser check starts and stops a local production server on port 3471. Set `SMOKE_PORT` to choose another port.

```sh
NEXT_PUBLIC_API_URL='' npm run build
npx playwright-core install chromium
npm run test:browser
# Optional: include a local directory of sample JPEG copies for timing
PHOTO_BENCH_DIR=/path/to/jpeg-copies npm run test:browser
```

GitHub Actions runs Python tests, deterministic frontend tests, naming checks, lint, TypeScript, the production build and Chromium workflow tests. The generated fixture makes the checks reproducible without a personal photo library.

## Network and offline use

The first visit fetches the application. Metadata, advanced inspection and ZIP code load on demand. Keep the tab open and use the feature once while connected before relying on it offline. Fresh offline navigation and reopening the site are unsupported. Browser cache eviction can require downloading assets again.

AI organizing needs a connection to your provider. ZIPs preserve the originals’ metadata, including GPS if present. JSON reports contain personal filenames and timestamps. Review either artifact before sharing it.

## Deployment

After approval, import the repository into Vercel using **Next.js**, root directory **frontend**, Node **24.x**, install command **npm ci**, and build command **npm run build**. Keep the default output directory and leave **NEXT_PUBLIC_API_URL** unset. The production build prerenders the dashboard. AI organizing works on the deployed site with each visitor's own key, and the browser creates both exports. The local FastAPI service and Python CLI require no hosting for this release. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs) · [Supported Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions)

The repository has no `vercel.json`; Vercel can use its standard Next.js project detection. No backend is needed for the deployed browser workflow. Check current plan eligibility and limits in Vercel's [official deployment documentation](https://vercel.com/docs/frameworks/full-stack/nextjs) before release.

For the approved preview, repeat the demo over HTTPS, verify the report and ZIP, and check the Network panel for photo uploads or backend requests. Confirm access settings for the intended audience before approving production promotion.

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
- **AI accuracy is unmeasured** and depends on the model you choose. Review every folder before building the ZIP.
- **AI costs and limits are the provider's.** One request is made per photo, plus one to suggest folders.
- **AI is web-only.** The Python CLI does not analyze image content and uses the default filename pattern.

## Security notes

- Clients send descriptions, never paths. The description pattern rejects `/`, `..`, and other path-like input on both the server and in the browser.
- ZIP entry names come from generated names, not from the original filenames, so a crafted filename cannot write outside its folder.
- Filenames and descriptions are rendered as text by React, not as HTML.
- CORS allows only the configured origins.
- AI keys are stored in the visitor's browser and sent only to their provider. Any script on the page could read them, so use a key with a spending limit.
- AI sorting sends resized photos to your enabled providers. Check their data policies.
- Errors do not echo server paths.

## Contributing and license

There is no contribution guide or `LICENSE` file in this repository. To propose a change, open an issue or pull request with the behavior, tests, and any privacy or original-file implications. Until a license is added, reuse and redistribution permissions are not specified.

## Learning notes

`LEARNING.md` explains the concepts behind each phase. `CLAUDE.md` holds the project rules.
