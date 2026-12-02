# Photo Organizer — Working Agreement

## Role
Act as a senior software engineer and programming mentor. The goal is for the user to learn software engineering and backend development, not just receive finished code. Explain before implementing, and keep explanations practical and concise.

## Project goal
A simple Photo Organizer that:
- Lets users select photographs from a folder.
- Extracts capture dates from image metadata (EXIF).
- Falls back to file creation dates, then modification dates, and labels which source was used.
- Automatically generates short, meaningful descriptions for each photo, for use in filenames (AI-assisted; see below).
- Generates descriptive filenames such as `2025-08-vacation-001.jpg`.
- Groups photographs by year and month.
- Previews proposed changes before applying them.
- Downloads organized photographs as a ZIP file.
- Supports safe local file organization through Python.

## Stack
- Frontend: Next.js, TypeScript, Tailwind CSS, shadcn/ui.
- Browser-side processing: exifr (metadata), JSZip (ZIP creation), Transformers.js (AI captions).
- AI model: a compatible pretrained Florence-2 image captioning model, run in the browser via Transformers.js. Verify the exact model ID and Transformers.js version before implementing; do not assume either.
- Backend: Python, FastAPI, Pillow.
- Deployment: Vercel (free tier).

## Architecture rules
- Core web functionality (select, preview, ZIP download) must work without the Python backend. The backend must not be required for it, so cold starts never block the user.
- The backend is for local file operations and tasks that need Pillow.
- AI inference runs locally in the browser. Photos are never uploaded for captioning, and no backend or paid API is used for it.
- Avoid overengineering. No abstractions, layers, or config systems until a real need appears.
- Keep the project simple: no additional servers, no paid APIs, no model training.

## AI-assisted descriptions (core feature)
- Each photo is analyzed in the browser to produce a short, meaningful description (a few words, used in the filename).
- Generated text must pass the same description rules as manual input (letters, digits, spaces, hyphens; max 40 characters; see Naming rules). Convert captions to that form before use, and record the rule in `shared/naming-cases.json`.
- Users can edit every generated description before organizing. Organizing must use the edited text.
- Manual descriptions are the fallback: if the model fails to load, the device cannot run it, or the user declines it, the app works fully with manual input.
- Model loading is lazy and non-blocking. Show progress and keep the rest of the UI usable while the model downloads or runs.
- Model weights are downloaded once from the model host, then cached by the browser. Photos never leave the device.
- Inference runs on the main thread only if measured fast enough. Use a Web Worker if measured UI blocking appears (see Phase 5 in the roadmap).

## Naming rules (shared by Python and TypeScript)
- Source of truth: `shared/naming-cases.json`. Python tests and `frontend/scripts/check-naming.mts` must both pass it (`npm run check:naming` in `frontend/`).
- Description: optional, max 40 chars, letters/digits/spaces/hyphens, must start with a letter or digit. Empty means `photo`.
- Folder: `YYYY/MM`. Filename: `YYYY-MM-<slug>-NNN.<ext lowercased>`. `NNN` counts per month, in order of capture date, then filename.
- Date order: EXIF capture date, then file creation date, then modification date. Each photo records which one it used.

## Roadmap
Phases 1–6 are complete (project setup, core processing, FastAPI backend, frontend dashboard, photo organization, testing and deployment).

- **AI-assisted descriptions (complete):** browser-side Florence-2 captions via Transformers.js in a Web Worker; `<CAPTION>` task; `q4` model; captions converted by `captionToDescription` (`frontend/lib/ai/`); editable results; manual fallback; batches of 4; degenerate captions discarded.
  - Numbering: this phase was requested as "Phase 5" and collides with the completed organization phase, which is also labeled "Phase 5" in history. Renumber in `LEARNING.md` if desired.
  - Not done: caption quality validated only on two real photos and synthetic samples; WebGPU, unsupported-browser, and out-of-memory paths untested; Python CLI has no AI (browser-only, by design).
- **AI smart organization (beta, integrated):** content-aware folders, people-first by default, scene-first as an option. Built in `frontend/lib/ai/` (analysis worker, categorization rules). Evaluated on a labeled set: see `frontend/eval/RESULTS.md` for the actual numbers and limits. Held-out accuracy with DETR: 68.5% (37/54), 95% interval 55–79%; people photos 17/20, scene photos 20/34. Small samples, wide uncertainty.
  - Thresholds frozen from dev + tune: `PERSON_SCORE` 0.8, `PERSON_MIN_AREA` 0.05, `PEOPLE_FALLBACK` 0.7, `SCENE_MIN` 0.3. Change them only with a new evaluation.
  - Known weak spots: scene prompts generalize poorly (held-out scene photos 20/34; dunes, old photos and sunsets fail), crowds, and far-away people in scenery. Threshold search (252 settings, 63 photos) found no change worth making; a scene-model swap (CLIP B/16, SigLIP) gained one photo and was not adopted.
  - Next step if continued: improve scene prompts and the Nature/Others definitions, validated on a NEW held-out set (test3 is spent).
  - Scene-first mode is implemented but not evaluated.
  - Labels are from one annotator. No second review.
- Do not extend AI features without a new phase from the user.

## AI smart organization requirements
- **Captioning:** Florence-2 (`onnx-community/Florence-2-base-ft`, MIT), `<CAPTION>`. Already in use.
- **Scene classification:** zero-shot CLIP (`Xenova/clip-vit-base-patch32`, MIT, Transformers.js task `zero-shot-image-classification`). Prompts and folders in `SCENE_PROMPTS`: beach, mountains, landscape, food, party, buildings, nature (animals), others.
- **Person counting:** object detection (`Xenova/detr-resnet-50`, q8, ~43 MB, Apache-2.0 upstream, task `object-detection`; replaced YOLOS-tiny after evaluation), count of COCO label `person` above a score threshold and minimum box area.
- **People folders:** 0 people → no people folder; 1 → `Solo`; 2 → `Duo` (never assumed to be a couple); 3+ → `Group`.
- **Primary folder:** exactly one per photo. Default people-first: a prominent person decides (`Solo`, `Duo`, `Group`); otherwise the scene. Scene-first option: `Scene` or nested `Scene/People` (e.g. `Beach/Group`). Other scenes are tags, not copies.
- **Multi-label tags:** every scene at or above `TAG_SCORE`, plus the people category.
- **Uncertain:** top scene below `SCENE_MIN` → `Needs Review`. Unsupported content (paintings, drawings) is never a destination. Unclassified scenery → `Others`.
- **Empty folders:** only folders with photos are created.
- **Manual control:** users can change categories, edit descriptions, rename folders, and correct predictions before confirming. Manual categorization works when AI is unavailable.
- **Locality:** all inference in the browser (Web Worker). No paid APIs, no servers, no uploads. Models load only when used and are reused once loaded.
- **Preservation:** originals are read only.

### Evaluation rules (keep)
- CLIP scores are relative values from a softmax over each label list, not calibrated probabilities. Thresholds are valid only for the exact lists in `categorize.ts`.
- Tune thresholds on dev and tune only. Run the held-out test once, after freezing settings.
- Ground truth comes from looking at the photo, never from model output.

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
