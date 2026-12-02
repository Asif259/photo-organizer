import {
  pipeline,
  softmax,
  type RawImage,
  type ZeroShotImageClassificationPipeline,
} from "@huggingface/transformers";

let loading: Promise<ZeroShotImageClassificationPipeline> | undefined;
export function getClip(progress?: (percent: number) => void) {
  loading ??= pipeline(
    "zero-shot-image-classification",
    "Xenova/clip-vit-base-patch32",
    {
      dtype: "q8",
      progress_callback: (info) => {
        if (info.status === "progress") progress?.(Math.round(info.progress));
      },
    },
  ).catch((error) => {
    loading = undefined;
    throw error;
  });
  return loading;
}

// The installed joint CLIP graph returns both projections as well as the original scene logits.
export async function clipVectors(
  clip: ZeroShotImageClassificationPipeline,
  image: RawImage,
  prompts: string[],
) {
  const tokens = clip.tokenizer(prompts, { padding: true, truncation: true });
  const { pixel_values } = await clip.processor(image);
  const output = await clip.model({ ...tokens, pixel_values });
  return {
    image: (output.image_embeds.tolist() as number[][])[0],
    texts: output.text_embeds.tolist() as number[][],
    scores: Array.from(softmax(output.logits_per_image.data as Float32Array)),
  };
}
