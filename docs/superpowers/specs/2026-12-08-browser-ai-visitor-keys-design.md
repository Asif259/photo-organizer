# AI in the browser, with each visitor's own key

Date: 2026-12-08. Status: approved and built.

## Why

AI organizing works only on localhost, because the backend holds the keys and refuses AI on Vercel.
Visitors of https://photonizer.vercel.app should be able to use AI with their own provider keys.

## Goals

- AI works on the live site and locally, with no backend.
- A visitor's key and photos go only to the provider they chose. Our servers never see them.
- Same behavior as today: ordered providers with failover, folder suggestions, one request per photo, validated answers, manual edits win.

## Non-goals

- Accounts, a shared key, usage limits or billing.
- Measuring accuracy, or any new AI feature.
- Moving keys from `backend/data/providers.json`. Local users enter them once more.

## Approaches

| | A. Browser calls the provider (chosen) | B. Vercel backend relays |
|---|---|---|
| Keys and photos | never reach our server | pass through it |
| Public endpoint to abuse | none | yes, and custom URLs would need blocking |
| Code | engine rewritten in TypeScript | Python engine reused |

The user chose A and approved removing the Python AI engine.

## Design

**Engine** (`frontend/lib/ai/`), plain `fetch`, no new dependency. A port of `backend/ai.py` and `backend/aiengine/`:

- Adapters for Gemini, Claude and OpenAI-compatible APIs: complete (text plus optional JPEG) and list models.
- Claude sends `anthropic-dangerous-direct-browser-access: true` and now always needs a key.
- Provider error (auth, rate limit, server, timeout, blocked request): cool down 5 minutes, try the next one. Content error (refusal, cut off, not JSON): fail this photo only.
- Both system prompts unchanged. Same folder, pattern and "Needs Review" validation.
- Error messages and the JSON report hold the provider label, never a key or URL.

**Keys.** Provider list, order and models are saved in `localStorage`. Keys go to `sessionStorage`
(gone when the tab closes), or `localStorage` if the visitor ticks "Remember on this device".
The key field never shows a saved key. Changing a provider's address drops its key.

**Providers.** Live site: Gemini, Claude, OpenAI, OpenRouter, Groq, DeepSeek and a custom OpenAI-compatible
address with editable name and URL (added at the user's request). Ollama and LM Studio appear only on localhost; a local server may also need to allow the page's origin.

**UI.** The panel always shows. It says: photos (1024 px, metadata removed) are sent to the enabled
providers when sorting starts; keys stay in this browser, where any script on the page could read them.

**Removed.** `backend/ai.py`, `backend/aiengine/`, their two test files, the router and `DELETE` CORS
method in `main.py`, `anthropic` from `requirements.txt` (`httpx` stays: other tests need it).
`backend/data/providers.json` is left on disk and git-ignored; delete it yourself when ready.

## Rules this changes

- CLAUDE.md: "Never send them to the browser" and "AI routes are local-only and off on Vercel" are replaced by the key rules above. The Stack and backend lines stop mentioning AI.
- The attached engine readme ("Keys never reach the browser", "Bind the UI to localhost") no longer applies.

## Testing

- Unit tests with a fake `fetch`: failover and cooldown, content errors, fenced JSON, folder and pattern validation, key never in an error, key storage choice.
- Browser run against a fake local provider.
- Update `scripts/production-smoke.mjs`.
- Real browser access was checked only by preflight for the six cloud providers. No real key has been used.

## Left to the builder

File layout, wording, and updating README, AGENTS.md, PRODUCT.md, PROJECT_STATUS.md and LEARNING.md.
