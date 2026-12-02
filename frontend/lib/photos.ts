export type DateSource = "exif" | "modified";

export type PhotoItem = {
  id: string;
  originalName: string;
  takenAt: Date;
  dateSource: DateSource;
  description: string;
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

export function slugify(text: string): string {
  return text.trim().toLowerCase().split(/\s+/).filter(Boolean).join("-") || "photo";
}

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot).toLowerCase() : "";
}

export function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Same rules as the backend planner: sort by date then name, number per month.
export function planPhotos(items: PhotoItem[]): PlannedPhoto[] {
  const sorted = [...items].sort(
    (a, b) =>
      a.takenAt.getTime() - b.takenAt.getTime() ||
      a.originalName.localeCompare(b.originalName),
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
