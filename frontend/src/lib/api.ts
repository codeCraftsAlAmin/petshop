/** Browser-side API client. Calls go to this site's own /api (proxied to FastAPI), so cookies stay first-party. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string | null = null,
    public retryAfter: number | null = null,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]!) : "";
}

interface Options {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export async function api<T>(path: string, { method = "GET", body, signal, headers = {} }: Options = {}): Promise<T> {
  const init: RequestInit = {
    method,
    signal,
    credentials: "same-origin",
    headers: { Accept: "application/json", ...headers },
  };
  const h = init.headers as Record<string, string>;
  if (body !== undefined) {
    h["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  if (method !== "GET") h["X-CSRF-Token"] = readCookie("ps_csrf");

  let response: Response;
  try {
    response = await fetch(`/api${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "Can't reach the server. Check your internet connection and try again.");
  }
  if (response.status === 204) return undefined as T;

  const data = (await response.json().catch(() => null)) as { detail?: unknown } | null;
  if (!response.ok) {
    const detail =
      typeof data?.detail === "string"
        ? data.detail
        : response.status === 502 || response.status === 503 || response.status === 504
          ? "The shop server is waking up. Please try again in a few seconds."
          : "Something went wrong. Please try again.";
    const retry = Number(response.headers.get("Retry-After"));
    throw new ApiError(response.status, detail, response.headers.get("X-Error-Code"), retry > 0 ? retry : null);
  }
  return data as T;
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429 && error.retryAfter) {
      const minutes = Math.ceil(error.retryAfter / 60);
      return `Too many attempts. Please wait ${minutes > 1 ? `${minutes} minutes` : "a minute"} and try again.`;
    }
    return error.message;
  }
  return "Something went wrong. Please try again.";
}
