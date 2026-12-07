export type DateSource = "exif" | "modified";

export type PhotoItem = {
  id: string;
  originalName: string;
  takenAt: Date;
  dateSource: DateSource;
  description: string;
  // Who wrote the current description. AI suggestions never overwrite a manual edit.
  descriptionSource?: "manual" | "ai";
  camera?: string;
  file?: File; // undefined for demo items
  previewUrl?: string;
  analysis?: Analysis; // AI categorization
  folderOverride?: string; // the user's category choice; wins over the AI folder
};

export type Analysis = {
  folder: string; // one of the user's folders, or "Needs Review"
  provider: string; // label of the provider that answered
  request: string; // prompt and folder list used, so a changed list sorts the photo again
};

export type Organization = "date" | "ai";

export const REVIEW_FOLDER = "Needs Review";

// Filename pattern. Same rules as backend/ai.py (see shared/naming-cases.json). The extension is added by the app.
export const DEFAULT_PATTERN = "{year}-{month}-{description}-{seq}";

export function validPattern(pattern: string): boolean {
  if (pattern.length > 80 || !/^(?:\{(?:year|month|day|description|folder|seq)\}|[A-Za-z0-9-])+$/.test(pattern)) return false;
  const tokens: string[] = pattern.match(/\{\w+\}/g) ?? [];
  return tokens.includes("{seq}") && new Set(tokens).size === tokens.length;
}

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
  { id: "demo-1", previewUrl: "/studio/021.webp", originalName: "IMG_1024.jpg", takenAt: new Date(2025, 7, 14, 12), dateSource: "exif", description: "beach", camera: "Demo camera" },
  { id: "demo-2", previewUrl: "/studio/023.webp", originalName: "IMG_1025.jpg", takenAt: new Date(2025, 7, 20, 12), dateSource: "exif", description: "beach", camera: "Demo camera" },
  { id: "demo-3", previewUrl: "/studio/034.webp", originalName: "scan_0007.png", takenAt: new Date(2024, 11, 31, 12), dateSource: "modified", description: "" },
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
  const right = b[Symbol.iterator]();
  for (const char of a) {
    const next = right.next();
    if (next.done) return 1;
    const difference = char.codePointAt(0)! - next.value.codePointAt(0)!;
    if (difference) return difference;
  }
  return right.next().done ? 0 : -1;
}

/** Folder for one photo. AI mode uses the AI folder unless the user chose one; no AI result means Needs Review. */
export function folderFor(item: PhotoItem, organization: Organization): string {
  const year = item.takenAt.getFullYear();
  const month = String(item.takenAt.getMonth() + 1).padStart(2, "0");
  if (organization === "date") return `${year}/${month}`;
  return item.folderOverride ?? item.analysis?.folder ?? REVIEW_FOLDER;
}

/** Rename folder segments for display, e.g. { Solo: "Portraits" } turns "Solo" into "Portraits". */
export function applyRenames(folder: string, renames: Record<string, string>): string {
  return folder
    .split("/")
    .map((segment) => Object.hasOwn(renames, segment) ? renames[segment].trim() || segment : segment)
    .join("/");
}

export function planPhotos(
  items: PhotoItem[],
  organization: Organization = "date",
  renames: Record<string, string> = {},
  pattern: string = DEFAULT_PATTERN,
): PlannedPhoto[] {
  const sorted = [...items].sort(
    (a, b) =>
      a.takenAt.getTime() - b.takenAt.getTime() || compareCodePoints(a.originalName, b.originalName),
  );

  // Numbering restarts per folder, so every folder has its own 001, 002, ... (and no two files collide).
  const counts = new Map<string, number>();
  return sorted.map((item) => {
    const year = item.takenAt.getFullYear();
    const month = String(item.takenAt.getMonth() + 1).padStart(2, "0");
    const original = folderFor(item, organization);
    const folder = organization === "date" ? original : applyRenames(original, renames);
    const seq = (counts.get(folder.toLowerCase()) ?? 0) + 1;
    counts.set(folder.toLowerCase(), seq);

    const values: Record<string, string> = {
      year: String(year),
      month,
      day: String(item.takenAt.getDate()).padStart(2, "0"),
      description: slugify(item.description),
      folder: slugify(folder.replaceAll("/", " ")),
      seq: String(seq).padStart(3, "0"),
    };
    const name = pattern.replace(/\{(\w+)\}/g, (token, key) => values[key] ?? token);

    return { ...item, folder, proposedName: name + extensionOf(item.originalName) };
  });
}

/** Groups for the preview, one per planned folder, in plan order. */
export function groupByFolder(photos: PlannedPhoto[]): MonthGroup[] {
  const groups = new Map<string, MonthGroup>();
  for (const photo of photos) {
    if (!groups.has(photo.folder)) {
      groups.set(photo.folder, { key: encodeURIComponent(photo.folder), label: photo.folder, photos: [] });
    }
    groups.get(photo.folder)!.photos.push(photo);
  }
  return [...groups.values()];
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
