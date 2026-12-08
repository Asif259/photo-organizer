# Multi-provider AI organizing

Superseded in part by `2026-12-08-browser-ai-visitor-keys-design.md`: the engine and keys now live in the browser.

## Goal
Any AI provider organizes photos from the user's prompt: folders, descriptions and filename pattern.
The AI does image classification and organizing only. The old browser models are removed.

## Approaches
- **A (chosen):** copy `aiengine/` into `backend/`. Keys stay out of the browser. AI needs the local backend.
- **B:** rewrite the engine in TypeScript with keys in the browser. Works on Vercel, but exposes keys and depends on each provider's CORS.

## Flow
1. **Settings:** add a provider (preset, key, base URL), load models, test with a tiny image, enable, reorder, delete.
2. **Plan:** the user writes a prompt. One text call returns a folder list and a filename pattern. The user edits both.
3. **Classify:** the browser shrinks each photo to at most 1024 px JPEG. The backend sends one photo per request.
   The reply is a folder from the list (else `Needs Review`) and a description.
4. **Review:** manual edits win. Preview, ZIP and report work as before.

The AI never moves, renames or deletes files, and never returns a path. It only picks values that the app validates.

## Filename pattern
Tokens: `{year}` `{month}` `{day}` `{description}` `{folder}` `{seq}`. Default `{year}-{month}-{description}-{seq}`.
Literal text: letters, digits, hyphens. `{seq}` is required. The extension is added by the app.
The default gives the same names as today, so `shared/naming-cases.json` stays valid. The Python CLI keeps the default only.
Folders are one level, using the existing `validFolder` rule. Organizing by date (`YYYY/MM`) stays available without AI.

## Security
- Keys live in `backend/data/providers.json` (mode 0600, git-ignored). The browser only gets `public()`.
- Changing a provider's kind or base URL drops its saved key, so a key cannot be redirected to another server.
- AI routes accept only loopback `Host` headers and allowed `Origin`s, so other websites cannot call them.
  They are disabled on Vercel.
- Photos go only to the providers the user enabled. The UI says so, and that failover may use any enabled one.

## Removed
Browser workers and models, `@huggingface/transformers`, `frontend/eval/`, their tests,
people-first and scene-first modes, semantic search and custom categories.
Non-model review checks (blur, duplicates, events) stay.

## Done
Frontend tests, naming check, lint, type check, build and backend tests pass without network.
`CLAUDE.md`, `README.md` and `LEARNING.md` describe the new behavior.
Work happens on a new branch. Nothing is committed without permission.

## Not covered
Classification accuracy with any provider is unmeasured. The old evaluation numbers no longer apply.
