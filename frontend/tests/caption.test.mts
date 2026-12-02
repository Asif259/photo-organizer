// Unit tests: caption -> description conversion. No model, no browser.
import { test } from "node:test";
import assert from "node:assert/strict";

import { captionToDescription } from "../lib/ai/caption-to-description.ts";
import { describeError } from "../lib/photos.ts";

const cases: [caption: string, expected: string][] = [
  ["A blue square with no lights in it.", "blue square no lights"],
  ["The photo of a cat!!", "photo cat"],
  ["A dog runs across a green field.", "dog runs across green"], // capped at 4 words
  ["", ""],
  ["...", ""],
  ["A large body of water, large waves.", "large body water waves"], // repeated words dropped
  ["unanswerable", ""], // degenerate model output is discarded
  ["A tiger walking through the snow in the woods.", "tiger walking through snow"], // real photo, first 4 non-filler words
  ["Supercalifragilisticexpialidocious-extraordinarily", "supercalifragilisticexpialidocious"], // 40-char limit
];

for (const [caption, expected] of cases) {
  test(`caption ${JSON.stringify(caption)} -> ${JSON.stringify(expected)}`, () => {
    assert.equal(captionToDescription(caption), expected);
  });
}

test("every converted description passes the manual description rules", () => {
  for (const [caption] of cases) {
    const description = captionToDescription(caption);
    if (description !== "") assert.equal(describeError(description), null, description);
  }
});
