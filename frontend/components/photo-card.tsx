"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { describeError, formatDate, type PlannedPhoto } from "@/lib/photos";

type Props = {
  photo: PlannedPhoto;
  smart: boolean; // smart organization on: show AI details and the category control
  aiFolder: string | undefined; // the AI folder for the active organization mode
  folderOptions: string[];
  onDescriptionChange: (id: string, description: string) => void;
  onFolderChange: (id: string, folder: string | undefined) => void;
};

export function PhotoCard({ photo, smart, aiFolder, folderOptions, onDescriptionChange, onFolderChange }: Props) {
  const isExif = photo.dateSource === "exif";
  const [previewBroken, setPreviewBroken] = useState(false);
  const error = describeError(photo.description);
  const errorId = `description-error-${photo.id}`;

  return (
    <Card className="overflow-hidden py-0">
      <div className="aspect-square bg-muted">
        {photo.previewUrl && !previewBroken ? (
          // Blob URL from a local file, so next/image optimization does not apply.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            loading="lazy" decoding="async"
            src={photo.previewUrl}
            alt={photo.originalName}
            className="h-full w-full object-cover"
            onError={() => setPreviewBroken(true)}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
            {photo.file ? "Preview unavailable. The file may be corrupted." : "Demo photo"}
          </div>
        )}
      </div>

      <CardContent className="space-y-2 p-3">
        <div className="space-y-0.5 text-xs text-muted-foreground">
          <p>
            Original: <span className="break-all text-foreground">{photo.originalName}</span>
          </p>
          <p>
            Proposed: <span className="break-all font-medium text-foreground">{photo.folder}/{photo.proposedName}</span>
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Badge
            variant={isExif ? "default" : "secondary"}
            title={isExif ? "Taken from EXIF metadata" : "Browser file modification time. No capture date in metadata."}
          >
            {isExif ? "Capture date" : "Modified date"}
          </Badge>
          <span>{formatDate(photo.takenAt)}</span>
        </div>
        {photo.camera && <p className="text-xs text-muted-foreground">{photo.camera}</p>}

        {smart && photo.analysis && (
          <div className="space-y-1 text-xs">
            <p className="text-muted-foreground">
              People detected: {photo.analysis.prominentPeople}
              {photo.analysis.needsReview && <span className="ml-2 font-medium text-destructive">Needs review</span>}
            </p>
            {photo.analysis.tags.length > 0 && (
              <p className="text-muted-foreground">Tags: {photo.analysis.tags.join(", ")}</p>
            )}
          </div>
        )}

        {smart && (
          <div className="space-y-1">
            <Label htmlFor={`folder-${photo.id}`} className="text-xs">
              Category{photo.folderOverride === undefined && aiFolder ? ` (AI: ${aiFolder})` : ""}
            </Label>
            <select
              id={`folder-${photo.id}`}
              value={photo.folderOverride ?? ""}
              onChange={(event) => onFolderChange(photo.id, event.target.value || undefined)}
              className="w-full rounded-md border bg-background px-2 py-1 text-sm"
            >
              <option value="">Use AI choice</option>
              {folderOptions.map((folder) => (
                <option key={folder} value={folder}>
                  {folder}
                </option>
              ))}
            </select>
          </div>
        )}

        <Label htmlFor={`description-${photo.id}`} className="text-xs">
          Description
          {photo.descriptionSource === "ai" && (
            <span className="ml-1 text-muted-foreground">(AI suggestion, editable)</span>
          )}
        </Label>
        {photo.aiCaption && (
          <p className="text-xs italic text-muted-foreground">AI caption: “{photo.aiCaption}”</p>
        )}
        <Input
          id={`description-${photo.id}`}
          value={photo.description}
          placeholder="photo"
          maxLength={200}
          aria-invalid={error !== null}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => onDescriptionChange(photo.id, event.target.value)}
        />
        {error && (
          <p id={errorId} className="text-xs text-destructive">
            {error}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
