# Photo Organizer status · 2026-12-03

Stage 4 is verified locally and awaiting deployment approval. The core organizer works. Smart folders are integrated in beta. The four stages below track remaining work independently of historical phase numbers.

**2026-12-08:** multi-provider AI organizing replaced the browser models, smart modes, semantic search and custom categories. It now runs in the browser with each visitor's own key; the Python AI routes are removed. Tested with a fake provider only, never a real one. AI notes below are historical.

## Implemented

- Next.js 16, React 19, TypeScript, Tailwind and shadcn/ui provide local JPEG/PNG selection, EXIF dates via exifr, thumbnails, editable descriptions and a change preview. A shared planner drives the preview and JSZip export. Edits invalidate an older ZIP. The optional backend health check never gates export.
- Browser-side Transformers.js loads three models in a worker on demand. Florence-2-base-ft (q4) suggests filename text. CLIP ViT-B/32 (q8) scores scenes and provides a people fallback. DETR-ResNet-50 (q8) counts prominent people. Users can organize by date (initial mode), people first or scene first, override suggestions and rename folders. Tags do not duplicate files.
- People boxes require score ≥0.8 and area ≥5%. Without a prominent box, a winning CLIP people label needs ≥0.7. A scene needs ≥0.3. Scene tags start at 0.15. Uncertain scenes can go to Needs Review. Both smart modes reuse the same inference.
- Python 3.13, Pillow and FastAPI implement local scanning, date planning and sample-only health/list/plan endpoints. The CLI previews by default, copies on explicit apply, verifies new copies with SHA-256 and journals completed destinations.

## Remaining stages and acceptance criteria

| Stage | Remaining work | Acceptance criteria |
|---|---|---|
| 1. Complete smart organization | Folder editing and review counts are fixed. Clarify Nature/Others and evaluate both modes. Historical people-first accuracy was 37/54 (68.5%, 95% interval 55–79%), with 17/20 people photos and 20/34 scenes. Crowds, distant people, dunes and historical images remain difficult. | A user can type a full folder name, revise it and export the exact preview. Renaming Needs Review preserves the count. Freeze rules and success criteria before testing on newly labeled photos. Report each mode’s accuracy, incorrect automatic assignments and review rate. Use test3 only as historical evidence. |
| 2. Complete core functionality | Private temporary files, checksum checks on resume and a generated ZIP fixture are implemented. | Tests using generated photos show that unrelated files survive, competing copies do not clobber each other and a changed destination is reported on resume. With AI and backend unavailable, select → edit → preview → export preserves every selected photo’s bytes. |
| 3. Advanced AI features · implemented | Optional similar-shot comparison and preferred picks, editable event groups, semantic search, exposure/blur review, custom zero-shot and manual categories, and GPS groups. Event, location and custom assignments feed the existing preview and ZIP. | Similar inputs group in synthetic tests. Browser review supports splitting, merging and renaming, three example search queries return ranked results, known GPS is grouped and missing GPS stays visible. ZIP verification preserves all four input files byte-for-byte. |
| 4. Production readiness | Local checks and clean-install smoke passed. Hosted CI and a Vercel preview await approval. | Record tested environments, timings and failures. Run backend/frontend tests, naming checks, lint, type check and build. Smoke-test the production browser flow without a backend. Obtain approval before deployment, then verify the approved release with sample photos. |

## Known issues and limits

- Browser file dates fall back directly to modification time. The CLI can use creation time and scans only the selected directory. HEIC is unsupported. Large in-memory ZIPs can exhaust memory. The first full AI download is approximately 512 MB. Scene-first quality, sustained full-model throughput and low-end device memory limits remain unmeasured.
- The optional sample API needs a bundled sample directory for list/plan. Historical deployment notes do not establish current availability.

## Historical pre-Stage-3 review

Backend pytest passed 47 tests with one TestClient dependency deprecation warning. Frontend passed 41 tests including the byte-for-byte ZIP round-trip with local samples. The opt-in real-model test was skipped. Shared Node naming checks passed (9 description and 2 filename cases). TypeScript passed. ESLint reported one unused binding in eval/evaluate.mjs and no errors. Browser inference, production build and live deployment were not rerun for this review. Historical model measurements and dataset limitations are recorded in frontend/eval/RESULTS.md.


