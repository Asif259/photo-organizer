import { measure, type GPS } from "./advanced";

const cache = new WeakMap<File, Awaited<ReturnType<typeof readFeatures>>>();
export async function inspectPhoto(file: File) {
  const previous = cache.get(file);
  if (previous) return previous;
  const result = await readFeatures(file);
  if (result.features) cache.set(file, result);
  return result;
}

async function readFeatures(file: File) {
  const { default: exifr } = await import("exifr");
  const coords = await exifr.gps(file).catch(() => undefined);
  let gps: GPS | undefined;
  if (
    coords &&
    Number.isFinite(coords.latitude) &&
    Number.isFinite(coords.longitude) &&
    Math.abs(coords.latitude) <= 90 &&
    Math.abs(coords.longitude) <= 180
  )
    gps = coords;

  const features = await thumbnail(file).catch(() => undefined);
  return { gps, features };
}

async function thumbnail(file: File) {
  const bitmap = await createImageBitmap(file, {
    resizeWidth: 72,
    resizeHeight: 72,
    resizeQuality: "high",
  });
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 72;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 72, 72);
    ctx.drawImage(bitmap, 0, 0);
    return measure(ctx.getImageData(0, 0, 72, 72).data);
  } finally {
    bitmap.close();
  }
}
