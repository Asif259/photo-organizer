import test from "node:test";
import assert from "node:assert/strict";
import { RawImage } from "@huggingface/transformers";
import { clipVectors, getClip } from "../lib/ai/clip.ts";
import { cosine } from "../lib/advanced.ts";

test(
  "cached CLIP vectors preserve the shipped classifier scores and ranking",
  {
    skip:
      process.env.RUN_MODEL_TESTS !== "1" &&
      "set RUN_MODEL_TESTS=1 to load CLIP",
  },
  async () => {
    const clip = await getClip();
    const image = new RawImage(
      new Uint8ClampedArray(32 * 32 * 3).fill(64),
      32,
      32,
      3,
    );
    const prompts = ["a night sky", "a snowy mountain", "food on a table"];
    const vectors = await clipVectors(clip, image, prompts);
    const original = await clip(image, prompts, { hypothesis_template: "{}" });
    const cosineRanking = prompts
      .map((label, i) => ({
        label,
        score: cosine(vectors.image, vectors.texts[i]),
      }))
      .sort((a, b) => b.score - a.score);
    assert.deepEqual(
      cosineRanking.map((r) => r.label),
      original.map((r) => r.label),
    );
    for (const result of original) {
      assert.ok(
        Math.abs(result.score - vectors.scores[prompts.indexOf(result.label)]) <
          1e-5,
      );
    }
  },
);
