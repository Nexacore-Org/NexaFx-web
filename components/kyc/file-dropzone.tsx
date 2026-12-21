"use client";

import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type DragEvent,
  type ChangeEvent,
} from "react";

export interface FileDropzoneProps {
  label: string;
  description?: string;
  accept?: string;
  maxSizeMb?: number;
  value: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

type DetectedType = "image/jpeg" | "image/png" | "application/pdf" | null;

async function detectFileType(file: File): Promise<DetectedType> {
  try {
    const slice = file.slice(0, 4);
    const buffer = await slice.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
      return "image/jpeg";
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47
    )
      return "image/png";
    if (
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46
    )
      return "application/pdf";
    return null;
  } catch {
    const fallback = ["image/jpeg", "image/png", "application/pdf"] as const;
    return fallback.includes(file.type as (typeof fallback)[number])
      ? (file.type as DetectedType)
      : null;
  }
}

function parseAccept(accept: string): string[] {
  return accept
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

function typeAllowed(detected: DetectedType, accept: string): boolean {
  if (!detected) return false;
  const allowed = parseAccept(accept);
  if (allowed.length === 0) return true;
  return allowed.includes(detected);
}

function acceptLabel(accept: string): string {
  const parts = parseAccept(accept);
  const names = parts
    .map((p) => {
      if (p === "image/jpeg") return "JPG";
      if (p === "image/png") return "PNG";
      if (p === "application/pdf") return "PDF";
      return p;
    })
    .filter((v, i, a) => a.indexOf(v) === i);
  return names.length > 0 ? names.join(", ") : "JPG, PNG, PDF";
}

export function FileDropzone({
  label,
  description,
  accept = "image/jpeg,image/png,application/pdf",
  maxSizeMb = 5,
  value,
  onChange,
  disabled = false,
}: FileDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  const maxSizeBytes = maxSizeMb * 1024 * 1024;
  const effectiveDescription =
    description ?? `Supported formats: ${acceptLabel(accept)} (max ${maxSizeMb} MB)`;

  const previewUrl = useMemo(() => {
    if (!value || !value.type.startsWith("image/")) return null;
    return URL.createObjectURL(value);
  }, [value]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleValidateAndSelect = useCallback(
    async (file: File) => {
      setErrorMessage(null);

      if (file.size > maxSizeBytes) {
        setErrorMessage(`File is too large. Maximum size is ${maxSizeMb} MB.`);
        if (inputRef.current) inputRef.current.value = "";
        return;
      }

      const detected = await detectFileType(file);
      if (!detected || !typeAllowed(detected, accept)) {
        const allowed = acceptLabel(accept);
        setErrorMessage(`Invalid file type. Please upload a valid ${allowed} file.`);
        if (inputRef.current) inputRef.current.value = "";
        return;
      }

      onChange(file);
    },
    [accept, maxSizeBytes, maxSizeMb, onChange],
  );

  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const onDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const onDrop = async (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      await handleValidateAndSelect(files[0]);
    }
  };

  const onFileInputChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      await handleValidateAndSelect(files[0]);
    }
  };

  const onRemove = () => {
    onChange(null);
    setErrorMessage(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between">
        <label
          htmlFor={inputId}
          className="text-sm font-medium text-zinc-900 dark:text-zinc-100"
        >
          {label}
        </label>
        {value && !disabled && (
          <button
            type="button"
            onClick={onRemove}
            className="text-xs font-medium text-red-600 hover:text-red-500 dark:text-red-400"
          >
            Remove file
          </button>
        )}
      </div>

      {!value ? (
        <div
          onDragOver={onDragOver}
          onDragLeave={onDragLeave}
          onDrop={onDrop}
          onClick={() => !disabled && inputRef.current?.click()}
          onKeyDown={(e) => {
            if ((e.key === "Enter" || e.key === " ") && !disabled) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          tabIndex={disabled ? -1 : 0}
          role="button"
          aria-label={`Upload ${label}`}
          aria-controls={inputId}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed p-6 text-center transition ${
            isDragging
              ? "border-blue-500 bg-blue-50/50 dark:bg-blue-950/20"
              : "border-zinc-300 hover:border-zinc-400 dark:border-zinc-700 dark:hover:border-zinc-600"
          } ${disabled ? "cursor-not-allowed opacity-50" : ""}`}
        >
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={accept}
            onChange={onFileInputChange}
            disabled={disabled}
            className="hidden"
          />

          <svg
            className="mb-2 h-8 w-8 text-zinc-400 dark:text-zinc-500"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>

          <p className="text-sm font-medium text-zinc-700 dark:text-zinc-300">
            Click to upload or drag & drop
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {effectiveDescription}
          </p>
        </div>
      ) : (
        <div className="flex items-center gap-4 rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-800 dark:bg-zinc-800/40">
          {previewUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={previewUrl}
              alt={`Preview of ${value.name}`}
              className="h-14 w-14 rounded-md border border-zinc-200 object-cover dark:border-zinc-700"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-md bg-zinc-200 text-xs font-semibold text-zinc-600 dark:bg-zinc-700 dark:text-zinc-300">
              PDF
            </div>
          )}

          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {value.name}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {(value.size / (1024 * 1024)).toFixed(2)} MB •{" "}
              {value.type || "Document"}
            </p>
          </div>

          {!disabled && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            >
              Replace
            </button>
          )}

          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={accept}
            onChange={onFileInputChange}
            disabled={disabled}
            className="hidden"
          />
        </div>
      )}

      {errorMessage && (
        <p role="alert" className="text-xs text-red-600 dark:text-red-400">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
