"use client";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, type PlannedPhoto } from "@/lib/photos";

type Props = {
  photo: PlannedPhoto;
  onDescriptionChange: (id: string, description: string) => void;
};

export function PhotoCard({ photo, onDescriptionChange }: Props) {
  const isExif = photo.dateSource === "exif";

  return (
    <Card className="overflow-hidden py-0">
      <div className="aspect-square bg-muted">
        {photo.previewUrl ? (
          // Blob URL from a local file, so next/image optimization does not apply.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo.previewUrl} alt={photo.originalName} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            Demo photo
          </div>
        )}
      </div>

      <CardContent className="space-y-2 p-3">
        <div className="space-y-0.5 text-xs text-muted-foreground">
          <p>
            Original: <span className="text-foreground">{photo.originalName}</span>
          </p>
          <p>
            Proposed: <span className="font-medium text-foreground">{photo.folder}/{photo.proposedName}</span>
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

        <Label htmlFor={`description-${photo.id}`} className="text-xs">
          Description
        </Label>
        <Input
          id={`description-${photo.id}`}
          value={photo.description}
          placeholder="photo"
          onChange={(event) => onDescriptionChange(photo.id, event.target.value)}
        />
      </CardContent>
    </Card>
  );
}
