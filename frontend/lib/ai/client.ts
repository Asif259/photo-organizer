// Photos are shrunk here, in the browser, before they are sent to a provider.
import { ContentError } from "./providers.ts";

const MAX_SIDE = 1024;

/** The photo as a base64 JPEG no larger than 1024 px. Re-encoding also drops EXIF, including GPS. */
export async function shrinkImage(file: Blob): Promise<string> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new ContentError("This image cannot be read.");
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  context.fillStyle = "white"; // transparent PNG areas would turn black in JPEG
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

/** A small red square, for the provider "Test" button. */
export function testImage(): string {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "red";
  context.fillRect(0, 0, 64, 64);
  return canvas.toDataURL("image/jpeg").split(",")[1];
}
