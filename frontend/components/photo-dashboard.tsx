"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { PhotoCard } from "@/components/photo-card";
import { PhotoDropzone } from "@/components/photo-dropzone";
import { Button } from "@/components/ui/button";
import { checkBackend } from "@/lib/api";
import { readPhotoInfo } from "@/lib/metadata";
import { DEMO_PHOTOS, groupByMonth, planPhotos, type PhotoItem } from "@/lib/photos";
import { buildOrganizedZip } from "@/lib/zip";

type Zip = { items: PhotoItem[]; blob: Blob };

export function PhotoDashboard() {
  const [items, setItems] = useState<PhotoItem[]>(DEMO_PHOTOS);
  const [isReading, setIsReading] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [zip, setZip] = useState<Zip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);

  // Blob URLs must be revoked to free memory. Track them so unmount can clean up.
  const previewUrls = useRef<string[]>([]);
  useEffect(() => {
    const urls = previewUrls.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // Backend is optional: the status badge is the only thing that uses it.
  useEffect(() => {
    checkBackend().then(setBackendOnline);
  }, []);

  const planned = useMemo(() => planPhotos(items), [items]);
  const groups = useMemo(() => groupByMonth(planned), [planned]);

  // The ZIP is valid only for the exact item list it was built from.
  // Any edit creates a new array, so the old ZIP stops matching and is not downloadable.
  const zipIsCurrent = zip !== null && zip.items === items;
  const canOrganize = items.length > 0 && items.every((item) => item.file);

  async function addFiles(files: File[]) {
    if (files.length === 0) return;
    setError(null);
    setIsReading(true);
    try {
      const added = await Promise.all(
        files.map(async (file): Promise<PhotoItem> => {
          const info = await readPhotoInfo(file);
          const previewUrl = URL.createObjectURL(file);
          previewUrls.current.push(previewUrl);
          return {
            id: crypto.randomUUID(),
            originalName: file.name,
            description: "",
            file,
            previewUrl,
            ...info,
          };
        }),
      );
      // First real file replaces the demo cards. Later files are appended.
      setItems((prev) => [...prev.filter((item) => item.file), ...added]);
    } catch {
      setError("Could not read some files. Try again.");
    } finally {
      setIsReading(false);
    }
  }

  function setDescription(id: string, description: string) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, description } : item)));
  }

  function clearAll() {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
    setItems([]);
    setError(null);
  }

  async function organize() {
    const snapshot = items;
    setIsBuilding(true);
    setError(null);
    try {
      const blob = await buildOrganizedZip(planPhotos(snapshot));
      setZip({ items: snapshot, blob });
    } catch {
      setError("Could not build the ZIP.");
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
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const backendLabel =
    backendOnline === null ? "Checking backend…" : backendOnline ? "Backend online" : "Backend offline (not needed)";

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Photo Organizer</h1>
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {backendLabel}
        </span>
      </header>

      <PhotoDropzone onFiles={addFiles} />

      <section aria-label="Actions" className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {isReading
            ? "Reading metadata…"
            : items.length === 0
              ? "No photos yet."
              : `${items.length} photo${items.length === 1 ? "" : "s"}${items.every((i) => !i.file) ? " (demo data)" : ""}`}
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

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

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
