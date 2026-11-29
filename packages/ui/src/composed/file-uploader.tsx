"use client";

import { Upload } from "lucide-react";
import { useId, useRef, useState, type DragEvent } from "react";

import { cn } from "../lib/utils";

export type FileUploaderProps = {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** Tamaño máximo por archivo en bytes. */
  maxSizeBytes?: number;
  label?: string;
  hint?: string;
  disabled?: boolean;
  className?: string;
};

function formatSize(bytes: number): string {
  return `${String(Math.round(bytes / 1024 / 1024))} MB`;
}

export function FileUploader({
  onFilesSelected,
  accept,
  multiple = false,
  maxSizeBytes,
  label = "Arrastra archivos o haz clic para seleccionar",
  hint,
  disabled = false,
  className,
}: FileUploaderProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);

    if (maxSizeBytes) {
      const tooLarge = files.find((file) => file.size > maxSizeBytes);
      if (tooLarge) {
        setError(`${tooLarge.name} supera el límite de ${formatSize(maxSizeBytes)}`);
        return;
      }
    }

    setError(null);
    onFilesSelected(files);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (disabled) return;
    handleFiles(event.dataTransfer.files);
  };

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        onDragOver={(event) => {
          event.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => {
          setIsDragging(false);
        }}
        onDrop={onDrop}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-6 text-center transition-colors",
          isDragging && "border-primary bg-accent",
          disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-accent/50",
        )}
      >
        <span className="rounded-full bg-muted p-2 text-muted-foreground">
          <Upload aria-hidden="true" className="size-4" />
        </span>
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          className="sr-only"
          accept={accept}
          multiple={multiple}
          disabled={disabled}
          onChange={(event) => {
            handleFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            inputRef.current?.click();
          }}
          className="text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Elegir archivos
        </button>
      </div>
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
