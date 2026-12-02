// Main-thread client for the analysis worker. The worker is created on first use, so nothing
// downloads until the user asks for AI analysis.
import type { Analysis } from "../photos.ts";
import type { ModelName } from "./analyze-model";
import type {
  Vectors,
  WorkerRequest,
  WorkerResponse,
} from "./analyze-protocol";

/** fatal: the models cannot run, so stop. Otherwise only this photo failed. */
export class AnalysisError extends Error {
  constructor(
    message: string,
    readonly fatal: boolean,
  ) {
    super(message);
    this.name = "AnalysisError";
  }
}

type Progress = (model: ModelName, percent: number) => void;
type Pending = {
  progress?: Progress;
  resolve: (analysis: Analysis) => void;
  reject: (error: AnalysisError) => void;
};

const vectorRequests = new Map<
  number,
  {
    progress?: Progress;
    resolve: (value: Vectors) => void;
    reject: (error: AnalysisError) => void;
  }
>();
export function embed(
  blob: Blob,
  prompts: string[],
  progress?: (percent: number) => void,
): Promise<Vectors> {
  const target = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    vectorRequests.set(id, {
      resolve,
      reject,
      progress: (_, percent) => progress?.(percent),
    });
    target.postMessage({
      type: "vectors",
      id,
      blob,
      prompts,
    } satisfies WorkerRequest);
  });
}

let worker: Worker | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();

/** Workers and WebAssembly are needed. Checked on the client only (no server rendering). */
export function isAiSupported(): boolean {
  return typeof Worker !== "undefined" && typeof WebAssembly !== "undefined";
}

function rejectAll(message: string) {
  for (const request of pending.values())
    request.reject(new AnalysisError(message, true));
  pending.clear();
  for (const request of vectorRequests.values())
    request.reject(new AnalysisError(message, true));
  vectorRequests.clear();
}

function getWorker(): Worker {
  if (worker) return worker;

  const created = new Worker(new URL("./analyze-worker.ts", import.meta.url), {
    type: "module",
  });
  created.onmessage = (event: MessageEvent<WorkerResponse>) => {
    const message = event.data;
    if (message.type === "progress") {
      const request = pending.get(message.id) ?? vectorRequests.get(message.id);
      request?.progress?.(message.model, message.percent);
      return;
    }
    const vector = vectorRequests.get(message.id);
    if (vector) {
      vectorRequests.delete(message.id);
      if (message.type === "vectors") vector.resolve(message.vectors);
      else if (message.type === "error")
        vector.reject(new AnalysisError(message.message, message.fatal));
      return;
    }
    if (message.type === "vectors") return;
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
  const target = getWorker();
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, progress: onModelProgress });
    const request: WorkerRequest = { type: "analyze", id, blob };
    target.postMessage(request);
  });
}
