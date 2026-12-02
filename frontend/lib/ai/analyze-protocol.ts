// Messages between the page and the analysis Web Worker.
import type { Analysis } from "../photos.ts";
import type { ModelName } from "./analyze-model";

export type Vectors = { image: number[]; texts: number[][] };
export type WorkerRequest =
  | { type: "analyze"; id: number; blob: Blob }
  | { type: "vectors"; id: number; blob: Blob; prompts: string[] };

export type WorkerResponse =
  | { type: "progress"; id: number; model: ModelName; percent: number } // model download progress, 0–100
  | { type: "vectors"; id: number; vectors: Vectors }
  | { type: "result"; id: number; analysis: Analysis }
  // fatal: the models cannot run (stop the batch). Not fatal: this one photo could not be read (skip it).
  | { type: "error"; id: number; message: string; fatal: boolean };

/** Turn an internal error into a message a user can act on. Details go to the console. */
export function friendlyError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error);
  if (/out of memory|memory|allocation/i.test(text)) {
    return "This device does not have enough memory for the AI models. Enter categories manually.";
  }
  return "The AI models could not run. Enter categories manually.";
}
