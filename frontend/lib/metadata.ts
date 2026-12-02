import type { DateSource } from "./photos";

export type PhotoInfo = {
  takenAt: Date;
  dateSource: DateSource;
  camera?: string;
};

/**
 * Read capture date from EXIF. Fall back to the browser's modification time.
 * Browsers cannot read creation time, so that fallback is labeled "modified".
 */
export async function readPhotoInfo(file: File): Promise<PhotoInfo> {
  try {
    // Loaded on demand: exifr probes Node modules when imported on the server.
    const { default: exifr } = await import("exifr");
    const tags = await exifr.parse(file, {
      pick: ["DateTimeOriginal", "Make", "Model"],
    });
    const takenAt = tags?.DateTimeOriginal;
    if (takenAt instanceof Date && !Number.isNaN(takenAt.getTime())) {
      const camera = [tags.Make, tags.Model].filter(Boolean).join(" ");
      return { takenAt, dateSource: "exif", camera: camera || undefined };
    }
  } catch {
    // Corrupt or non-EXIF file: use the file date below instead of failing.
  }
  return { takenAt: new Date(file.lastModified), dateSource: "modified" };
}
