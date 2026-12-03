"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { ProductImage } from "@/components/product-image";
import { Spinner } from "@/components/ui";
import { ApiError, errorMessage } from "@/lib/api";
import { ACCEPTED_IMAGES, imageProblem, uploadImage, type UploadedImage } from "@/lib/admin";

const DEFAULT_MAX = 5 * 1024 * 1024;

export function ImageUpload({
  value,
  onChange,
  disabled = false,
}: {
  value: UploadedImage | null;
  onChange: (image: UploadedImage | null) => void;
  disabled?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [unavailable, setUnavailable] = useState(false);

  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem(null);
    const bad = imageProblem(file, DEFAULT_MAX);
    if (bad) return setProblem(bad);
    setProgress(0);
    try {
      onChange(await uploadImage(file, setProgress));
    } catch (e) {
      if (e instanceof ApiError && e.status === 501) setUnavailable(true);
      setProblem(e instanceof Error ? (e instanceof ApiError ? errorMessage(e) : e.message) : "The upload failed.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  const uploading = progress !== null;
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-4">
        <div className="relative size-24 shrink-0 overflow-hidden rounded-2xl border border-cream-300 bg-white">
          <ProductImage src={value?.url ?? null} alt={value ? "Product photo preview" : "No photo yet"} pet="all" sizes="96px" />
          {uploading ? (
            <div className="absolute inset-0 grid place-items-center bg-aubergine-950/60 text-sm font-extrabold text-white" role="status">
              {progress}%
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            id="product-image"
            type="file"
            accept={ACCEPTED_IMAGES.join(",")}
            className="sr-only"
            disabled={disabled || uploading || unavailable}
            onChange={(e) => void choose(e.target.files?.[0])}
          />
          <label
            htmlFor="product-image"
            className={`btn btn-outline btn-sm ${disabled || uploading || unavailable ? "pointer-events-none opacity-55" : "cursor-pointer"}`}
          >
            {uploading ? <Spinner size={15} /> : <ImagePlus size={16} aria-hidden />}
            {value ? "Replace photo" : "Choose photo"}
          </label>
          {value ? (
            <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={disabled || uploading} onClick={() => onChange(null)}>
              <Trash2 size={15} aria-hidden /> Remove
            </button>
          ) : null}
        </div>
      </div>
      <p className="text-xs text-ink-soft">JPG, PNG or WebP, up to 5 MB. The photo is optimised automatically.</p>
      {unavailable ? (
        <p className="rounded-2xl bg-amber-100 px-4 py-2.5 text-sm font-semibold text-warn">
          Photo uploads aren’t set up on the server yet. You can still save the product and add a photo later.
        </p>
      ) : problem ? (
        <p role="alert" className="text-sm font-semibold text-danger">{problem}</p>
      ) : null}
    </div>
  );
}
