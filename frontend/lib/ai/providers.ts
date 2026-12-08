// Calls AI providers straight from the browser with the visitor's own key. The key goes in a header to the
// provider only. Error messages hold no URL or key.

export type Kind = "gemini" | "anthropic" | "openai_compat";

export type Provider = {
  id: string;
  kind: Kind;
  label: string;
  base_url?: string; // openai_compat only
  custom?: boolean; // the visitor sets the name and address
  api_key: string;
  model: string;
  enabled: boolean;
  remember: boolean; // keep the key after the tab closes
};

/** `localOnly` presets are offered only when the app itself runs on this computer. */
export type Preset = { kind: Kind; label: string; base_url?: string; localOnly?: boolean };

export const PRESETS: Record<string, Preset> = {
  gemini: { kind: "gemini", label: "Google Gemini" },
  anthropic: { kind: "anthropic", label: "Anthropic Claude" },
  openai: { kind: "openai_compat", label: "OpenAI", base_url: "https://api.openai.com/v1" },
  openrouter: { kind: "openai_compat", label: "OpenRouter", base_url: "https://openrouter.ai/api/v1" },
  groq: { kind: "openai_compat", label: "Groq", base_url: "https://api.groq.com/openai/v1" },
  deepseek: { kind: "openai_compat", label: "DeepSeek", base_url: "https://api.deepseek.com/v1" },
  ollama: { kind: "openai_compat", label: "Ollama (local)", base_url: "http://localhost:11434/v1", localOnly: true },
  lmstudio: { kind: "openai_compat", label: "LM Studio (local)", base_url: "http://localhost:1234/v1", localOnly: true },
  custom: { kind: "openai_compat", label: "Custom (OpenAI-compatible)", base_url: "" },
};

export const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The provider failed; try another one. */
export class ProviderError extends Error {}
/** The provider answered, but not with usable content. */
export class ContentError extends Error {}

const TIMEOUT_MS = 120_000;
const MAX_CHARS = 5_000_000;
// Claude models that accept output_config.effort; anything else is sent without it.
const EFFORT_MODELS = /^claude-(fable|mythos|opus-5|sonnet-5|haiku-5|opus-4-[5-9]|sonnet-4-6)/;
const GEMINI = "https://generativelanguage.googleapis.com/v1beta";
const CLAUDE = "https://api.anthropic.com/v1";

/* eslint-disable @typescript-eslint/no-explicit-any -- provider replies are untrusted JSON, checked where read */

function target(p: Provider): { base: string; headers: Record<string, string> } {
  if (p.kind !== "openai_compat" && !p.api_key) throw new ProviderError("no API key");
  if (p.kind === "gemini") return { base: GEMINI, headers: { "x-goog-api-key": p.api_key } };
  if (p.kind === "anthropic") {
    return {
      base: CLAUDE,
      headers: {
        "x-api-key": p.api_key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
    };
  }
  const base = (p.base_url ?? "").replace(/\/+$/, "");
  const url = URL.canParse(base) ? new URL(base) : null;
  if (!url || (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL_HOSTS.has(url.hostname)))) {
    throw new ProviderError("the address must start with https:// (http:// only for this computer)");
  }
  return { base, headers: p.api_key ? { Authorization: `Bearer ${p.api_key}` } : {} };
}

async function request(p: Provider, path: string, fetcher: typeof fetch, body?: unknown): Promise<any> {
  const { base, headers } = target(p);
  let status: number;
  let text: string;
  try {
    const response = await fetcher(base + path, {
      method: body ? "POST" : "GET",
      headers: body ? { ...headers, "Content-Type": "application/json" } : headers,
      body: body ? JSON.stringify(body) : undefined,
      redirect: "error", // a redirect must not carry the key somewhere else
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    status = response.status;
    text = await response.text();
  } catch (cause) {
    throw new ProviderError(
      cause instanceof Error && cause.name === "TimeoutError"
        ? "timed out"
        : "request failed or was blocked; check the key and address",
    );
  }
  if (status >= 400) throw new ProviderError(`HTTP ${status}`);
  if (text.length > MAX_CHARS) throw new ProviderError("response too large");
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError("response was not JSON");
  }
}

/** The model's text. `image` is a base64 JPEG. */
export async function complete(
  p: Provider,
  system: string,
  prompt: string,
  maxTokens: number,
  image: string | undefined,
  fetcher: typeof fetch = fetch,
): Promise<string> {
  let text: unknown;
  let cutOff = false;
  if (p.kind === "gemini") {
    const parts = [...(image ? [{ inlineData: { mimeType: "image/jpeg", data: image } }] : []), { text: prompt }];
    const data = await request(p, `/models/${encodeURIComponent(p.model)}:generateContent`, fetcher, {
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts }],
      generationConfig: { maxOutputTokens: maxTokens },
    });
    const candidate = data?.candidates?.[0];
    cutOff = candidate?.finishReason === "MAX_TOKENS";
    text = candidate?.content?.parts?.map((part: any) => part?.text ?? "").join("");
  } else if (p.kind === "anthropic") {
    const content = image
      ? [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: image } }, { type: "text", text: prompt }]
      : prompt;
    const data = await request(p, "/messages", fetcher, {
      model: p.model,
      max_tokens: maxTokens,
      system,
      messages: [{ role: "user", content }],
      ...(EFFORT_MODELS.test(p.model) ? { output_config: { effort: "low" } } : {}),
    });
    if (data?.stop_reason === "refusal") throw new ContentError("declined to answer");
    cutOff = data?.stop_reason === "max_tokens";
    text = data?.content?.map((block: any) => (block?.type === "text" ? block.text : "")).join("");
  } else {
    const content = image
      ? [{ type: "text", text: prompt }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${image}` } }]
      : prompt;
    // OpenAI's own API wants max_completion_tokens; other servers use max_tokens.
    const limit = p.base_url?.includes("api.openai.com") ? "max_completion_tokens" : "max_tokens";
    const data = await request(p, "/chat/completions", fetcher, {
      model: p.model,
      [limit]: maxTokens,
      messages: [{ role: "system", content: system }, { role: "user", content }],
    });
    cutOff = data?.choices?.[0]?.finish_reason === "length";
    text = data?.choices?.[0]?.message?.content;
  }
  if (cutOff) throw new ContentError("answer cut off at the token limit");
  if (typeof text !== "string" || !text) throw new ContentError("empty or blocked answer");
  return text;
}

export async function listModels(p: Provider, fetcher: typeof fetch = fetch): Promise<string[]> {
  const path = p.kind === "gemini" ? "/models?pageSize=1000" : p.kind === "anthropic" ? "/models?limit=1000" : "/models";
  const data = await request(p, path, fetcher);
  const names: unknown[] =
    p.kind === "gemini"
      ? (data?.models ?? [])
          .filter((m: any) => m?.supportedGenerationMethods?.includes("generateContent"))
          .map((m: any) => String(m.name).replace(/^models\//, ""))
      : (data?.data ?? []).map((m: any) => m?.id);
  return names.filter((name): name is string => typeof name === "string").sort();
}
