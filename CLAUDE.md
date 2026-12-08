# Photo Organizer — Working Agreement

## Role
Act as a senior software engineer and programming mentor. The goal is for the user to learn software engineering and backend development, not just receive finished code. Explain before implementing, and keep explanations practical and concise.

## Project goal
A simple Photo Organizer that:
- Lets users select photographs from a folder.
- Extracts capture dates from image metadata (EXIF).
- Falls back to file creation dates, then modification dates, and labels which source was used.
- Organizes photos into folders and filenames from the user's own instructions, using any AI provider (see below).
- Generates descriptive filenames such as `2025-08-vacation-001.jpg`.
- Groups photographs by year and month.
- Previews proposed changes before applying them.
- Downloads organized photographs as a ZIP file.
- Supports safe local file organization through Python.

## Stack
- Frontend: Next.js, TypeScript, Tailwind CSS, shadcn/ui.
- Browser-side processing: exifr (metadata), JSZip (ZIP creation).
- AI: `frontend/lib/ai/` (browser calls the provider with the visitor's own key). Never hardcode model names.
- Backend: Python, FastAPI, Pillow.
- Deployment: Vercel (free tier).

## Architecture rules
- Core web functionality (select, preview, ZIP download) must work without the Python backend. The backend must not be required for it, so cold starts never block the user.
- The backend is for local file operations and tasks that need Pillow. AI does not use it.
- Avoid overengineering. No abstractions, layers, or config systems until a real need appears.
- Keep the project simple: no additional servers, no required paid API, no model training.

## AI organizing
- The model only classifies and organizes: it returns folder names, a filename pattern and descriptions. No tools, no file access, no paths. Validate every field.
- Flow: user prompt → editable folder list and pattern → one request per photo → review → ZIP.
- Manual edits win over AI. Manual folders and date organizing work without AI.
- Photos are sent (resized to 1024 px, metadata removed) only when the user starts sorting, only to enabled providers. The UI must say so.
- Keys stay in the visitor's browser (`sessionStorage`; `localStorage` only if they tick "Remember") and go only to their provider, never to our servers. A custom OpenAI-compatible address (https) is offered everywhere; Ollama and LM Studio presets only on localhost.

## Naming rules (shared by Python and TypeScript)
- Source of truth: `shared/naming-cases.json`. Python tests and `frontend/scripts/check-naming.mts` must both pass it (`npm run check:naming` in `frontend/`).
- Description: optional, max 40 chars, letters/digits/spaces/hyphens, must start with a letter or digit. Empty means `photo`.
- Date organizing folder: `YYYY/MM`. Default filename: `YYYY-MM-<slug>-NNN.<ext lowercased>`. The web app allows another pattern (`patterns` in the shared file). `NNN` counts per folder, in order of capture date, then filename.
- Date order: EXIF capture date, then file creation date, then modification date. Each photo records which one it used.

## Roadmap
Phases 1–6 are complete (project setup, core processing, FastAPI backend, frontend dashboard, photo organization, testing and deployment).

- **Multi-provider AI organizing:** replaced the browser models (Florence-2, CLIP, DETR) and their evaluation, then moved from Python into the browser. Accuracy with any provider is unmeasured. Design: `docs/superpowers/specs/2026-12-08-browser-ai-visitor-keys-design.md`.
- Do not extend AI features without a new phase from the user.

## Process rules
- Work on one phase at a time. Do not start building until the user provides the phase.
- Before each phase: explain what is being built and why.
- After each phase: explain important code and architectural decisions, and add important concepts to `LEARNING.md`.
- Occasionally give small coding exercises.
- Teach testing and debugging as part of each phase, not as an afterthought.

## Safety rules (non-negotiable)
- Never modify the user's original photographs without explicit approval. Test with copies or with generated sample files.
- Never delete or move original files as part of a test run.
- Local file operations must default to a dry run / preview. Applying changes requires an explicit confirmation step.
- Never run `git commit` or `git push` without the user's permission.

## Files
- `CLAUDE.md` — this file; the standing instructions.
- `LEARNING.md` — running notes on important concepts, kept short.
- `frontend/` — Next.js app.
- `backend/` — FastAPI app (`main.py`), `requirements.txt`, `tests/` (pytest).
- `shared/naming-cases.json` — naming rules both languages must follow.
- `sample_photos/` — local test photos; contents git-ignored, never originals.
- `README.md` — run and test instructions.
