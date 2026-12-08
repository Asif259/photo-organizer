# LEARNING.md

Short notes on concepts we meet while building. One entry per concept: what it is, a simple analogy, and where we used it.

## Index
- [Virtual environment](#virtual-environment)
- [Client and server](#client-and-server)
- [HTTP endpoint and health check](#http-endpoint-and-health-check)

## Computer vision and image captioning
**Phase:** 5
**What:** A computer sees an image as numbers (height × width × 3 colour values). Classification picks one label from a fixed list. Captioning writes a free-form sentence.
**Analogy:** Classification is ticking a box on a form; captioning is describing the photo to a friend.
**Where:** `frontend/lib/ai/caption-model.ts`.

## Pretrained models and inference
**Phase:** 5
**What:** A pretrained model was trained once by its authors on large datasets. We only run inference: one forward pass per input, no learning. Florence-2 is an image-to-text model.
**Analogy:** Hiring an experienced photographer instead of teaching a beginner from scratch.
**Where:** `Florence2ForConditionalGeneration.from_pretrained` in `caption-model.ts`.

## How Florence-2 produces a caption
**Phase:** 5
**What:** (1) The processor resizes and normalizes the image into a tensor. (2) The vision encoder turns it into feature vectors. (3) A task token (`<CAPTION>`) says what to produce. (4) The decoder writes tokens one at a time, each conditioned on the image and the tokens so far. (5) Tokens are decoded to text.
**Analogy:** A translator who looks at the picture, then writes the sentence one word at a time, checking the picture as they go.
**Where:** `captionImage` in `caption-model.ts`; `MAX_NEW_TOKENS` caps the length.

## Quantization
**Phase:** 5
**What:** Storing weights in fewer bits (32-bit → 4-bit). Smaller download and less memory, with a small quality cost. Here: `dtype: "q4"` brings the model to about 320 MB.
**Analogy:** A photo saved as a compressed JPEG instead of a RAW file: much smaller, slightly less detail.
**Where:** `loadCaptioner` in `caption-model.ts`.

## CPU, WASM, and WebGPU
**Phase:** 5
**What:** A CPU runs a few operations at a time; a GPU runs thousands in parallel, which suits neural networks. In a browser, WASM runs the model on the CPU. WebGPU lets the browser use the GPU. We use WASM by default (not yet tested with WebGPU).
**Analogy:** One chef cooking every dish (CPU) versus a kitchen brigade cooking in parallel (GPU).

## Web Workers
**Phase:** 5
**What:** A Web Worker runs JavaScript on a separate thread. The page's UI thread stays free to paint and respond while the model downloads and runs.
**Analogy:** A kitchen assistant doing the cooking, so the waiter can keep serving tables.
**Where:** `caption-worker.ts` (worker), `captioner.ts` (client), `caption-protocol.ts` (messages).

## Model caching
**Phase:** 5
**What:** Transformers.js stores model files in the browser's Cache API by default, so the 320 MB download happens once per browser.
**Analogy:** Keeping a downloaded film on your phone instead of streaming it every time.

## Batching and yielding
**Phase:** 5
**What:** Photos are processed in batches of 4. Between batches the code awaits a zero-length timeout, which lets the browser paint progress.
**Analogy:** Washing dishes in batches and checking on the guests between them.
**Where:** `suggestDescriptions` in `components/photo-dashboard.tsx`.

## Fatal vs per-item errors
**Phase:** 5
**What:** A corrupt photo fails only itself and the batch continues. A model or memory failure stops the batch, because every photo would fail the same way.
**Analogy:** A single bad egg is thrown out; a broken oven stops the bakery.
**Where:** `CaptionError.fatal` in `captioner.ts`, `caption-worker.ts`.

## Ground truth
**Phase:** 5 (smart organization)
**What:** The correct answer, written by a person looking at the photo. Accuracy is only meaningful against ground truth. Model output is never ground truth.
**Here:** 47 photos labeled by eye (e.g. 005 = Solo, 028 = Food). Labels are from one annotator.
**Where:** `frontend/eval/manifest.json`.

## Confusion matrix and accuracy
**Phase:** 5
**What:** A table of expected folder vs predicted folder. Accuracy = correct / total. Precision = of the photos the model put in a folder, how many were right. Recall = of the photos that belong in a folder, how many the model found.
**Here:** Test set, 11 photos: accuracy 8/11 = 72.7%. Wrong ones: Nature→Beach, Food→Others, Group→Solo.
**Where:** `frontend/eval/evaluate.mjs`, `frontend/eval/RESULTS.md`.

## Mean absolute error (counting)
**Phase:** 5
**What:** Average of |predicted count − true count|. 0 is perfect. It keeps overcounts and undercounts from cancelling out.
**Here:** Prominent-person MAE 0.20 with the fallback vs 0.40 without (test set).

## Confidence thresholds
**Phase:** 5
**What:** A cutoff on a score. Below it, the system refuses to decide (Needs Review). CLIP scores are relative values from a softmax over the label list, not probabilities, so a threshold only works for the exact label list it was chosen with.
**Here:** On dev+tune, people-fallback thresholds 0.6, 0.7 and 0.8 gave identical accuracy (86.1% at the chosen scene threshold). But photo 005 sits 0.013 below 0.7 and flips with a tiny change, so the threshold is fragile near that point.

## False positives and false negatives
**Phase:** 5
**What:** False positive = wrongly assigned (predicted Food, true Others). False negative = missed (a real Solo photo predicted Animals). Lowering a threshold trades one for the other.

## Overfitting
**Phase:** 5
**What:** Tuning rules until they fit the data you measured, so the score looks better than it will be on new photos. Guard: separate dev, tune, and test sets; run the test set once.
**Here:** The tune set (12 photos) could not separate settings: 135 combinations, all 100%. Dev results were optimistic (79.2%). Later, scene prompts written while looking at the first photos scored ~85–90% on them but only 20/34 (59%) on 54 new held-out photos: the prompts fit the photos they were written for. A threshold search over 252 settings on 63 photos gained 2 photos, which is mostly noise, so nothing was changed.

## Human-in-the-loop
**Phase:** 5
**What:** The model proposes, a person decides. Uncertain photos go to Needs Review; every category can be changed before the ZIP is built.
**Analogy:** A spellchecker that underlines words instead of silently rewriting them.

## Unit vs integration tests
**Phase:** 6
**What:** A unit test checks one function with fake inputs (`planPhotos` ordering). An integration test runs several parts together on real data (sample photos → ZIP → reopen → compare bytes). Unit tests are fast and pinpoint bugs; integration tests catch the seams between parts.
**Analogy:** Testing each brick's strength (unit) versus building a wall and pushing on it (integration).
**Where:** `frontend/tests/photos.test.mts` (unit), `frontend/tests/zip.integration.test.mts`, `backend/tests/test_organizer.py`.

## Regression tests
**Phase:** 6
**What:** When a bug is found, first write a test that fails on it, then fix. The test then guards against the bug coming back. The re-run bug (a new photo silently skipped) has its own test.
**Analogy:** Keeping the broken part to prove the repair worked, then testing that it stays fixed.
**Where:** `test_new_earlier_photo_shifts_numbers_and_is_refused_not_skipped`.

## Debugging approach
**Phase:** 6
**What:** Reproduce first, shrink the case, read the logs, then change one thing at a time. Use the browser's console and the test output as evidence, not guesses.
**Analogy:** A mechanic who reproduces the noise before touching the engine.
**Where:** Playwright console checks, `pytest -q`, `npm test`.

## Environment variables
**Phase:** 6
**What:** Settings that change per environment (URLs, allowed origins) live outside the code. Server-only variables stay secret. `NEXT_PUBLIC_*` variables are copied into the browser bundle at build time, so changing one needs a rebuild.
**Analogy:** A hotel key card configured at check-in (build time) versus a room safe code you can change any time (runtime).
**Where:** `frontend/lib/api.ts` (`NEXT_PUBLIC_API_URL`), `backend/main.py` (`CORS_ORIGINS`, `SAMPLE_DIR`).

## Production build
**Phase:** 6
**What:** `next build` compiles and optimizes the app ahead of time; `next start` serves it. Dev mode skips optimization and hot-reloads, so bugs can differ. Test the production build before deploying.
**Analogy:** Rehearsing with the real stage setup, not the sound check.
**Where:** `frontend/package.json` scripts.

## Serverless functions and cold starts
**Phase:** 6
**What:** A serverless function runs only when called. The first call after idle time must start the runtime (a cold start), which adds latency. Limits such as duration and memory apply per call.
**Analogy:** A shop that opens its doors only when a customer arrives; the first customer waits for the lights to come on.
**Where:** Why the backend is optional: `checkBackend` in `frontend/lib/api.ts` times out after 3 seconds and reports "unreachable".

## Atomic no-overwrite copy
**Phase:** 5
**What:** Write to `name.part`, then `os.link(part, final)`. Link is atomic and fails if `final` exists, so no check-then-write race can overwrite a file. Then delete the `.part`.
**Analogy:** Filing a document in a drawer that refuses to close if a file with that name already sits there.
**Where:** `copy_no_overwrite` in `backend/organizer.py`.

## Checksums and data integrity
**Phase:** 5
**What:** `sha256` is a fingerprint of the bytes. Hash the source while copying, hash the copy afterwards; if they differ, delete the copy. The log stores the fingerprint for later checks.
**Analogy:** Photocopying a signed contract and comparing the signatures before trusting the copy.
**Where:** `sha256_file`, `apply_plan` in `backend/organizer.py`.

## Journal and recovery
**Phase:** 5
**What:** Append one JSON line per finished copy, and `fsync` it. A re-run reads the journal and skips completed work. A torn last line from a crash is ignored.
**Analogy:** A checklist on the wall: tick each box as you finish, so after an interruption you resume where you stopped.
**Where:** `.organize-log.jsonl`, `read_log`, `append_log`.

## Memory: streaming chunks
**Phase:** 5
**What:** Read and write files in 1 MiB chunks instead of loading whole files. Memory stays flat regardless of photo size. The browser ZIP is the exception: JSZip holds the whole archive in memory, so big libraries should use the local tool.
**Analogy:** Pouring water through a hose in buckets, not hauling the whole pool at once.
**Where:** `CHUNK_SIZE` in `backend/organizer.py`; `buildOrganizedZip` in `frontend/lib/zip.ts`.

## Bounded concurrency
**Phase:** 5
**What:** `mapLimit` runs at most N async jobs at once. Starting 2,000 file reads together costs memory and slows the UI; a small pool finishes faster overall.
**Analogy:** Six cashiers serving a queue, not 2,000 people at the counter at once.
**Where:** `frontend/lib/concurrency.ts`.

## Web Workers (not used yet)
**Phase:** 5
**What:** A Web Worker runs JavaScript on a background thread so the UI stays responsive. Add one only when measured UI blocking appears.
**Analogy:** A kitchen assistant doing prep, so the chef keeps talking to customers.
**Where:** Not implemented. Decision in the Phase 5 summary.

## Shared rules across languages
**Phase:** 5
**What:** One JSON fixture (`shared/naming-cases.json`) is read by both the Python tests and a Node script. A rule change that breaks either side fails a test.
**Analogy:** Two cookbooks sharing one master recipe card: if the card changes, both kitchens hear about it.
**Where:** `backend/tests/test_naming_consistency.py`, `frontend/scripts/check-naming.mts`.

## Browser File APIs
**Phase:** 4
**What:** A `<input type="file">` or a drop event gives `File` objects. A `File` can be read (`exifr`), turned into a preview with `URL.createObjectURL` (revoke it later), and packed into a ZIP. Files never leave the device unless code sends them.
**Analogy:** Handing a photo across the table: you can look at it, copy it, or put it in an envelope, but the original stays in your hand.
**Where:** `components/photo-dropzone.tsx`, `lib/metadata.ts`, `lib/zip.ts`.

## Client components and state
**Phase:** 4
**What:** `"use client"` marks components that run in the browser and can hold state. `useState` holds data that changes; `useMemo` caches derived data (the plan) so it recomputes only when items change.
**Analogy:** A whiteboard (state) that the app redraws from; `useMemo` is the copy you only redo when the whiteboard changes.
**Where:** `components/photo-dashboard.tsx`.

## Immutable updates and stale results
**Phase:** 4
**What:** Changing state means creating a new array or object, never mutating the old one. Comparing references (`zip.items === items`) then tells you whether a cached result still matches the current data.
**Analogy:** Each edit prints a new page. A label printed for page 3 is valid only while page 3 is the current one.
**Where:** `zipIsCurrent` in `components/photo-dashboard.tsx`.

## Dynamic import
**Phase:** 4
**What:** `await import("pkg")` loads a module only when that line runs, instead of at page load. Use it for heavy libraries needed only on an action.
**Analogy:** Ordering a part only when the machine needs it, instead of stocking it at the start of the day.
**Where:** `lib/metadata.ts` (exifr), `lib/zip.ts` (jszip).

## Optional backend
**Phase:** 4
**What:** The dashboard works with no backend. The backend check is a timed `fetch` to `/health`; if it fails or hangs, the badge shows offline and nothing else changes.
**Analogy:** A car's GPS: nice to have, but driving doesn't stop when it's down.
**Where:** `lib/api.ts`, `components/photo-dashboard.tsx`.

## HTTP, REST, and endpoints
**Phase:** 3
**What:** HTTP is request-response: the client sends a method (GET reads, POST creates/runs), a path, and optional JSON body; the server returns a status code and body. A REST endpoint is one method + one path with a clear job.
**Analogy:** A restaurant counter: you order from the menu (endpoints) and the kitchen returns a plate or a "sorry, not available" (status code).
**Where:** `backend/main.py`: `GET /api/photos`, `POST /api/plan`.

## Status codes
**Phase:** 3
**What:** 200 success, 422 input failed validation, 500 server fault. 4xx blames the client, 5xx blames the server.
**Analogy:** 422 is "your form is incomplete"; 500 is "the kitchen is on fire".
**Where:** `main.py`, `tests/test_api.py`.

## Pydantic schemas
**Phase:** 3
**What:** A `BaseModel` declares the shape of JSON in and out. FastAPI validates requests automatically and filters responses to the declared fields.
**Analogy:** A bouncer with a guest list: anything not on the list is turned away or dropped.
**Where:** `backend/schemas.py`.

## Dependency injection (`Depends`)
**Phase:** 3
**What:** FastAPI passes a value into an endpoint by declaring `Depends(function)`. Tests can swap the function with `app.dependency_overrides`.
**Analogy:** A plug-in part: swap the real power supply for a test battery without rewiring the device.
**Where:** `get_sample_dir` in `backend/main.py`.

## Path safety
**Phase:** 3
**What:** Never let a client pick a server path. The server chooses the folder; the client sends only names. Validated text (`pattern`) blocks `..` and `/`.
**Analogy:** A library lets you request a book by title, not by walking into the storage room yourself.
**Where:** `Description` in `backend/schemas.py`, `get_sample_dir` in `backend/main.py`.

## CORS
**Phase:** 3
**What:** A browser blocks JavaScript from reading responses from a different origin (scheme + host + port) unless the server sends `Access-Control-Allow-Origin`. `localhost:3000` (frontend) and `localhost:8000` (API) are different origins.
**Analogy:** A building's security desk: it checks the visitor's ID before letting them into a different floor.
**Where:** `CORSMiddleware` in `backend/main.py`.

## pathlib
**Phase:** 2
**What:** `Path` objects represent file paths. Use `/` to join, `.suffix` for extension, `.iterdir()` to list, `.is_file()` to check.
**Analogy:** A map with named roads instead of typing street addresses by hand.
**Where:** `backend/photos.py` `scan_photos`.

## EXIF metadata
**Phase:** 2
**What:** Hidden data a camera writes into a photo file, such as capture time. Pillow reads it with `getexif()`. Dates live in a sub-block (tag `0x8769`), tag `0x9003` = DateTimeOriginal.
**Analogy:** A sticky note stuck inside the envelope: the photo is the letter, EXIF is the note.
**Where:** `backend/photos.py` `read_exif_date`.

## datetime
**Phase:** 2
**What:** `datetime.strptime` turns text into a date object; `datetime.fromtimestamp` turns a number of seconds into one. Compare dates directly; sort on them.
**Analogy:** A calendar you can ask "which is earlier?" without counting days yourself.
**Where:** `backend/photos.py`.

## dataclasses
**Phase:** 2
**What:** `@dataclass` writes the boilerplate for a class that just holds fields. `frozen=True` makes instances read-only.
**Analogy:** A labelled form that can't be edited after it is filed.
**Where:** `PhotoDate`, `PlannedMove`.

## Sorting with a key
**Phase:** 2
**What:** `list.sort(key=...)` orders items by a value you pick. A tuple key sorts by the first item, then ties by the second.
**Analogy:** Sort guests by last name, then first name.
**Where:** `backend/planner.py` `build_plan`.

## Exception handling
**Phase:** 2
**What:** Use `try/except` around code that can fail on bad input (corrupt image). Catch the specific error, and return a safe fallback instead of crashing.
**Analogy:** A smoke detector that warns you and keeps the house running, rather than shutting the power off.
**Where:** `read_exif_date`.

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

## Stage 3 · Reviewing a collection locally

- **Perceptual hashing and comparison.** Resize each photo to the same scale, average luminance in a 9 × 8 grid, then compare adjacent cells to produce 64 bits. Hamming distance counts differing bits. Shots within eight bits and 35 levels per mean color channel can share a comparison group. A crop or a new viewpoint can change the hash substantially. Two plain walls can look alike to it.
- **Clustering events.** Sort by capture time, falling back to the displayed modification date. Join neighboring shots within two hours, extending to four for visually similar neighbors. A GPS jump over 25 km starts a new event. This is a chain of local decisions, so a long outing can stay together. File modification times from a bulk import can also create a false event. Split, merge or rename before applying. The most frequent available description or tag supplies the suggested name.
- **Image embeddings and semantic search.** CLIP places image and text content in the same 512-dimensional vector space. Cosine similarity is the dot product divided by the product of the vector lengths. A higher value means the vectors point in more similar directions. Ranking all photos by that value lets “food photographs” retrieve a meal without the word “food” in its filename. A compound request about people, place and time can still match only part of the question.
- **Caching.** The shipped CLIP graph computes image and text vectors together. Keep the image vector from normal scene analysis or a search. A new query still needs one joint model call when the photos are indexed. A repeated query can reuse both sides and run only vector comparisons. Results live in memory. Browser storage caches the model files.
- **Quality measurements.** On a 72 × 72 thumbnail, the variance of a Laplacian edge filter measures local detail. Values below 45 flag possible blur. A fraction above 55% of pixels below luminance 24 or above 231 flags possible underexposure or overexposure. Those are measurable properties. A soft portrait or a high-key photograph can be exactly what the photographer intended.
- **Ranking a preferred shot.** Within each similar set, sort by log(1 + edge variance) minus five times the combined dark and bright fractions. The logarithm reduces the advantage of extremely detailed images. Noise can still win, and expressions or composition are outside the score. Review the side-by-side images. Every shot remains in the export.
- **Custom categories.** Zero-shot classification compares an image with text prompts for new labels without training. An “unrelated photograph” prompt gives the image an alternative when the supplied labels fit poorly. Scores are relative similarities. Review suggestions, apply them or use the same categories manually.
- **Location groups.** The haversine formula measures distance along the earth’s surface. Each geotagged photo joins the first group whose representative lies within 1 km, so input order can affect a boundary. Coordinates are local EXIF data. Missing GPS stays explicitly unavailable.

**Try it:** Compare a sharp shot with a blurred copy, then search for their subject. Their quality scores can differ while their semantic rankings stay close.

**Reading the timing:** Model loading, image decoding, inference, vector comparison and displaying results are separate costs. The four-photo CPU check measured 221 ms for decoding and inference after loading CLIP. With both sides already cached, ranking alone averaged 0.006 ms. The browser click-to-result measurements in PROJECT_STATUS.md include interface and worker overhead.

## Stage 4 · Production readiness

- **Export boundaries.** A preview is editable UI. At archive creation, validate every destination and detect duplicate paths, including case differences. Using the same planned rows for the JSON report and ZIP lets someone check what each original became.
- **Memory and latency.** Browser image decoding, JavaScript objects, worker model memory and ZIP buffers use different memory pools. The 501-photo test measured the renderer’s JavaScript heap only. Rendering 48 cards initially and loading thumbnails lazily limits interactive work while the full plan remains exportable.
- **Offline behavior.** Model weights, the runtime, application chunks and in-memory photo vectors have different lifetimes. Disconnect after warming each path and try an edit, a fresh search and an export. A warm tab succeeding establishes a narrower guarantee than a fresh offline launch.
- **Failure isolation.** Simulate a worker startup failure to exercise recovery consistently in CI. Run separate tests with actual models to verify inference. Compare original and exported bytes to check that recovery preserved the photos.
- **Safe recovery.** A private, exclusively created temporary file belongs to one copy operation. A journal checksum lets a retry distinguish an intact copy from a destination or source that changed. Conflicts are reported for review.
- **Hosting and privacy.** Prerendered pages can deliver an interactive organizer whose inputs and inference remain local. Test that property by observing outgoing requests during a real workflow. An uploaded deployment, a local build and a hosted CI run are three different checks.

## Accessible workspace styling

The primary import action uses marigold against evergreen. Its visible text and image icon identify the action independently of color. The first keyboard link jumps to import, and reduced-motion preferences disable the entrance animation. Verify computed colors and screenshots on the production build: a passing type check cannot tell whether the browser received a stylesheet.

## A gallery-first workflow

Moving photo cards ahead of export lets people inspect the inputs and proposed names before creating a ZIP. On narrow screens, section links provide direct keyboard and touch access to controls below a long collection. Browser workflow tests verify that moving controls preserves the underlying operations.

## Provider failover and untrusted model output

**What:** One function over many AI providers. A failing provider cools down and the next one answers. The model's reply is input from outside, so folder names and patterns are checked against rules before use.
**Analogy:** A call list: if the first person does not pick up, ring the next, and still check what they tell you.
**Where:** `frontend/lib/ai/engine.ts`.

**Try it:** Add a provider with a wrong key above a working one. Press Sort and see which provider each photo reports.

## Whose key, and where it lives

**What:** A shared server key lets every visitor spend your money, so each visitor brings their own and the browser calls the provider directly. This works only if the provider allows it (CORS: the browser asks first, with a "preflight" request). A key in the browser can be read by any script on the page (XSS), so it is kept for the tab only unless the visitor asks otherwise.
**Where:** `frontend/lib/ai/store.ts`, `frontend/lib/ai/providers.ts`.

**Try it:** Add a provider with a key, open DevTools, Application, Session Storage. Then tick "Remember on this device" and see where the key moves.
