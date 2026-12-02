import test from "node:test";
import assert from "node:assert/strict";
import {
  measure,
  similar,
  events,
  distanceKm,
  clusters,
  cosine,
} from "../lib/advanced.ts";

function thumbnail(pixel: (x: number, y: number) => number) {
  const rgba = new Uint8ClampedArray(72 * 72 * 4);
  for (let i = 0; i < 72 * 72; i++) {
    const value = pixel(i % 72, Math.floor(i / 72));
    rgba.set([value, value, value, 255], i * 4);
  }
  return measure(rgba);
}

test("repeated patterns survive small brightness changes, distinct patterns stay separate", () => {
  const wave = (x: number) => 100 + 60 * Math.sin(x / 4);
  const original = thumbnail(wave);
  const brighter = thumbnail((x) => wave(x) + 10);
  const different = thumbnail((_, y) => wave(y));
  assert.deepEqual(
    clusters([original, brighter, different], similar).map((g) => g.length),
    [2, 1],
  );
});

test("exposure fractions and edge variance distinguish extremes from a detailed midtone", () => {
  const black = thumbnail(() => 0),
    white = thumbnail(() => 255);
  const textured = thumbnail((x, y) => ((x + y) % 2 ? 70 : 180));
  assert.equal(black.shadows, 1);
  assert.equal(white.highlights, 1);
  assert.equal(black.detail, 0);
  assert.ok(black.flags.includes("Possible underexposure"));
  assert.ok(white.flags.includes("Possible overexposure"));
  assert.deepEqual(textured.flags, []);
  assert.ok(textured.rank > black.rank);
});

test("event boundaries use elapsed time, visual continuity and available GPS", () => {
  const features = thumbnail((x) => x * 3);
  const shot = (hour: number, longitude?: number) => ({
    takenAt: new Date(hour * 3600000),
    features,
    gps: longitude === undefined ? undefined : { latitude: 0, longitude },
  });
  const a = shot(0),
    b = shot(3, 0),
    c = shot(3.1, 2),
    d = shot(9);
  assert.deepEqual(events([d, c, b, a]), [[a, b], [c], [d]]);
  assert.deepEqual(
    events([{ takenAt: a.takenAt }, { takenAt: b.takenAt }]).map(
      (g) => g.length,
    ),
    [1, 1],
  );
});

test("GPS distance handles the date line, and search compares direction independent of scale", () => {
  assert.ok(
    distanceKm(
      { latitude: 0, longitude: 179.999 },
      { latitude: 0, longitude: -179.999 },
    ) < 1,
  );
  assert.equal(cosine([1, 0], [10, 0]), 1);
  assert.equal(cosine([1, 0], [0, 1]), 0);
  assert.equal(cosine([1, 0], [-1, 0]), -1);
});
