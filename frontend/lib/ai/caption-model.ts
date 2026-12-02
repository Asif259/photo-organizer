// Loads Florence-2 and captions one image. Runs inside the Web Worker in the app,
// and directly in Node for tests. No photo leaves the device.
import { AutoProcessor, Florence2ForConditionalGeneration, type RawImage } from "@huggingface/transformers";

export const MODEL_ID = "onnx-community/Florence-2-base-ft";
const TASK = "<CAPTION>"; // Florence-2 task token: "describe this image in one sentence"
const MAX_NEW_TOKENS = 60; // caps decoder steps, so one photo cannot run for minutes

// The library's types omit the Florence-2 helpers, so declare the ones used here.
type Processor = {
  construct_prompts: (task: string) => string;
  batch_decode: (ids: unknown, options: { skip_special_tokens: boolean }) => string[];
  post_process_generation: (text: string, task: string, size: [number, number]) => Record<string, string>;
} & ((image: RawImage, prompts: string) => Promise<Record<string, unknown>>);

type Generator = { generate: (args: Record<string, unknown>) => Promise<unknown> };

export type Captioner = { model: Generator; processor: Processor };

/** Download (first time) or load from cache, then build the model. Call once; reuse the result. */
export async function loadCaptioner(onProgress?: (percent: number) => void): Promise<Captioner> {
  // Browser caching (Cache API) is on by default in Transformers.js when available, so no setting is needed.
  const model = await Florence2ForConditionalGeneration.from_pretrained(MODEL_ID, {
    dtype: "q4", // 4-bit weights: about 320 MB instead of about 1 GB for fp32
    progress_callback: (info: { status: string; progress?: number }) => {
      if (info.status === "progress" && info.progress !== undefined) {
        onProgress?.(Math.round(info.progress));
      }
    },
  });
  const processor = (await AutoProcessor.from_pretrained(MODEL_ID)) as unknown as Processor;
  return { model: model as unknown as Generator, processor };
}

/** Image in, one caption out. Resizing and normalizing happen inside the processor. */
export async function captionImage(captioner: Captioner, image: RawImage): Promise<string> {
  const { model, processor } = captioner;
  const prompts = processor.construct_prompts(TASK);
  const inputs = await processor(image, prompts);
  const ids = await model.generate({ ...inputs, max_new_tokens: MAX_NEW_TOKENS });
  const raw = processor.batch_decode(ids, { skip_special_tokens: false })[0];
  const parsed = processor.post_process_generation(raw, TASK, [image.width, image.height]);
  return String(parsed[TASK] ?? "");
}
