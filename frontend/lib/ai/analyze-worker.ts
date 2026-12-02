// Web Worker: runs the models off the main thread, so the page stays responsive
// during downloads and during each photo.
import { clipVectors, getClip } from "./clip";
import { RawImage } from "@huggingface/transformers";

import { analyzeImage, loadModels, type Models } from "./analyze-model";
import {
  friendlyError,
  type WorkerRequest,
  type WorkerResponse,
} from "./analyze-protocol";

// Typed view of the worker global, without pulling in the whole webworker lib.
const scope = self as unknown as {
  postMessage: (message: WorkerResponse) => void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

let loading: Promise<Models> | null = null;

// Load once per worker and reuse for every photo. A failed load is cleared so the next request retries.
function getModels(id: number): Promise<Models> {
  if (!loading) {
    loading = loadModels((model, percent) =>
      scope.postMessage({ type: "progress", id, model, percent }),
    ).catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

// A search and the dashboard analysis can overlap. Serialize inference to bound device memory.
let queue = Promise.resolve();
scope.onmessage = (event) => {
  queue = queue.then(() => handle(event.data));
};

async function handle(request: WorkerRequest) {
  // Step 1: read this photo. A corrupt file fails here and only this photo is skipped.
  let image: RawImage;
  try {
    image = await RawImage.fromBlob(request.blob); // reads the file; never writes it
  } catch (error) {
    console.error("Photo could not be decoded:", error);
    scope.postMessage({
      type: "error",
      id: request.id,
      message: "This photo could not be read. Enter its category manually.",
      fatal: false,
    });
    return;
  }

  // Step 2: run the models. A failure here affects every photo, so the batch stops.
  try {
    if (request.type === "vectors") {
      const clip = await getClip((percent) =>
        scope.postMessage({
          type: "progress",
          id: request.id,
          model: "clip",
          percent,
        }),
      );
      const vectors = await clipVectors(clip, image, request.prompts);
      scope.postMessage({ type: "vectors", id: request.id, vectors });
      return;
    }
    const models = await getModels(request.id);
    const analysis = await analyzeImage(models, image);
    scope.postMessage({ type: "result", id: request.id, analysis });
  } catch (error) {
    console.error("Analysis failed:", error);
    scope.postMessage({
      type: "error",
      id: request.id,
      message: friendlyError(error),
      fatal: true,
    });
  }
}
