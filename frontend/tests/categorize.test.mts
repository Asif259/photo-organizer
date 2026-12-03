// Unit tests: folder decisions from model outputs. No models needed.
import { test } from "node:test";
import assert from "node:assert/strict";

import { categorize, peopleFolder, DEFAULT_THRESHOLDS, SCENE_MIN, PEOPLE_FALLBACK, PERSON_SCORE, PERSON_MIN_AREA } from "../lib/ai/categorize.ts";

const noPeople = { solo: 0, duo: 0, group: 0, none: 1 };
const nobody = { Solo: 0, Duo: 0, Group: 0, none: 1 };
const big = (score = 0.95) => ({ score, area: 0.3 });
const small = (score = 0.95) => ({ score, area: PERSON_MIN_AREA / 2 });
const scenes = (top: string, score: number, others: [string, number][] = []) => [
  { folder: top, score },
  ...others.map(([folder, s]) => ({ folder, score: s })),
];

test("people counts map to Solo, Duo, Group; zero means no people folder", () => {
  assert.equal(peopleFolder(0), null);
  assert.equal(peopleFolder(1), "Solo");
  assert.equal(peopleFolder(2), "Duo"); // two people is not assumed to be a couple
  assert.equal(peopleFolder(3), "Group");
});

test("people-first: a prominent person decides the folder", () => {
  const r = categorize({ scenes: scenes("Beach", 0.6), people: nobody, persons: [big()] });
  assert.equal(r.primaryFolder, "Solo");
});

test("beach with distant pedestrians stays Beach (background people are not prominent)", () => {
  const r = categorize({ scenes: scenes("Beach", 0.6), people: nobody, persons: [small(), small()] });
  assert.equal(r.primaryFolder, "Beach");
  assert.equal(r.prominentPeople, 0);
});

test("portrait with a background pedestrian stays Solo", () => {
  const r = categorize({ scenes: scenes("Urban", 0.5), people: noPeople, persons: [big(), small()] });
  assert.equal(r.primaryFolder, "Solo");
  assert.equal(r.prominentPeople, 1);
});

test("low-confidence person boxes do not count as prominent", () => {
  const r = categorize({ scenes: scenes("Food", 0.6), people: nobody, persons: [big(PERSON_SCORE - 0.05)] });
  assert.equal(r.primaryFolder, "Food");
});

test("people fallback: a face close-up with no person box becomes Solo when CLIP prefers one person", () => {
  const r = categorize({
    scenes: scenes("Animals", 0.4),
    people: { Solo: 0.9, Duo: 0.02, Group: 0.03, none: 0.05 },
    persons: [],
  });
  assert.equal(r.primaryFolder, "Solo");
});

test("people fallback does not fire when the no-people prompt wins", () => {
  const r = categorize({
    scenes: scenes("Beach", 0.6),
    people: { Solo: 0.2, Duo: 0.1, Group: 0.1, none: 0.6 },
    persons: [],
  });
  assert.equal(r.primaryFolder, "Beach");
});

test("people fallback needs the people probability to reach the threshold", () => {
  const r = categorize({
    scenes: scenes("Food", 0.6),
    people: { Solo: PEOPLE_FALLBACK - 0.1, Duo: 0, Group: 0, none: 0.5 },
    persons: [],
  });
  assert.equal(r.primaryFolder, "Food");
});

test("weak best scene score goes to Needs Review instead of a guessed folder", () => {
  const r = categorize({ scenes: scenes("Food", SCENE_MIN - 0.01), people: nobody, persons: [] });
  assert.equal(r.primaryFolder, "Needs Review");
  assert.equal(r.needsReview, true);
});

test("no scene scores at all goes to Needs Review", () => {
  assert.equal(categorize({ scenes: [], people: nobody, persons: [] }).primaryFolder, "Needs Review");
});

test("Unsupported (paintings, drawings) is never a destination", () => {
  const r = categorize({ scenes: scenes("Unsupported", 0.9, [["Others", 0.5]]), people: nobody, persons: [] });
  assert.notEqual(r.primaryFolder, "Unsupported");
  assert.equal(r.primaryFolder, "Others");
});

test("scene-first nests the people folder under the scene", () => {
  const r = categorize({ scenes: scenes("Beach", 0.6), people: nobody, persons: [big(), big()] }, "scene-first");
  assert.equal(r.primaryFolder, "Beach/Duo");
});

test("scene-first with a weak scene goes to Needs Review even with people", () => {
  const r = categorize({ scenes: scenes("Beach", 0.1), people: nobody, persons: [big()] }, "scene-first");
  assert.equal(r.primaryFolder, "Needs Review");
});

test("tags keep every strong scene and the people folder (multi-label)", () => {
  const r = categorize({
    scenes: scenes("Beach", 0.5, [["Mountains", 0.2], ["Food", 0.02]]),
    people: nobody,
    persons: [big(), big()],
  });
  assert.deepEqual(r.tags, ["Beach", "Mountains", "Duo"]);
  assert.equal(r.primaryFolder, "Duo"); // one primary destination; tags keep the rest
});

test("thresholds are a parameter, and the shipped defaults are the frozen values", () => {
  assert.deepEqual(DEFAULT_THRESHOLDS, { personScore: 0.8, personMinArea: 0.05, peopleFallback: 0.7, sceneMin: 0.3 });
  const input = { scenes: scenes("Food", 0.25), people: nobody, persons: [] };
  assert.equal(categorize(input).primaryFolder, "Needs Review"); // 0.25 < default 0.3
  assert.equal(categorize(input, "people-first", { ...DEFAULT_THRESHOLDS, sceneMin: 0.2 }).primaryFolder, "Food");
});

test("exact thresholds include a prominent person and deduplicate repeated scene prompts", () => {
  const input = {
    scenes: scenes("Others", SCENE_MIN, [["Others", 0.2]]),
    people: nobody, persons: [{score: PERSON_SCORE, area: PERSON_MIN_AREA}],
  };
  const result = categorize(input, "scene-first");
  assert.equal(result.primaryFolder, "Others/Solo");
  assert.deepEqual(result.tags, ["Others","Solo"]);
});
