import type { PlannedPhoto } from "@/lib/photos";

type Props = {
  photos: PlannedPhoto[];
  smart: boolean;
};

/** Every change in one table, so nothing is applied that you have not seen. */
export function PlanPreview({ photos, smart }: Props) {
  return (
    <details className="min-w-0 rounded-xl border p-4" open>
      <summary className="cursor-pointer font-medium">
        Preview all changes ({photos.length})
      </summary>
      <div role="region" aria-label="Planned photo changes" tabIndex={0} className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 pr-4 font-medium">Original</th>
              <th scope="col" className="py-2 pr-4 font-medium">New location</th>
              <th scope="col" className="py-2 pr-4 font-medium">Description</th>
              {smart && <th scope="col" className="py-2 pr-4 font-medium">People</th>}
              {smart && <th scope="col" className="py-2 pr-4 font-medium">Tags</th>}
              <th scope="col" className="py-2 font-medium">Date source</th>
            </tr>
          </thead>
          <tbody>
            {photos.map((photo) => (
              <tr key={photo.id} className="border-t">
                <td className="py-2 pr-4">{photo.originalName}</td>
                <td className="py-2 pr-4 font-mono text-xs">
                  {photo.folder}/{photo.proposedName}
                </td>
                <td className="py-2 pr-4">{photo.description || "photo"}</td>
                {smart && <td className="py-2 pr-4">{photo.analysis?.prominentPeople ?? "–"}</td>}
                {smart && <td className="py-2 pr-4">{photo.analysis?.tags.join(", ") ?? "–"}</td>}
                <td className="py-2">{photo.dateSource === "exif" ? "Capture date" : "Modified date"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
