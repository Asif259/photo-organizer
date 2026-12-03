"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  clusters,
  cosine,
  distanceKm,
  events,
  similar,
  type Features,
  type GPS,
} from "../lib/advanced";
import { inspectPhoto } from "../lib/inspect-photo";
import { AnalysisError, embed } from "../lib/ai/analyzer";
import { validFolder } from "../lib/export";
import { type PhotoItem } from "../lib/photos";

const imageVectors = new WeakMap<File, number[]>();

type Shot = PhotoItem & { gps?: GPS; features?: Features };
type Album = { name: string; ids: string[] };
type Props = {
  items: PhotoItem[];
  onCategories: (names: string[]) => void;
  onFolders: (folders: Map<string, string>) => void;
  aiRunning: boolean;
};
function suggestedName(group: Shot[]) {
  const counts = new Map<string, number>();
  for (const photo of group) {
    const label = photo.description || photo.analysis?.tags[0];
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const content = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Event";
  return (group[0].takenAt.toLocaleDateString("sv-SE") + " " + content).slice(
    0,
    40,
  );
}
function Preview({ shot }: { shot: Shot }) {
  return (
    <figure className="w-44">
      <picture>
        <img loading="lazy" decoding="async"
          className="h-32 w-full rounded object-contain"
          src={shot.previewUrl}
          alt={shot.originalName}
        />
      </picture>
      <figcaption className="break-all text-xs">{shot.originalName}</figcaption>
    </figure>
  );
}
export function AdvancedReview({
  items,
  onFolders,
  onCategories,
  aiRunning,
}: Props) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [labels, setLabels] = useState("");
  const [hits, setHits] = useState<
    { id: string; score: number; label: string }[]
  >([]);
  const [classified, setClassified] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const texts = useRef(new Map<string, number[]>());
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function scan() {
    setBusy(true);
    const scanned: Shot[] = [];
    let failed = 0;
    for (const photo of items) {
      if (!alive.current) return;
      setStatus(
        `Reading thumbnails and GPS · ${scanned.length + 1}/${items.length}`,
      );
      try {
        const inspection = await inspectPhoto(photo.file!);
        if (!inspection.features) failed++;
        scanned.push({ ...photo, ...inspection });
      } catch {
        scanned.push(photo);
        failed++;
      }
    }
    if (!alive.current) return;
    setShots(scanned);
    setAlbums(
      events(scanned).map((group) => ({
        name: suggestedName(group),
        ids: group.map((p) => p.id),
      })),
    );
    setStatus(
      `Reviewed ${scanned.length} photos. ${failed} thumbnails unavailable.`,
    );
    setBusy(false);
  }
  const categories = [
    ...new Set(
      labels
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const validCategories =
    categories.length > 0 &&
    categories.length <= 20 &&
    categories.every(validFolder);
  async function semantic(custom: boolean) {
    if (custom && !validCategories) {
      setStatus(
        "Enter 1–20 comma-separated category names, using the filename description rules.",
      );
      return;
    }
    const prompts = custom
      ? [...categories.map((c) => "a photo of " + c), "an unrelated photograph"]
      : [query.trim()];
    if (!prompts[0]) return;
    setBusy(true);
    setHits([]);
    let failed = 0;
    const results = [];
    try {
      for (const [i, photo] of items.entries()) {
        if (!alive.current) return;
        setStatus(`Comparing with CLIP · ${i + 1}/${items.length}`);
        let image = photo.analysis?.embedding ?? imageVectors.get(photo.file!);
        const missing = prompts.filter((p) => !texts.current.has(p));
        if (!image || missing.length) {
          try {
            const vectors = await embed(
              photo.file!,
              missing.length ? missing : [prompts[0]],
              (percent) => setStatus(`Loading CLIP · ${percent}%`),
            );
            image = vectors.image;
            imageVectors.set(photo.file!, image);
            missing.forEach((p, j) => texts.current.set(p, vectors.texts[j]));
          } catch (error) {
            if (error instanceof AnalysisError && !error.fatal) {
              failed++;
              continue;
            }
            throw error;
          }
        }
        const scores = prompts.map((p) =>
          cosine(image!, texts.current.get(p)!),
        );
        const score = Math.max(...scores);
        const index = scores.indexOf(score);
        if (!custom || index < categories.length)
          results.push({
            id: photo.id,
            score,
            label: custom ? categories[index] : "",
          });
      }
      setHits(results.sort((a, b) => b.score - a.score));
      setClassified(custom);
      setStatus(
        `${results.length} results, ranked by cosine similarity. ${failed} unreadable.`,
      );
    } catch {
      setStatus(
        "CLIP could not run. Manual folders and the basic organizer are available.",
      );
    } finally {
      setBusy(false);
    }
  }
  const groups = useMemo(
    () =>
      clusters(
        shots.filter((p) => p.features),
        (a, b) => similar(a.features, b.features),
      ).filter((g) => g.length > 1),
    [shots],
  );
  const places = useMemo(
    () =>
      clusters(
        shots.filter((p) => p.gps),
        (a, b) => distanceKm(a.gps!, b.gps!) <= 1,
      ),
    [shots],
  );
  function splitOrMerge(merge: boolean) {
    const chosen = new Set(selection);
    const affected = albums.filter((a) => a.ids.some((id) => chosen.has(id)));
    const ids = merge ? affected.flatMap((a) => a.ids) : selection;
    const moving = new Set(ids);
    setAlbums([
      ...albums
        .map((a) => ({ ...a, ids: a.ids.filter((id) => !moving.has(id)) }))
        .filter((a) => a.ids.length),
      { name: suggestedName(shots.filter((p) => moving.has(p.id))), ids },
    ]);
    setSelection([]);
  }
  const affected = albums.filter((a) =>
    a.ids.some((id) => selection.includes(id)),
  );
  return (
    <section
      aria-label="Advanced photo review"
      className="space-y-4 rounded-lg border p-4 text-sm"
    >
      <h2 className="text-lg font-semibold">Advanced photo review</h2>
      <p>For content-based event names, run AI analysis or enter descriptions before finding events. Adding photos starts a new review. Applied folders stay with each photo.</p>
      <Button
        variant="outline"
        className="h-auto max-w-full whitespace-normal" disabled={busy || !!shots.length}
        onClick={scan}
      >
        Find similar shots, events and locations
      </Button>
      <p role="status">{status}</p>
      {!!shots.length && (
        <>
          <h3 className="font-semibold">
            Similar shots · {groups.length} sets
          </h3>
          {groups.map((group) => (
            <div className="flex flex-wrap gap-3" key={group[0].id}>
              {[...group]
                .sort((a, b) => b.features!.rank - a.features!.rank)
                .map((p, i) => (
                  <div key={p.id}>
                    <Preview shot={p} />
                    {i === 0 && <strong>Suggested pick</strong>}
                  </div>
                ))}
            </div>
          ))}
          <details>
            <summary>
              Quality review ·{" "}
              {shots.filter((s) => s.features?.flags.length).length} flagged
            </summary>
            <p>
              Thumbnail measurements can flag intentional darkness, bright snow
              or smooth backgrounds. Your judgment decides which shot to keep.
            </p>
            {shots
              .filter((s) => s.features?.flags.length)
              .map((s) => (
                <div key={s.id}>
                  <Preview shot={s} />
                  {s.features!.flags.join(", ")} · Edge variance{" "}
                  {s.features!.detail.toFixed(0)} · Dark{" "}
                  {Math.round(s.features!.shadows * 100)}% · Bright{" "}
                  {Math.round(s.features!.highlights * 100)}%
                </div>
              ))}
          </details>
          <h3 className="font-semibold">Suggested events</h3>
          <p>
            Select photos to split into a new event, or select a photo from each
            event to merge whole events. Dates use the source shown on each
            card.
          </p>
          {albums.map((album, i) => (
            <fieldset
              key={album.ids[0]}
              className="space-y-1 rounded border p-2"
            >
              <Input
                aria-label={`Name for event ${i + 1}`}
                value={album.name}
                maxLength={40}
                onChange={(e) =>
                  setAlbums(
                    albums.map((a, j) =>
                      i === j ? { ...a, name: e.target.value } : a,
                    ),
                  )
                }
              />
              {album.ids.map((id) => (
                <label className="mr-3 inline-flex gap-1" key={id}>
                  <input
                    type="checkbox"
                    checked={selection.includes(id)}
                    onChange={(e) =>
                      setSelection(
                        e.target.checked
                          ? [...selection, id]
                          : selection.filter((x) => x !== id),
                      )
                    }
                  />
                  {shots.find((p) => p.id === id)?.originalName}
                </label>
              ))}
            </fieldset>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={
                affected.length !== 1 ||
                affected[0]?.ids.length === selection.length
              }
              onClick={() => splitOrMerge(false)}
            >
              Split selected photos
            </Button>
            <Button
              variant="outline"
              disabled={affected.length < 2}
              onClick={() => splitOrMerge(true)}
            >
              Merge selected events
            </Button>
            <Button
              disabled={
                albums.some((a) => !a.name.trim() || !validFolder(a.name.trim())) ||
                new Set(albums.map((a) => a.name.trim().toLowerCase())).size !==
                  albums.length
              }
              onClick={() =>
                onFolders(
                  new Map(
                    albums.flatMap((a) =>
                      a.ids.map((id) => [id, a.name.trim()] as const),
                    ),
                  ),
                )
              }
            >
              Use event names as folders
            </Button>
          </div>
          <p>
            Export needs distinct event names using letters, digits, spaces or
            hyphens.
          </p>
          <details>
            <summary>Locations · {places.length} groups</summary>
            {places.map((g, i) => (
              <p key={g[0].id}>
                Place {i + 1} ({g[0].gps!.latitude.toFixed(3)},{" "}
                {g[0].gps!.longitude.toFixed(3)}) ·{" "}
                {g.map((p) => p.originalName).join(", ")}
              </p>
            ))}
            <p>
              GPS unavailable ·{" "}
              {shots
                .filter((p) => !p.gps)
                .map((p) => p.originalName)
                .join(", ") || "None"}
            </p>
            <Button
              variant="outline"
              disabled={!places.length}
              onClick={() =>
                onFolders(
                  new Map(
                    shots.map((p) => {
                      const i = places.findIndex((g) => g.includes(p));
                      return [
                        p.id,
                        i < 0 ? "GPS unavailable" : `Place ${i + 1}`,
                      ];
                    }),
                  ),
                )
              }
            >
              Use location folders
            </Button>
          </details>
        </>
      )}
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void semantic(false);
        }}
      >
        <Input
          aria-label="Search photos by meaning"
          placeholder="Group photos at the beach"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHits([]);
          }}
          disabled={busy}
        />
        <Button type="submit" disabled={busy || aiRunning || !query.trim()}>
          Search photos
        </Button>
      </form>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void semantic(true);
        }}
      >
        <Input
          aria-label="Custom category names"
          placeholder="Custom folders, e.g. Wildlife, Street art"
          value={labels}
          onChange={(e) => {
            setLabels(e.target.value);
            setHits([]);
          }}
          disabled={busy}
        />
        <Button type="submit" disabled={busy || aiRunning || !labels.trim()}>
          Suggest categories
        </Button>
      </form>
      <Button
        variant="outline"
        disabled={!validCategories || busy}
        onClick={() => {
          onCategories(categories);
          setStatus("Categories are available in each photo’s folder menu.");
        }}
      >
        Use categories manually
      </Button>
      <p>
        Search and category suggestions load CLIP on first use. Review the
        results before applying folders.
      </p>
      {!!hits.length && (
        <>
          <div className="flex flex-wrap gap-3">
            {hits.map((h) => (
              <div key={h.id}>
                <Preview shot={items.find((p) => p.id === h.id)!} />
                {h.label} · {h.score.toFixed(3)}
              </div>
            ))}
          </div>
          {classified && (
            <Button
              onClick={() =>
                onFolders(new Map(hits.map((h) => [h.id, h.label])))
              }
            >
              Apply suggested folders
            </Button>
          )}
        </>
      )}
    </section>
  );
}
