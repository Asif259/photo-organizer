// Messages between the page and the caption Web Worker.

export type WorkerRequest = { type: "caption"; id: number; blob: Blob };

export type WorkerResponse =
  | { type: "progress"; percent: number } // model download progress, 0–100
  | { type: "result"; id: number; caption: string }
  // fatal: the model cannot run at all (stop the batch). Not fatal: this one photo failed (skip it).
  | { type: "error"; id: number; message: string; fatal: boolean };

/** Turn an internal error into a message a user can act on. Details go to the console. */
export function friendlyError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/out of memory|memory|allocation/i.test(text)) {
    return "This device does not have enough memory for the AI model. Enter descriptions manually.";
  }
  return "The AI model could not run. Enter descriptions manually.";
}
