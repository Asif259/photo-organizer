import type { PlannedPhoto } from "./photos.ts";

export function validFolder(name: string) {
  return (
    /^[a-z\d][a-z\d -]{0,39}$/i.test(name) &&
    !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)
  );
}

export function validDestination(photo: PlannedPhoto) {
  return (
    photo.folder.split("/").every(validFolder) &&
    /^[a-z\d-]+\.(jpg|jpeg|png)$/i.test(photo.proposedName)
  );
}

export function destination(photo: PlannedPhoto) {
  if (!validDestination(photo)) {
    throw new Error("Invalid output folder or filename");
  }
  return photo.folder + "/" + photo.proposedName;
}

export function organizationReport(photos: PlannedPhoto[]) {
  return new Blob(
    [
      JSON.stringify(
        photos.map((photo) => ({
          originalName: photo.originalName,
          destination: destination(photo),
          takenAt: photo.takenAt.toISOString(),
          dateSource: photo.dateSource,
          camera: photo.camera,
          description: photo.description,
          aiProvider: photo.analysis?.provider,
          bytes: photo.file?.size,
        })),
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
}
