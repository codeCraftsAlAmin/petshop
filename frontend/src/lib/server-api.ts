import "server-only";
import type { Category, ProductDetail, ProductPage, PublicSettings } from "./types";

const ORIGIN = (process.env.API_ORIGIN || "http://localhost:8000").replace(/\/+$/, "");
const REVALIDATE = 60;

/**
 * Server-side read of the public catalog. Results are kept in Next's data cache for a minute (the API also
 * caches in Redis), so most visitors are served without touching the database at all. A slow or sleeping API
 * never takes the page down: callers get `null` and render a friendly fallback.
 */
async function get<T>(path: string, revalidate = REVALIDATE): Promise<T | null> {
  try {
    const response = await fetch(`${ORIGIN}/api${path}`, {
      headers: { Accept: "application/json" },
      next: { revalidate },
      signal: AbortSignal.timeout(25_000),
    });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`API ${response.status}`);
    return (await response.json()) as T;
  } catch (error) {
    console.error(`[api] GET ${path} failed:`, error instanceof Error ? error.message : error);
    return null;
  }
}

export interface ProductQuery {
  q?: string;
  category?: string;
  group?: string;
  pet_type?: string;
  min_price?: string;
  max_price?: string;
  in_stock?: string;
  featured?: string;
  sort?: string;
  page?: string;
  page_size?: number;
}

export function qs(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : "";
}

export const getSettings = () => get<PublicSettings>("/settings/public", 300);
export const getCategories = () => get<Category[]>("/categories");
export const getProducts = (query: ProductQuery) => get<ProductPage>(`/products${qs({ ...query })}`);
export const getProduct = (slug: string) => get<ProductDetail>(`/products/${encodeURIComponent(slug)}`);
