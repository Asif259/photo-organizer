// Web Worker: runs the model off the main thread, so the page stays responsive
// during the download and during each caption.
import { RawImage } from "@huggingface/transformers";

import { captionImage, loadCaptioner, type Captioner } from "./caption-model";
import { friendlyError, type WorkerRequest, type WorkerResponse } from "./caption-protocol";

// Typed view of the worker global, without pulling in the whole webworker lib.
const scope = self as unknown as {
  postMessage: (message: WorkerResponse) => void;
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
};

let loading: Promise<Captioner> | null = null;

// Load once per worker and reuse for every photo. A failed load is cleared so the next request retries.
function getCaptioner(): Promise<Captioner> {
  if (!loading) {
    loading = loadCaptioner((percent) => scope.postMessage({ type: "progress", percent })).catch((error) => {
      loading = null;
      throw error;
    });
  }
  return loading;
}

scope.onmessage = async (event) => {
  const request = event.data;

  // Step 1: read this photo. A corrupt file fails here and only this photo is skipped.
  let image: RawImage;
  try {
    image = await RawImage.fromBlob(request.blob); // reads the file; never writes it
  } catch (error) {
    console.error("Photo could not be decoded:", error);
    scope.postMessage({
      type: "error",
      id: request.id,
      message: "This photo could not be read. Enter its description manually.",
      fatal: false,
    });
    return;
  }

  // Step 2: run the model. A failure here affects every photo, so the batch stops.
  try {
    const captioner = await getCaptioner();
    const caption = await captionImage(captioner, image);
    scope.postMessage({ type: "result", id: request.id, caption });
  } catch (error) {
    console.error("Caption failed:", error);
    scope.postMessage({ type: "error", id: request.id, message: friendlyError(error), fatal: true });
  }
};
