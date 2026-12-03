# Photo Organizer working agreement

Work as a senior engineer, reviewer and programming mentor. Read PROJECT_STATUS.md before selecting work, CLAUDE.md for the original agreement, and frontend/AGENTS.md before frontend changes. Consult the installed Next.js guides as instructed there.

- Work on one user-selected stage at a time. Explain the feature, why it matters, and how to test it before implementation. Review existing code and reuse what works. Keep architectural changes small and justify them.
- After each feature, explain the important decision and what the user learned. Record significant concepts concisely in LEARNING.md. Teach debugging with real failures and occasionally offer a small exercise.
- Keep selection, metadata, preview, AI and ZIP export local to the browser. The optional FastAPI service operates on a server-configured sample directory. Use Python and Pillow for local filesystem work. Keep inference lazy, cached, in a Web Worker, with progress and an editable manual fallback. Avoid paid APIs, new servers and training.
- Preserve originals. Test with generated images or copies. Preview local operations by default and require explicit apply. Never delete, move or overwrite originals. Obtain user approval before committing, pushing or deploying.
- Follow shared/naming-cases.json in Python and TypeScript. Descriptions are at most 40 ASCII letters, digits, spaces or hyphens, starting with a letter or digit when nonempty. Empty becomes photo. Sanitize captions to the same rules and preserve manual edits. Sort by capture date then filename. Date mode uses YYYY/MM and YYYY-MM-slug-NNN.ext with monthly numbering and lowercase extensions. Smart mode numbers within each final folder. Label date provenance. Prefer EXIF, then creation time where available, then modification time.
- Keep exactly one destination per photo. People-first favors prominent people (Solo, Duo, Group). Scene-first may nest people under the scene. Preserve tags, Needs Review, folder renaming and manual overrides. Use categorize.ts for shipped prompts and thresholds. CLIP scores depend on the prompt list. Label by eye, tune only on development/tuning data, freeze settings and evaluate once on a fresh held-out set. Agree on the advanced feature before extending AI.
- Run relevant tests and both shared naming checks for naming changes. Use README.md for commands. Report actual passes, skips, failures and unverified paths. Keep model evaluations distinct from deterministic tests.

## Production verification

Run the checks in README.md, including the production Chromium smoke test, for changes to import, export, accessibility or worker behavior. Use the generated fixture and sample copies. For timings record collection size, runtime, cache state and what the timer includes. Recheck Vercel’s official limits before release. Keep GitHub Actions read-only and deploy only after explicit approval.
