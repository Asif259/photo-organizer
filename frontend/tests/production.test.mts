import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { fileKey, planPhotos, type PhotoItem } from "../lib/photos.ts";
import { destination, organizationReport, validFolder } from "../lib/export.ts";
import { buildOrganizedZip } from "../lib/zip.ts";
import { readPhotoInfo } from "../lib/metadata.ts";

const bytes = await readFile(
  new URL("./fixtures/capture.jpg", import.meta.url),
);
const file = new File([bytes], "capture.jpg", { lastModified: 1000 });
const photo: PhotoItem = {
  id: "a",
  file,
  originalName: file.name,
  description: "Trip",
  takenAt: new Date(2025, 7, 14),
  dateSource: "exif",
};

test("unreadable metadata falls back to the supplied file timestamp", async () => {
  const info = await readPhotoInfo(
    new File(["unreadable"], "broken.jpg", { lastModified: 1000 }),
  );
  assert.equal(info.dateSource, "modified");
  assert.equal(+info.takenAt, 1000);
});
test("duplicate fingerprints distinguish different modification times", () => {
  assert.equal(
    fileKey(file),
    fileKey(new File([bytes], file.name, { lastModified: 1000 })),
  );
  assert.notEqual(
    fileKey(file),
    fileKey(new File([bytes], file.name, { lastModified: 2000 })),
  );
});
test("portable folders and report use the same final destinations as the ZIP", async () => {
  assert.equal(validFolder("Trip 2"), true);
  for (const value of ["", ".", "A/B", "CON"])
    assert.equal(validFolder(value), false);
  const group = { ...photo, folderOverride: "Trip" };
  const plan = planPhotos(
    [group, { ...group, id: "b", folderOverride: "trip" }],
    "people-first",
  );
  assert.match(plan[1].proposedName, /002.jpg$/);
  const report = JSON.parse(await organizationReport(plan).text());
  assert.deepEqual(
    report.map((p: { destination: string }) => p.destination),
    plan.map(destination),
  );
  assert.equal(report[0].file, undefined);
  await assert.rejects(buildOrganizedZip([plan[0], plan[0]]), /Duplicate/);
  await assert.rejects(
    buildOrganizedZip([{ ...plan[0], folder: "." }]),
    /Invalid/,
  );
});

test("model initialization and memory failures explain how to finish manually", async () => {
  const { friendlyError } = await import("../lib/ai/analyze-protocol.ts");
  assert.match(
    friendlyError(new Error("allocation failed")),
    /memory.*manually/,
  );
  assert.match(friendlyError(new Error("unavailable")), /manually/);
});
