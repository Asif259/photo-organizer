// Talks to the local backend, which holds the provider keys. Photos are shrunk here before they are sent.
import { API_URL } from "../api";

export type Provider = {
  id: string;
  kind: "gemini" | "anthropic" | "openai_compat";
  label: string;
  base_url?: string;
  model: string;
  enabled: boolean;
  has_key: boolean;
};
export type Preset = { kind: Provider["kind"]; label: string; base_url?: string; needs_key: boolean };
export type Providers = { presets: Record<string, Preset>; providers: Provider[] };

const MAX_SIDE = 1024;

/** `fatal` means no photo can be sorted right now, so a batch should stop. */
export class AiError extends Error {
  constructor(
    message: string,
    readonly fatal: boolean,
  ) {
    super(message);
  }
}

export async function aiFetch<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  if (!API_URL) throw new AiError("AI needs the local backend. Set NEXT_PUBLIC_API_URL.", true);
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/ai${path}`, {
      method: init?.method ?? (init?.body ? "POST" : "GET"),
      headers: init?.body ? { "Content-Type": "application/json" } : undefined,
      body: init?.body ? JSON.stringify(init.body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new AiError("Cannot reach the local backend. Is it running?", true);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const detail = typeof data?.detail === "string" ? data.detail : `HTTP ${response.status}`;
    throw new AiError(detail, response.status !== 422);
  }
  return data as T;
}

/** The photo as a base64 JPEG no larger than 1024 px. Re-encoding also drops EXIF, including GPS. */
export async function shrinkImage(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new AiError("This image cannot be read.", false);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white"; // transparent PNG areas would turn black in JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}
