// Unit tests: planning with smart folders, category overrides and renames.
import { test } from "node:test";
import assert from "node:assert/strict";

import { applyRenames, groupByFolder, planPhotos, type PhotoItem } from "../lib/photos.ts";

function photo(id: string, name: string, day: number, extra: Partial<PhotoItem> = {}): PhotoItem {
  return {
    id,
    originalName: name,
    takenAt: new Date(2025, 7, day, 12),
    dateSource: "exif",
    description: "",
    ...extra,
  };
}

const analysis = (peopleFirst: string, sceneFirst = peopleFirst) => ({
  primaryByMode: { "people-first": peopleFirst, "scene-first": sceneFirst },
  tags: [],
  needsReview: peopleFirst === "Needs Review",
  prominentPeople: 0,
  caption: "",
});

test("date mode keeps YYYY/MM folders and ignores AI", () => {
  const plan = planPhotos([photo("a", "a.jpg", 2, { analysis: analysis("Beach") })]);
  assert.equal(plan[0].folder, "2025/08");
});

test("people-first uses the AI folder per photo", () => {
  const plan = planPhotos(
    [photo("a", "a.jpg", 2, { analysis: analysis("Solo", "Beach/Solo") }), photo("b", "b.jpg", 3, { analysis: analysis("Beach", "Beach") })],
    "people-first",
  );
  assert.deepEqual(plan.map((p) => p.folder), ["Solo", "Beach"]);
});

test("scene-first uses the nested scene folder", () => {
  const plan = planPhotos([photo("a", "a.jpg", 2, { analysis: analysis("Solo", "Beach/Solo") })], "scene-first");
  assert.equal(plan[0].folder, "Beach/Solo");
});

test("a photo with no AI result goes to Needs Review", () => {
  const plan = planPhotos([photo("a", "a.jpg", 2)], "people-first");
  assert.equal(plan[0].folder, "Needs Review");
});

test("a user category overrides the AI folder", () => {
  const plan = planPhotos(
    [photo("a", "a.jpg", 2, { analysis: analysis("Solo"), folderOverride: "Food" })],
    "people-first",
  );
  assert.equal(plan[0].folder, "Food");
});

test("numbering restarts per folder so names never collide", () => {
  const plan = planPhotos(
    [
      photo("a", "a.jpg", 2, { analysis: analysis("Beach") }),
      photo("b", "b.jpg", 3, { analysis: analysis("Solo") }),
      photo("c", "c.jpg", 4, { analysis: analysis("Beach") }),
    ],
    "people-first",
  );
  assert.deepEqual(plan.map((p) => p.proposedName), [
    "2025-08-photo-001.jpg",
    "2025-08-photo-001.jpg",
    "2025-08-photo-002.jpg",
  ]);
  assert.equal(new Set(plan.map((p) => `${p.folder}/${p.proposedName}`)).size, 3);
});

test("folder renames apply per segment and keep nesting", () => {
  assert.equal(applyRenames("Beach/Solo", { Solo: "Portraits" }), "Beach/Portraits");
  assert.equal(applyRenames("Beach", { Beach: "  " }), "Beach"); // blank rename keeps the original
});

test("groupByFolder keeps one group per folder in plan order", () => {
  const plan = planPhotos(
    [photo("a", "a.jpg", 2, { analysis: analysis("Beach") }), photo("b", "b.jpg", 3, { analysis: analysis("Beach") })],
    "people-first",
  );
  const groups = groupByFolder(plan);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].label, "Beach");
  assert.equal(groups[0].photos.length, 2);
});
