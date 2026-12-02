// Main-thread client for the analysis worker. The worker is created on first use, so nothing
// downloads until the user asks for AI analysis.
import type { Analysis } from "../photos.ts";
import type { ModelName } from "./analyze-model";
import type { WorkerRequest, WorkerResponse } from "./analyze-protocol";

/** fatal: the models cannot run, so stop. Otherwise only this photo failed. */
export class AnalysisError extends Error {
  constructor(message: string, readonly fatal: boolean) {
    super(message);
    this.name = "AnalysisError";
  }
}

type Pending = { resolve: (analysis: Analysis) => void; reject: (error: AnalysisError) => void };

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
let progressListener: ((model: ModelName, percent: number) => void) | null = null;

/** Workers and WebAssembly are needed. Checked on the client only (no server rendering). */
export function isAiSupported(): boolean {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

function rejectAll(message: string) {
  for (const request of pending.values()) request.reject(new AnalysisError(message, true));
  pending.clear();
}

function getWorker(): Worker {
  if (worker) return worker;

  const created = new Worker(new URL("./analyze-worker.ts", import.meta.url), { type: "module" });
  created.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.type === "progress") {
      progressListener?.(message.model, message.percent);
      return;
    }
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.type === "result") request.resolve(message.analysis);
    else request.reject(new AnalysisError(message.message, message.fatal));
  };
  // The worker crashed (for example, out of memory). Fail every waiting photo and start clean next time.
  created.onerror = () => {
    rejectAll("The AI models stopped unexpectedly. Enter categories manually.");
    created.terminate();
    worker = null;
  };

  worker = created;
  return created;
}

/** Analyze one photo. The models load on the first call and stay loaded for later calls. */
export function analyzePhoto(
  blob: Blob,
  onModelProgress?: (model: ModelName, percent: number) => void,
): Promise<Analysis> {
  progressListener = onModelProgress ?? null;
  const target = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    const request: WorkerRequest = { type: "analyze", id, blob };
    target.postMessage(request);
  });
}
