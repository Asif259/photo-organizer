"use client";

import { useRef, useState, type DragEvent } from "react";

import { ImagePlus, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ACCEPTED_TYPES = ["image/jpeg", "image/png"];

// "webkitdirectory" lets the user pick a whole folder. Not in React's types, so we add it.
const FOLDER_PICKER = { webkitdirectory: "" } as Record<string, string>;

type Props = {
  disabled: boolean;
  onFiles: (files: File[]) => void;
};

export function PhotoDropzone({ onFiles, disabled }: Props) {
  const photoInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [isOver, setIsOver] = useState(false);

  const [notice, setNotice] = useState("");

  function take(list: FileList | null, input: HTMLInputElement | null) {
    if (!list || disabled) return;
    const accepted = Array.from(list).filter(file => /\.(jpe?g|png)$/i.test(file.name) && (!file.type || ACCEPTED_TYPES.includes(file.type)));
    setNotice(accepted.length < list.length ? "Skipped unsupported files. Choose JPEG or PNG photos." : "");
    onFiles(accepted);
    // Reset so picking the same files again still fires onChange.
    if (input) input.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setIsOver(false);
    take(event.dataTransfer.files, null);
  }

  return (
    <div
      id="import" tabIndex={-1} role="region"
      aria-label="Photo drop zone"
      onDragOver={(event) => {
        event.preventDefault();
        setIsOver(true);
      }}
      onDragLeave={() => setIsOver(false)}
      onDrop={handleDrop}
      className={cn("import-desk", isOver && "drag-active")}
    >
      <div className="import-copy">
      <h1>Photo workspace</h1>
      <p>Drop your JPEG or PNG photos here to organize them into folders. Your files stay on this device.</p>
      {notice && <p role="status">{notice}</p>}
      <div className="flex flex-wrap gap-2">
        <Button disabled={disabled} type="button" onClick={() => photoInput.current?.click()}>
          <ImagePlus aria-hidden="true"/>Choose photos
        </Button>
        <Button disabled={disabled} type="button" variant="outline" onClick={() => folderInput.current?.click()}>
          <FolderOpen aria-hidden="true"/>Choose folder
        </Button>
      </div>

      </div>
      <div className="contact-sheet" aria-hidden="true"><div/><div/><div/></div>
      <input
        ref={photoInput}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={(event) => take(event.target.files, event.target)}
      />
      <input
        ref={folderInput}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        {...FOLDER_PICKER}
        onChange={(event) => take(event.target.files, event.target)}
      />
    </div>
  );
}
