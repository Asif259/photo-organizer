import { destination } from "./export.ts";
import type { PlannedPhoto } from "./photos";

/** Build the organized ZIP in memory: YYYY/MM/<proposed name>. Originals are only read. */
export async function buildOrganizedZip(photos: PlannedPhoto[]): Promise<Blob> {
  // Loaded on demand: JSZip is only needed on click, so the page does not pay for it on load.
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  const paths = new Set<string>();
  for (const photo of photos) {
    if (!photo.file) {
      throw new Error(`No file available for ${photo.originalName}`);
    }
    const path = destination(photo);
    if (paths.has(path.toLowerCase())) throw new Error("Duplicate output path");
    paths.add(path.toLowerCase());
    zip.file(path, photo.file);
  }
  return zip.generateAsync({ type: "blob" });
}
