"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { Aperture, SlidersHorizontal, PackageOpen } from "lucide-react";
import { AdvancedReview } from "./advanced-review";
import { PhotoCard } from "@/components/photo-card";
import { PhotoDropzone } from "@/components/photo-dropzone";
import { PlanPreview } from "@/components/plan-preview";
import { Button } from "@/components/ui/button";
import { checkBackend, type BackendStatus } from "@/lib/api";
import { captionToDescription } from "@/lib/ai/caption-to-description";
import { AnalysisError, analyzePhoto, isAiSupported } from "@/lib/ai/analyzer";
import type { ModelName } from "@/lib/ai/analyze-model";
import { mapLimit } from "@/lib/concurrency";
import { readPhotoInfo } from "@/lib/metadata";
import {
  DEMO_PHOTOS,
  SMART_FOLDERS,
  describeError,
  fileKey,
  folderFor,
  groupByFolder,
  groupByMonth,
  planPhotos,
  type Organization,
  type PhotoItem,
} from "@/lib/photos";
import { validDestination, validFolder, organizationReport } from "@/lib/export";
import { buildOrganizedZip } from "@/lib/zip";

type Zip = { items: PhotoItem[]; blob: Blob; organization: Organization; renames: Record<string, string> };

const METADATA_CONCURRENCY = 6;
const AI_BATCH_SIZE = 4; // photos per batch; the page yields to the browser between batches
const LARGE_COUNT = 500;
const LARGE_BYTES = 1024 * 1024 * 1024; // 1 GiB

const MODEL_LABELS: Record<ModelName, string> = {
  florence: "caption model (Florence-2)",
  clip: "scene model (CLIP)",
  detr: "person model (DETR)",
};

