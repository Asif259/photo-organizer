// Unit tests: pure functions, no browser, no network. Run with `npm test` in frontend/.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { describeError, extensionOf, groupByMonth, planPhotos, slugify, type PhotoItem } from "../lib/photos.ts";
import { mapLimit } from "../lib/concurrency.ts";

const here = dirname(fileURLToPath(import.meta.url));
const shared = JSON.parse(readFileSync(join(here, "../../shared/naming-cases.json"), "utf8"));

function photo(id: string, name: string, takenAt: Date, description = ""): PhotoItem {
  return { id, originalName: name, takenAt, dateSource: "exif", description };
}

test("descriptions: valid and invalid cases match the shared fixture", () => {
  for (const c of shared.descriptions) {
    const error = describeError(c.input);
    assert.equal(error === null, c.valid, `input ${JSON.stringify(c.input)} -> ${error}`);
  }
});

test("slugify collapses spaces and falls back to photo", () => {
  assert.equal(slugify("  Summer   Trip "), "summer-trip");
  assert.equal(slugify("   "), "photo");
});

test("extensionOf lowercases and ignores hidden names", () => {
  assert.equal(extensionOf("IMG_1.JPG"), ".jpg");
  assert.equal(extensionOf(".jpg"), "");
  assert.equal(extensionOf("noextension"), "");
});

test("planPhotos numbers per month in date order", () => {
  const plan = planPhotos([
    photo("c", "c.jpg", new Date(2025, 7, 20, 9), "trip"),
    photo("a", "a.jpg", new Date(2025, 7, 2, 9), "trip"),
    photo("b", "b.jpg", new Date(2024, 11, 31, 9), "trip"),
  ]);

  assert.deepEqual(
    plan.map((p) => `${p.folder}/${p.proposedName}`),
    ["2024/12/2024-12-trip-001.jpg", "2025/08/2025-08-trip-001.jpg", "2025/08/2025-08-trip-002.jpg"],
  );
});

test("same-timestamp ties use code-point order, matching Python", () => {
  const when = new Date(2025, 7, 2, 9);
  const names: string[] = shared.ordering.names;
  const plan = planPhotos(names.map((name, i) => photo(String(i), name, when)));

  assert.deepEqual(plan.map((p) => p.originalName), shared.ordering.expected);
});

test("groupByMonth keeps plan order and labels months in English", () => {
  const plan = planPhotos([
    photo("a", "a.jpg", new Date(2025, 7, 2, 9)),
    photo("b", "b.jpg", new Date(2024, 11, 31, 9)),
  ]);

  const groups = groupByMonth(plan);

  assert.deepEqual(groups.map((g) => g.label), ["December 2024", "August 2025"]);
});

test("mapLimit never runs more than the limit at once and keeps order", async () => {
  let running = 0;
  let peak = 0;
  const inputs = Array.from({ length: 20 }, (_, i) => i);

  const results = await mapLimit(inputs, 4, async (n) => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, 5));
    running -= 1;
    return n * 2;
  });

  assert.equal(peak, 4);
  assert.deepEqual(results, inputs.map((n) => n * 2));
});
