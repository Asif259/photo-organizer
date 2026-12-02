// Main-thread client for the caption worker. The worker is created on first use, so
// nothing is downloaded or started until the user asks for AI descriptions.
import type { WorkerRequest, WorkerResponse } from "./caption-protocol";

type Pending = { resolve: (caption: string) => void; reject: (error: CaptionError) => void };

/** fatal: the model cannot run, so stop. Otherwise only this photo failed. */
export class CaptionError extends Error {
  constructor(message: string, readonly fatal: boolean) {
    super(message);
    this.name = "CaptionError";
  }
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let progressListener: ((percent: number) => void) | null = null;

/** Workers and WebAssembly are needed. Checked on the client only (no server rendering). */
export function isAiSupported(): boolean {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

function rejectAll(message: string) {
  for (const request of pending.values()) request.reject(new CaptionError(message, true));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;

  const created = new Worker(new URL("./caption-worker.ts", import.meta.url), { type: "module" });
  created.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.type === "progress") {
      progressListener?.(message.percent);
      return;
    }
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.type === "result") request.resolve(message.caption);
    else request.reject(new CaptionError(message.message, message.fatal));
  };
  // The worker crashed (for example, out of memory). Fail every waiting photo and start clean next time.
  created.onerror = () => {
    rejectAll("The AI model stopped unexpectedly. Enter descriptions manually.");
    created.terminate();
    worker = null;
  };

  worker = created;
  return created;
}

/** Caption one photo. The model loads on the first call and stays loaded for later calls. */
export function captionPhoto(blob: Blob, onModelProgress?: (percent: number) => void): Promise<string> {
  progressListener = onModelProgress ?? null;
  const target = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const request: WorkerRequest = { type: "caption", id, blob };
    target.postMessage(request);
  });
}
