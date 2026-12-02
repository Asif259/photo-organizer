"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { PhotoCard } from "@/components/photo-card";
import { PhotoDropzone } from "@/components/photo-dropzone";
import { PlanPreview } from "@/components/plan-preview";
import { Button } from "@/components/ui/button";
import { checkBackend, type BackendStatus } from "@/lib/api";
import { mapLimit } from "@/lib/concurrency";
import { readPhotoInfo } from "@/lib/metadata";
import {
  DEMO_PHOTOS,
  describeError,
  fileKey,
  groupByMonth,
  planPhotos,
  type PhotoItem,
} from "@/lib/photos";
import { buildOrganizedZip } from "@/lib/zip";

type Zip = { items: PhotoItem[]; blob: Blob };

const METADATA_CONCURRENCY = 6;
const LARGE_COUNT = 500;
const LARGE_BYTES = 1024 * 1024 * 1024; // 1 GiB

// randomUUID exists only in secure contexts (https or localhost). A phone on a LAN over http lacks it.
function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

const BACKEND_LABELS: Record<BackendStatus | "checking", string> = {
  checking: "Checking backend…",
  online: "Backend online",
  unreachable: "Backend unreachable (not needed)",
  "not-configured": "Backend not configured (not needed)",
};

export function PhotoDashboard() {
  const [items, setItems] = useState<PhotoItem[]>(DEMO_PHOTOS);
  const [isReading, setIsReading] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [zip, setZip] = useState<Zip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backend, setBackend] = useState<BackendStatus | "checking">("checking");

  // Blob URLs must be revoked to free memory. Track them so unmount can clean up.
  const previewUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // Backend is optional: the status label is the only thing that uses it.
  useEffect(() => {
    checkBackend().then(setBackend);
  }, []);

  const planned = useMemo(() => planPhotos(items), [items]);
  const groups = useMemo(() => groupByMonth(planned), [planned]);

  const realItems = items.filter((item) => item.file);
  const totalBytes = realItems.reduce((sum, item) => sum + (item.file?.size ?? 0), 0);
  const isLarge = realItems.length > LARGE_COUNT || totalBytes > LARGE_BYTES;
  const hasInvalidDescription = items.some((item) => describeError(item.description) !== null);

  // The ZIP is valid only for the exact item list it was built from.
  const zipIsCurrent = zip !== null && zip.items === items;
  const canOrganize =
    items.length > 0 && items.every((item) => item.file) && !hasInvalidDescription;

  // Every change to the photo list makes the ZIP stale. Drop its Blob so the memory is freed.
  function replaceItems(update: (prev: PhotoItem[]) => PhotoItem[]) {
    setItems(update);
    setZip(null);
  }

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    setNotice(null);

    // Skip files already in the list (same name, size and date).
    const seen = new Set(realItems.map((item) => fileKey(item.file!)));
    const fresh: File[] = [];
    for (const file of files) {
      const key = fileKey(file);
      if (seen.has(key)) continue;
      seen.add(key);
      fresh.push(file);
    }
    const skipped = files.length - fresh.length;
    if (skipped > 0) setNotice(`Skipped ${skipped} duplicate${skipped === 1 ? "" : "s"}.`);
    if (fresh.length === 0) return;

    setIsReading(true);
    try {
      // Bounded concurrency: a few reads at a time, not one per file.
      const added = await mapLimit(fresh, METADATA_CONCURRENCY, async (file): Promise<PhotoItem> => {
        const info = await readPhotoInfo(file);
        const previewUrl = URL.createObjectURL(file);
        previewUrls.current.push(previewUrl);
        return {
          id: newId(),
          originalName: file.name,
          description: "",
          file,
          previewUrl,
          ...info,
        };
      });
      // First real file replaces the demo cards. Later files are appended.
      replaceItems((prev) => [...prev.filter((item) => item.file), ...added]);
    } catch {
      setError("Could not read some files. Try again.");
    } finally {
      setIsReading(false);
    }
  }

  function setDescription(id: string, description: string) {
    replaceItems((prev) => prev.map((item) => (item.id === id ? { ...item, description } : item)));
  }

  function clearAll() {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
    replaceItems(() => []);
    setError(null);
    setNotice(null);
  }

  async function organize() {
    const snapshot = items;
    setIsBuilding(true);
    setError(null);
    try {
      const blob = await buildOrganizedZip(planPhotos(snapshot));
      setZip({ items: snapshot, blob });
    } catch {
      setError("Could not build the ZIP. Remove unreadable files and try again.");
    } finally {
      setIsBuilding(false);
    }
  }

  function download() {
    if (!zip || !zipIsCurrent) return;
    const url = URL.createObjectURL(zip.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "photo-organized.zip";
    document.body.appendChild(link); // Firefox ignores clicks on detached links
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const countLabel =
    items.length === 0
      ? "No photos yet."
      : `${items.length} photo${items.length === 1 ? "" : "s"}${realItems.length === 0 ? " (demo data)" : ""}`;

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Photo Organizer</h1>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {BACKEND_LABELS[backend]}
        </span>
      </header>

      <PhotoDropzone onFiles={addFiles} />

      <section aria-label="Actions" className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {isReading ? "Reading metadata…" : countLabel}
          {hasInvalidDescription && " Fix the highlighted descriptions to organize."}
        </p>
        <Button variant="outline" onClick={clearAll} disabled={items.length === 0}>
          Clear
        </Button>
        <Button onClick={organize} disabled={!canOrganize || isBuilding}>
          {isBuilding ? "Organizing…" : "Organize"}
        </Button>
        <Button onClick={download} disabled={!zipIsCurrent}>
          Download ZIP
        </Button>
      </section>

      {isLarge && (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm">
          This is a large collection. The browser builds the ZIP in memory, which may be slow or fail.
          For big libraries, use the local tool: <code>backend/organize_cli.py</code>.
        </p>
      )}
      {notice && <p className="text-sm text-muted-foreground">{notice}</p>}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {planned.length > 0 && <PlanPreview photos={planned} />}

      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`} className="space-y-3">
          <h2 id={`group-${group.key}`} className="text-lg font-medium">
            {group.label} <span className="text-sm text-muted-foreground">({group.photos.length})</span>
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {group.photos.map((photo) => (
              <PhotoCard key={photo.id} photo={photo} onDescriptionChange={setDescription} />
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
