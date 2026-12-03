// Integration test: the real Florence-2 model captions a sample photo.
// Slow (first run downloads ~320 MB; later runs use the cache). Off unless RUN_MODEL_TESTS=1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RawImage } from "@huggingface/transformers";

import { captionImage, loadCaptioner } from "../lib/ai/caption-model.ts";
import { captionToDescription } from "../lib/ai/caption-to-description.ts";
import { describeError } from "../lib/photos.ts";

const here = dirname(fileURLToPath(import.meta.url));
const sampleDir = join(here, "../../sample_photos");

test(
  "Florence-2 captions a sample photo and the result is a valid description",
  { skip: process.env.RUN_MODEL_TESTS !== "1" && "set RUN_MODEL_TESTS=1 to run the model" },
  async () => {
    // Named file: sample_photos/ also holds deliberately corrupt images.
    const sample = existsSync(join(sampleDir, "sample_01.jpg")) ? join(sampleDir, "sample_01.jpg") : join(here, "fixtures/capture.jpg");
    assert.ok(existsSync(sample), `missing ${sample}`);

    const captioner = await loadCaptioner();
    const image = await RawImage.read(sample);
    const caption = await captionImage(captioner, image);
    const description = captionToDescription(caption);

    assert.ok(caption.length > 0, "model returned an empty caption");
    assert.equal(describeError(description), null, `invalid description: ${description}`);
  },
);