const ORGANIZATION_LABELS: Record<Organization, string> = {
  date: "By date (YYYY/MM)",
  "people-first": "Smart: people first (Solo, Duo, Group, then scene)",
  "scene-first": "Smart: scene first (Beach/Group, Food, …)",
};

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
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [items, setItems] = useState<PhotoItem[]>(DEMO_PHOTOS);
  const [organization, setOrganizationState] = useState<Organization>("date");
  const [renames, setRenames] = useState<Record<string, string>>({});
  const [isReading, setIsReading] = useState(false);
  const [isBuilding, setIsBuilding] = useState(false);
  const [zip, setZip] = useState<Zip | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backend, setBackend] = useState<BackendStatus | "checking">("checking");

  // AI analysis: state for the current run.
  // Browser-only check. Server render gets null; the client gets the real answer, with no effect needed.
  const aiSupported = useSyncExternalStore(
    () => () => {},
    () => isAiSupported(),
    () => null,
  );
  const [aiRunning, setAiRunning] = useState(false);
  const [aiDone, setAiDone] = useState(0);
  const [aiTotal, setAiTotal] = useState(0);
  const [modelProgress, setModelProgress] = useState<{ model: ModelName; percent: number } | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const stopRequested = useRef(false);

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

  const planned = useMemo(() => planPhotos(items, organization, renames), [items, organization, renames]);
  const [cardLimit, setCardLimit] = useState(48);
  const visible = useMemo(() => planned.slice(0, cardLimit), [planned, cardLimit]);
  const groups = useMemo(
    () => (organization === "date" ? groupByMonth(visible) : groupByFolder(visible)),
    [visible, organization],
  );
  // Folder segments currently in use, so the user can rename them.
  const folderNames = useMemo(
    () => [...new Set(items.flatMap((photo) => folderFor(photo, organization).split("/")))],
    [items, organization],
  );

  const realItems = items.filter((item) => item.file);
  const totalBytes = realItems.reduce((sum, item) => sum + (item.file?.size ?? 0), 0);
  const isLarge = realItems.length > LARGE_COUNT || totalBytes > LARGE_BYTES;
  const hasInvalidDescription = items.some((item) => describeError(item.description) !== null);
  const reviewCount = items.filter((photo) => folderFor(photo, organization) === "Needs Review").length;

  // The ZIP is valid only for the exact list, organization and renames it was built from.
  const zipIsCurrent =
    zip !== null && zip.items === items && zip.organization === organization && zip.renames === renames;
  const invalidRename = organization !== "date" && folderNames.some(key => Object.hasOwn(renames,key) && !!renames[key].trim() && !validFolder(renames[key].trim()));
  const canOrganize =
    items.length > 0 && items.every((item) => item.file) && !hasInvalidDescription &&
    planned.every(validDestination) &&
    !invalidRename;

  // Every change that affects the output makes the ZIP stale. Drop its Blob so the memory is freed.
  function replaceItems(update: (prev: PhotoItem[]) => PhotoItem[]) {
    setItems(update);
    setZip(null);
  }

  function setOrganization(next: Organization) {
    setOrganizationState(next);
    setZip(null);
  }

  function setRename(segment: string, name: string) {
    setRenames((prev) => ({ ...prev, [segment]: name }));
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

  // A typed edit always wins: it is marked "manual" and AI runs will skip it.
  function setDescription(id: string, description: string) {
    replaceItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, description, descriptionSource: "manual" } : item)),
    );
  }

  // A category picked by hand wins over the AI folder. An empty value goes back to the AI choice.
  function setFolder(id: string, folder: string | undefined) {
    replaceItems((prev) => prev.map((item) => (item.id === id ? { ...item, folderOverride: folder } : item)));
  }

  // Analyzes photos in small batches. Each photo gets an AI folder, tags and a caption.
  // The description is filled from the caption unless the user typed one.
  // The models load on the first photo and stay loaded (inside the worker) for the rest.
  async function analyzeAll() {
    const targets = items.filter((item) => item.file && !item.analysis);
    if (targets.length === 0) return;

    stopRequested.current = false;
    setAiRunning(true);
    setAiError(null);
    setAiDone(0);
    setAiTotal(targets.length);
    setModelProgress(null);

    let completed = 0;
    let unreadable = 0;
    try {
      for (let start = 0; start < targets.length && !stopRequested.current; start += AI_BATCH_SIZE) {
        const batch = targets.slice(start, start + AI_BATCH_SIZE);
        for (const item of batch) {
          if (stopRequested.current) break;
          try {
            const analysis = await analyzePhoto(item.file!, (model, percent) => setModelProgress({ model, percent }));
            setModelProgress(null);
            const suggested = captionToDescription(analysis.caption);
            // Re-check "manual" at write time: the user may have typed while the models were running.
            replaceItems((prev) =>
              prev.map((current) => {
                if (current.id !== item.id) return current;
                const useSuggestion = suggested !== "" && current.descriptionSource !== "manual";
                return {
                  ...current,
                  analysis,
                  aiCaption: analysis.caption,
                  ...(useSuggestion ? { description: suggested, descriptionSource: "ai" as const } : {}),
                };
              }),
            );
          } catch (cause) {
            if (cause instanceof AnalysisError && cause.fatal) throw cause; // models cannot run: stop everything
            unreadable += 1; // this photo only: skip it and continue
          }
          completed += 1;
          setAiDone(completed);
        }
        // Let the browser paint progress between batches.
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
      if (unreadable > 0) {
        setAiError(`${unreadable} photo${unreadable === 1 ? "" : "s"} could not be analyzed. Enter their categories manually.`);
      }
    } catch (cause) {
      // Model-level failure (missing support, out of memory, crashed worker). Stop the batch.
      setAiError(cause instanceof Error ? cause.message : "AI analysis failed. Enter categories manually.");
    } finally {
      setAiRunning(false);
      setModelProgress(null);
    }
  }

  function clearAll() {
    stopRequested.current = true;
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
    previewUrls.current = [];
    setCardLimit(48);
    setRenames({});
    replaceItems(() => []);
    setError(null);
    setNotice(null);
    setAiError(null);
  }

  async function organize() {
    const snapshot = items;
    setIsBuilding(true);
    setError(null);
    try {
      const blob = await buildOrganizedZip(planPhotos(snapshot, organization, renames));
      setZip({ items: snapshot, blob, organization, renames });
    } catch {
      setError("Could not build the ZIP. Remove unreadable files and try again.");
    } finally {
      setIsBuilding(false);
    }
  }

  function download(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link); // Firefox ignores clicks on detached links
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const countLabel =
    items.length === 0
      ? "No photos yet."
      : `${items.length} photo${items.length === 1 ? "" : "s"}${realItems.length === 0 ? " (demo data)" : ""}`;

  const folderOptions = [...new Set([...SMART_FOLDERS, ...customFolders, ...realItems.flatMap(p => p.folderOverride ? [p.folderOverride] : [])])];
  const displayGroups = !realItems.length && visible.length ? [{ key: "examples", label: "Sample photographs", photos: visible }] : groups;
  const smartOn = organization !== "date";

  return (
    <main className="studio mx-auto flex min-h-screen w-full min-w-0 max-w-6xl flex-col gap-5 px-4 pb-12 sm:px-8">
      <a className="skip-link" href="#import">Skip to photo import</a>
      <header className="studio-bar">
        <div className="studio-brand"><Aperture aria-hidden="true" size={30}/> Photo Organizer</div>
        <nav aria-label="Workspace"><a href="#collection">Collection</a><a href="#settings">Organize</a><a href="#export">Export</a></nav>
      </header>

      <PhotoDropzone onFiles={addFiles} disabled={isReading} />

      <div className="workbench">
      <section id="collection" className="collection-pane" aria-labelledby="collection-title">
        <header className="collection-header"><h2 id="collection-title">{realItems.length ? "Your collection" : planned.length ? "Example collection" : "Your collection"}</h2><span>{planned.length} photos</span></header>
      {displayGroups.map((group) => (
        <section key={group.key} aria-labelledby={`group-${group.key}`} className="space-y-3">
          <h3 id={`group-${group.key}`} className="text-lg font-medium">
            {group.label} <span className="text-sm text-muted-foreground">({group.photos.length})</span>
          </h3>
          <div className="prints">
            {group.photos.map((photo) => (
              <PhotoCard
                key={photo.id}
                photo={photo}
                smart={smartOn}
                aiFolder={organization === "date" ? undefined : photo.analysis?.primaryByMode[organization]}
                folderOptions={folderOptions}
                onDescriptionChange={setDescription}
                onFolderChange={setFolder}
              />
            ))}
          </div>
        </section>
      ))}
      {planned.length > cardLimit && <Button variant="outline" onClick={() => setCardLimit(n => n + 48)}>Show more photo cards ({visible.length} of {planned.length})</Button>}
      {planned.length ? <PlanPreview photos={planned} smart={smartOn} /> : <p className="empty-library">Choose photos above to start your collection.</p>}
      </section>
      <div className="inspector">
      <section id="settings" aria-label="AI analysis" className="flex flex-col gap-3 rounded-lg border p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-auto space-y-0.5">
            <h2 className="panel-title"><SlidersHorizontal aria-hidden="true"/>Organization settings</h2>
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {aiSupported === false
                ? "Not available on this device. Organize by date or choose categories manually."
                : aiRunning
                  ? modelProgress !== null
                    ? `Downloading ${MODEL_LABELS[modelProgress.model]}… ${modelProgress.percent}% (first time only, then cached)`
                    : `Analyzing photos… ${aiDone} of ${aiTotal}`
                  : "Runs on your device. Photos are not uploaded. Review every category before organizing."}
            </p>
          </div>
          {aiRunning ? (
            <Button
              variant="outline"
              onClick={() => {
                stopRequested.current = true;
              }}
            >
              Stop
            </Button>
          ) : (
            <Button
              variant="outline"
              onClick={analyzeAll}
              disabled={!aiSupported || !realItems.some(p => !p.analysis)}
            >
              Analyze photos with AI
            </Button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label htmlFor="organization" className="text-muted-foreground">
            Organize
          </label>
          <select
            id="organization"
            value={organization}
            onChange={(event) => setOrganization(event.target.value as Organization)}
            className="max-w-full rounded-md border bg-background px-2 py-1"
          >
            {(Object.keys(ORGANIZATION_LABELS) as Organization[]).map((mode) => (
              <option key={mode} value={mode}>
                {ORGANIZATION_LABELS[mode]}
              </option>
            ))}
          </select>
          {smartOn && reviewCount > 0 && (
            <span className="text-xs text-muted-foreground">
              {reviewCount} photo{reviewCount === 1 ? "" : "s"} in Needs Review
            </span>
          )}
        </div>
      </section>
      {aiError && (
        <p role="alert" className="text-sm text-destructive">
          {aiError}
        </p>
      )}

      <section id="export" aria-label="Actions" className="flex flex-wrap items-center gap-2">
        <h2 className="panel-title w-full"><PackageOpen aria-hidden="true"/>Export collection</h2>
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {isReading ? "Reading metadata…" : countLabel}
          {hasInvalidDescription && " Fix the highlighted descriptions to organize."}
        </p>
        <Button variant="outline" onClick={clearAll} disabled={isReading || items.length === 0}>
          Clear
        </Button>
        <Button onClick={organize} disabled={!canOrganize || isBuilding}>
          {isBuilding ? "Organizing…" : "Organize"}
        </Button>
        <Button onClick={() => zip && zipIsCurrent && download(zip.blob, "photo-organized.zip")} disabled={!zipIsCurrent}>
          Download ZIP
        </Button>
        <Button variant="outline" disabled={!canOrganize} onClick={() => download(organizationReport(planned), "photo-report.json")}>Download JSON report</Button>
      </section>

      {smartOn && folderNames.length > 0 && (
        <section aria-label="Rename folders" className="flex flex-wrap items-center gap-3 text-sm">
          <span className="text-muted-foreground">Folder names:</span>
          {folderNames.map((segment) => (
            <label key={segment} className="flex items-center gap-1">
              <span className="text-xs text-muted-foreground">{segment}</span>
              <input
                aria-label={`Rename folder ${segment}`}
                value={Object.hasOwn(renames, segment) ? renames[segment] : ""}
                aria-invalid={Object.hasOwn(renames, segment) && !!renames[segment].trim() && !validFolder(renames[segment].trim())}
                placeholder={segment}
                maxLength={40}
                onChange={(event) => setRename(segment, event.target.value)}
                className="w-28 rounded-md border bg-background px-2 py-1"
              />
            </label>
          ))}
        </section>
      )}

      {invalidRename && <p role="alert">Use a short folder name with letters, digits, spaces or hyphens. Reserved device names are unavailable.</p>}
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

      </div>
      </div>
      {realItems.length > 0 && <AdvancedReview key={realItems.map(p => p.id).join(",")} items={realItems} aiRunning={aiRunning || !aiSupported}
        onCategories={names => { setCustomFolders(prev => [...new Set([...prev, ...names])]); setOrganization("people-first"); }}
        onFolders={folders => {
          replaceItems(prev => prev.map(p => folders.has(p.id) ? { ...p, folderOverride: folders.get(p.id) } : p));
          setOrganization("people-first");
        }}
      />}

      <footer className="studio-footer">
        <span aria-live="polite">{BACKEND_LABELS[backend]}</span>
        <a href="/studio/credits.txt">Photograph credits</a>
        <span className="creator-credit">Designed &amp; built by <a href="https://ashrafulasif.vercel.app" target="_blank" rel="noreferrer">Ashraful Asif</a></span>
      </footer>
    </main>
  );
}
