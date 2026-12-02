export type DateSource = "exif" | "modified";

export type PhotoItem = {
  id: string;
  originalName: string;
  takenAt: Date;
  dateSource: DateSource;
  description: string;
  // Who wrote the current description. AI suggestions never overwrite a manual edit.
  descriptionSource?: "manual" | "ai";
  aiCaption?: string; // the raw model sentence, shown for reference
  camera?: string;
  file?: File; // undefined for demo items
  previewUrl?: string;
};

export type PlannedPhoto = PhotoItem & {
  folder: string; // "2025/08"
  proposedName: string; // "2025-08-vacation-001.jpg"
};

export type MonthGroup = {
  key: string; // "2025-08"
  label: string; // "August 2025"
  photos: PlannedPhoto[];
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Noon keeps the calendar date the same in every time zone (server and browser).
export const DEMO_PHOTOS: PhotoItem[] = [
  { id: "demo-1", originalName: "IMG_1024.jpg", takenAt: new Date(2025, 7, 14, 12), dateSource: "exif", description: "beach", camera: "Demo camera" },
  { id: "demo-2", originalName: "IMG_1025.jpg", takenAt: new Date(2025, 7, 20, 12), dateSource: "exif", description: "beach", camera: "Demo camera" },
  { id: "demo-3", originalName: "scan_0007.png", takenAt: new Date(2024, 11, 31, 12), dateSource: "modified", description: "" },
];

// Same rules as backend/planner.py (see shared/naming-cases.json).
export const DESCRIPTION_MAX_LENGTH = 40;
const DESCRIPTION_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 -]*$/;

/** Returns an error message for an invalid description, or null when it is valid. Empty is valid. */
export function describeError(description: string): string | null {
  const text = description.trim();
  if (text.length > DESCRIPTION_MAX_LENGTH) {
    return `Keep it to ${DESCRIPTION_MAX_LENGTH} characters or fewer.`;
  }
  if (text && !DESCRIPTION_PATTERN.test(text)) {
    return "Use only letters, digits, spaces and hyphens.";
  }
  return null;
}

export function slugify(text: string): string {
  return text.trim().toLowerCase().split(/\s+/).filter(Boolean).join("-") || "photo";
}

export function extensionOf(name: string): string {
  // A dot at position 0 is a hidden name (".jpg"), not an extension, matching Python's Path.suffix.
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

/** Two drops of the same file count as one photo. */
export function fileKey(file: File): string {
  return `${file.name}|${file.size}|${file.lastModified}`;
}

export function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Same rules as the backend planner: sort by date then name, number per month.
// Code-point comparison, like Python's str ordering. localeCompare is locale-dependent
// and would order "a.jpg" before "B.jpg", giving different NNN numbers than the backend.
function compareCodePoints(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function planPhotos(items: PhotoItem[]): PlannedPhoto[] {
  const sorted = [...items].sort(
    (a, b) =>
      a.takenAt.getTime() - b.takenAt.getTime() || compareCodePoints(a.originalName, b.originalName),
  );

  const counts = new Map<string, number>();
  return sorted.map((item) => {
    const year = item.takenAt.getFullYear();
    const month = String(item.takenAt.getMonth() + 1).padStart(2, "0");
    const monthKey = `${year}-${month}`;
    const seq = (counts.get(monthKey) ?? 0) + 1;
    counts.set(monthKey, seq);

    return {
      ...item,
      folder: `${year}/${month}`,
      proposedName: `${monthKey}-${slugify(item.description)}-${String(seq).padStart(3, "0")}${extensionOf(item.originalName)}`,
    };
  });
}

export function groupByMonth(photos: PlannedPhoto[]): MonthGroup[] {
  // Input is already in plan order (see planPhotos), so groups come out in date order.
  const groups = new Map<string, MonthGroup>();
  for (const photo of photos) {
    const key = photo.folder.replace("/", "-");
    if (!groups.has(key)) {
      const date = photo.takenAt;
      groups.set(key, {
        key,
        label: `${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}`,
        photos: [],
      });
    }
    groups.get(key)!.photos.push(photo);
  }
  return [...groups.values()];
}