## Stage 3 verification

- In a production Chrome run with four local inputs (beach, repeated beach, food and a generated geotagged image), the thumbnail/GPS review took 140–141 ms across two runs. With CLIP weights preloaded in browser storage, the first four-photo search took 2.08–2.62 s, new queries took 311–321 ms, and repeating a query took 24–32 ms. These are observed click-to-result times including browser automation overhead. Internet download time and low-end device performance remain unmeasured.
- The same run produced three custom category suggestions, located the generated GPS tag and kept the other three photos in GPS unavailable. All four downloaded files matched the input bytes, including the repeated shot.
- On 24 previously labeled development photos, Node/CPU took 669 ms to decode and run the joint CLIP graph with three prompts per image after loading the model. The first two results for food, mountains and solo portraits matched their respective existing labels. This is a retrieval smoke check. Held-out search relevance, event accuracy and human preference agreement remain unmeasured.
- Frontend tests with real-model tests enabled passed 47/47. Similarity, exposure and event boundaries are heuristic. A search ranks every input, even when the collection contains no good match. Collection changes restart review drafts. File-derived caches are session-local.
- Repeat verification passed all 47 frontend tests with real models enabled and all 47 backend tests (one TestClient deprecation warning). In a four-photo Node/CPU check after model loading, decoding and producing CLIP vectors took 221 ms. Ranking the four cached vectors averaged 0.006 ms over 1,000 repetitions. The labeled food photo ranked first for “food photographs”.


## Stage 4 verification · local production build

- JSON metadata/organization report uses the same plan as the ZIP. Output segments and filenames are validated, case-insensitive duplicate paths are rejected, and smart-folder edits stay attached to their original inputs. The CLI uses exclusive temporary files and checks both source and destination hashes before accepting a recovered copy.
- Production Chrome, Apple M4, Node 24.21: 117 local evaluation JPEGs imported in 78 ms. Thumbnail/GPS inspection and grouping took 898 ms. Building and downloading the 23,964,667-byte ZIP took 317 ms. A 501-file generated stress test mounted 48 cards initially, expanded to 96, and exported all 501 report entries. Renderer JS heap was 20 MiB at the sample point. This excludes native image buffers and worker memory.
- The mobile workflow compared archive bytes with originals, checked EXIF and fallback dates, corrupt-image feedback, duplicate imports, invalidation after edits and JSON destinations. Manual import and export issued only same-origin GET requests with the backend unset. Simulated missing Worker and failed worker initialization left manual export available. Cache call-count checks and real-model tests run separately.
- Warm offline ZIP export succeeded. With CLIP initialized and its weights preseeded, two new queries in a disconnected tab took 310 and 308 ms, and a repeated query took 34 ms. Startup with an empty cache requires connectivity. There is no guaranteed offline reload.
- Local checks include TypeScript, ESLint, production build, shared naming rules, Python tests (49 passed, one TestClient deprecation), frontend tests with real inference (52 passed, zero skipped), and browser smoke. A separate clean install built and passed browser checks with only the committed-style generated fixture (50 deterministic tests passed, two model tests skipped).
- npm audit and pip-audit reported zero known advisories for the audited packages. A tracked-file scan found no matching common private-key, GitHub-token or AWS-key patterns. FastAPI exposes health and sample listing/planning, with no client-selected directory or image-upload route. It stays local for this release.
- Remaining release checks: GitHub-hosted execution, approved Vercel preview and HTTPS smoke. Safari, Firefox, screen readers, physical low-memory devices, cold public model-download timing and a fresh AI accuracy evaluation are outstanding. A genuine memory-exhaustion test was not run.

- Final accessibility pass: axe found a horizontally scrolling preview table that keyboard users could not focus. The scroll region now has a label and a tab stop. The repeated WCAG A/AA scan returned zero violations on the 390-pixel dashboard with the generated EXIF fixture. The final Chromium smoke, lint, TypeScript and production build also passed.
