"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  clusters,
  distanceKm,
  events,
  similar,
  type Features,
  type GPS,
} from "../lib/advanced";
import { inspectPhoto } from "../lib/inspect-photo";
import { validFolder } from "../lib/export";
import { type PhotoItem } from "../lib/photos";

type Shot = PhotoItem & { gps?: GPS; features?: Features };
type Album = { name: string; ids: string[] };
type Props = {
  items: PhotoItem[];
  onFolders: (folders: Map<string, string>) => void;
};
function suggestedName(group: Shot[]) {
  const counts = new Map<string, number>();
  for (const photo of group) {
    const label = photo.description;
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
}: Props) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [albums, setAlbums] = useState<Album[]>([]);
  const [selection, setSelection] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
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
      <p>For content-based event names, sort with AI or enter descriptions before finding events. Adding photos starts a new review. Applied folders stay with each photo.</p>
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
    </section>
  );
}
