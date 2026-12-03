// Integration test: real sample photos -> buildOrganizedZip -> reopen the ZIP -> compare paths and bytes.
// Uses the project's sample_photos/ folder (git-ignored). Originals are only read.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import JSZip from "jszip";

import { buildOrganizedZip } from "../lib/zip.ts";
import { planPhotos, type PhotoItem } from "../lib/photos.ts";

const here = dirname(fileURLToPath(import.meta.url));
const sampleDir = join(here, "../../sample_photos");
const IMAGE_TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };

test("ZIP round-trip: every sample photo lands at its planned path with identical bytes", async () => {
  const names = readdirSync(sampleDir).filter((n) => IMAGE_TYPES[extname(n).toLowerCase()]);
  const fixtureOnly = names.length === 0;
  if (fixtureOnly) names.push("capture.jpg");
  const bytesFor = (name: string) => readFileSync(join(fixtureOnly ? join(here, "fixtures") : sampleDir, name));

  const items: PhotoItem[] = names.map((name, i) => {
    const bytes = bytesFor(name);
    const file = new File([bytes], name, { type: IMAGE_TYPES[extname(name).toLowerCase()] });
    // Use the file's modification time; the browser fallback is exactly this.
    return {
      id: String(i),
      originalName: name,
      takenAt: new Date(file.lastModified),
      dateSource: "modified",
      description: "sample",
      file,
    };
  });
  const planned = planPhotos(items);

  const blob = await buildOrganizedZip(planned);
  const zip = await JSZip.loadAsync(Buffer.from(await blob.arrayBuffer()));

  const expectedPaths = planned.map((p) => `${p.folder}/${p.proposedName}`).sort();
  const actualPaths = Object.keys(zip.files).filter((p) => !zip.files[p].dir).sort();
  assert.deepEqual(actualPaths, expectedPaths);

  for (const photo of planned) {
    const inZip = await zip.file(`${photo.folder}/${photo.proposedName}`)!.async("nodebuffer");
    const original = bytesFor(photo.originalName);
    assert.ok(inZip.equals(original), `bytes differ for ${photo.originalName}`);
  }
});
