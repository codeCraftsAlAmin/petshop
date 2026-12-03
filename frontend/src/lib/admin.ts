"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api, errorMessage } from "./api";
import type { OrderStatus, UploadSignature } from "./types";

/**
 * Loads one admin endpoint. Data stays on screen while a newer page or filter loads, so lists don't flash empty.
 * `error` only reports a failure for the request that is currently wanted.
 */
export function useFetch<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string; status?: number }>({ path: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    api<T>(path, { signal: controller.signal }).then(
      (data) => setState({ path, data }),
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((prev) => ({
          path,
          data: prev.data,
          error: errorMessage(error),
          status: error instanceof ApiError ? error.status : undefined,
        }));
      },
    );
    return () => controller.abort();
  }, [path, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const current = state.path === path;
  return {
    data: state.data,
    error: current ? state.error : undefined,
    status: current ? state.status : undefined,
    loading: path !== null && (!current || (state.data === undefined && !state.error)),
    reload,
  };
}

/** Which statuses an order may move to next. Mirrors the API, which enforces it again. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "CANCELLED"],
  DELIVERED: [],
  CANCELLED: [],
};

export const STATUS_ACTION: Record<OrderStatus, string> = {
  PENDING: "Mark pending",
  CONFIRMED: "Confirm order",
  OUT_FOR_DELIVERY: "Send out for delivery",
  DELIVERED: "Mark delivered",
  CANCELLED: "Cancel order",
};

export const STATUSES: OrderStatus[] = ["PENDING", "CONFIRMED", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"];

/** wa.me link for a Bangladesh mobile number stored as 01XXXXXXXXX. */
export function whatsappLink(phone: string, text?: string): string {
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("880") ? digits : `88${digits}`;
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export const ACCEPTED_IMAGES = ["image/jpeg", "image/png", "image/webp"];

export interface UploadedImage {
  url: string;
  publicId: string;
}

/** Returns a problem to show to the admin, or null if the file looks fine. The server and Cloudinary check again. */
export function imageProblem(file: File, maxBytes: number): string | null {
  if (!ACCEPTED_IMAGES.includes(file.type)) return "Please choose a JPG, PNG or WebP image.";
  if (file.size > maxBytes) return `That image is too big. The limit is ${Math.round(maxBytes / 1024 / 1024)} MB.`;
  return null;
}

/** Signed direct upload: the secret stays on our server, and the file goes straight to Cloudinary. */
export async function uploadImage(file: File, onProgress: (percent: number) => void): Promise<UploadedImage> {
  const sig = await api<UploadSignature>("/admin/uploads/sign", { method: "POST" });
  const problem = imageProblem(file, sig.max_bytes);
  if (problem) throw new Error(problem);

  const form = new FormData();
  form.append("file", file);
  form.append("api_key", sig.api_key);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("folder", sig.folder);
  form.append("allowed_formats", sig.allowed_formats);

  return new Promise<UploadedImage>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `https://api.cloudinary.com/v1_1/${encodeURIComponent(sig.cloud_name)}/image/upload`);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onerror = () => reject(new Error("The upload failed. Check your connection and try again."));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText) as { secure_url?: string; public_id?: string; error?: { message?: string } };
        if (xhr.status >= 200 && xhr.status < 300 && body.secure_url && body.public_id) {
          resolve({ url: body.secure_url, publicId: body.public_id });
        } else {
          reject(new Error(body.error?.message || "Cloudinary didn't accept that image."));
        }
      } catch {
        reject(new Error("Cloudinary sent an unexpected reply."));
      }
    };
    xhr.send(form);
  });
}
