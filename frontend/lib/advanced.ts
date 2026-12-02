// All pixel thresholds refer to a 72 × 72 thumbnail.
export type GPS = { latitude: number; longitude: number };
export type Features = ReturnType<typeof measure>;
export function measure(rgba: Uint8ClampedArray) {
  const side = 72;
  const gray = new Float32Array(side * side);
  let dark = 0,
    light = 0,
    sum = 0,
    squares = 0;
  const rgb = [0, 0, 0];
  for (let i = 0; i < gray.length; i++) {
    const p = i * 4;
    gray[i] = 0.299 * rgba[p] + 0.587 * rgba[p + 1] + 0.114 * rgba[p + 2];
    for (let c = 0; c < 3; c++) rgb[c] += rgba[p + c] / gray.length;
    if (gray[i] < 24) dark++;
    if (gray[i] > 231) light++;
  }
  for (let y = 1; y < side - 1; y++)
    for (let x = 1; x < side - 1; x++) {
      const i = y * side + x;
      const edge =
        4 * gray[i] -
        gray[i - 1] -
        gray[i + 1] -
        gray[i - side] -
        gray[i + side];
      sum += edge;
      squares += edge * edge;
    }
  const count = (side - 2) ** 2;
  const detail = Math.max(0, squares / count - (sum / count) ** 2);
  const cells = new Float32Array(72);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) {
      cells[Math.floor(y / 9) * 9 + Math.floor(x / 8)] += gray[y * side + x];
    }
  let hash = BigInt(0);
  for (let y = 0; y < 8; y++)
    for (let x = 0; x < 8; x++) {
      const i = y * 9 + x;
      hash = (hash << BigInt(1)) | BigInt(cells[i] > cells[i + 1]);
    }
  const shadows = dark / gray.length,
    highlights = light / gray.length;
  const flags = [];
  if (detail < 45) flags.push("Possible blur or low detail");
  if (shadows > 0.55) flags.push("Possible underexposure");
  if (highlights > 0.55) flags.push("Possible overexposure");
  return {
    hash,
    rgb,
    detail,
    shadows,
    highlights,
    flags,
    rank: Math.log1p(detail) - 5 * (shadows + highlights),
  };
}

export function similar(a?: Features, b?: Features) {
  if (!a || !b || a.rgb.some((c, i) => Math.abs(c - b.rgb[i]) > 35))
    return false;
  let bits = a.hash ^ b.hash;
  let different = 0;
  while (bits && different <= 8) {
    bits &= bits - BigInt(1);
    different++;
  }
  return different <= 8;
}

export function distanceKm(a: GPS, b: GPS) {
  const rad = Math.PI / 180;
  const h =
    Math.sin(((a.latitude - b.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((a.longitude - b.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export function clusters<T>(items: T[], matches: (a: T, b: T) => boolean) {
  const groups: T[][] = [];
  for (const item of items) {
    const group = groups.find((g) => matches(g[0], item));
    if (group) group.push(item);
    else groups.push([item]);
  }
  return groups;
}

type EventPhoto = { takenAt: Date; gps?: GPS; features?: Features };
export function events<T extends EventPhoto>(items: T[]) {
  const groups: T[][] = [];
  for (const item of [...items].sort((a, b) => +a.takenAt - +b.takenAt)) {
    const group = groups.at(-1);
    const prev = group?.at(-1);
    const gapHours = prev
      ? (+item.takenAt - +prev.takenAt) / 3600000
      : Infinity;
    const far = prev?.gps && item.gps && distanceKm(prev.gps, item.gps) > 25;
    if (
      group &&
      prev &&
      !far &&
      gapHours <= (similar(prev.features, item.features) ? 4 : 2)
    )
      group.push(item);
    else groups.push([item]);
  }
  return groups;
}

export function cosine(a: number[], b: number[]) {
  let dot = 0,
    aa = 0,
    bb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    aa += a[i] ** 2;
    bb += b[i] ** 2;
  }
  return aa && bb ? dot / Math.sqrt(aa * bb) : 0;
}
