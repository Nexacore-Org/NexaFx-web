export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  query?: Record<string, string | number | boolean | string[] | undefined>;
  headers?: Record<string, string>;
  /**
   * When true, a 401 response will not trigger a token refresh or the
   * unauthorized handler (and therefore no logout). Use for requests where a
   * 401 is an expected, user-facing outcome (e.g. wrong password or TOTP).
   */
  skipAuthRefresh?: boolean;
}

export interface ApiErrorInit {
  status: number | null;
  code: string | null;
  message: string;
  details: unknown | null;
  isNetworkError: boolean;
}

export class ApiError extends Error {
  status: number | null;
  code: string | null;
  details: unknown | null;
  isNetworkError: boolean;

  constructor({
    status,
    code,
    message,
    details,
    isNetworkError,
  }: ApiErrorInit) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.message = message;
    this.details = details;
    this.isNetworkError = isNetworkError;
  }
}

/**
 * A 401 handler registered by the auth layer. It returns `true` when the
 * request was refreshed and should be retried once, or `false` when recovery
 * is not possible (e.g. the refresh token itself expired).
 */
export type UnauthorizedHandler = (path: string) => Promise<boolean>;

let unauthorizedHandler: UnauthorizedHandler | null = null;

export function setUnauthorizedHandler(
  handler: UnauthorizedHandler | null,
): void {
  unauthorizedHandler = handler;
}

async function execute(
  url: string,
  { method, body, headers }: RequestOptions,
): Promise<Response> {
  return fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
}

async function parseResponse<T>(res: Response): Promise<T> {
  // No Content / Reset Content responses have nothing to parse.
  if (res.status === 204 || res.status === 205) return undefined as T;

  const contentType = res.headers.get("content-type");

  if (contentType && contentType.includes("application/json")) {
    // An empty body with a JSON content type is a success with no data.
    const raw = await res.text();
    if (res.ok && raw.length === 0) return undefined as T;
    const data = raw.length > 0 ? JSON.parse(raw) : null;
    if (!res.ok) {
      // Route handlers may respond with `{ code, message }` or the legacy
      // `{ error }` shape. Prefer `message`, then fall back to `error`.
      const message =
        typeof data?.message === "string"
          ? data.message
          : typeof data?.error === "string"
            ? data.error
            : `Request failed with status ${res.status}`;
      throw new ApiError({
        status: res.status,
        code: data?.code ?? null,
        message,
        details: data ?? null,
        isNetworkError: false,
      });
    }
    return data as T;
  }

  if (!res.ok) {
    const text = await res.text();
    throw new ApiError({
      status: res.status,
      code: null,
      message: `Request failed with status ${res.status}`,
      details: text.substring(0, 200),
      isNetworkError: false,
    });
  }

  const text = await res.text();
  throw new ApiError({
    status: res.status,
    code: null,
    message: "Unexpected non-JSON response",
    details: text.substring(0, 200),
    isNetworkError: false,
  });
}

export async function apiRequest<T>(
  path: string,
  {
    method = "GET",
    body,
    query,
    headers,
    skipAuthRefresh,
  }: RequestOptions = {},
): Promise<T> {
  // Build URL with query string
  const baseUrl =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
  const url = new URL(path, baseUrl);

  // Add query parameters safely
  if (query) {
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        const arr = Array.isArray(value) ? value : [value];
        arr.forEach((item) => url.searchParams.append(key, String(item)));
      }
    });
  }

  try {
    const options: RequestOptions = { method, body, headers };
    let res = await execute(url.toString(), options);

    // On 401, give the auth layer a chance to refresh and retry once.
    // Requests that opt out (e.g. wrong password / TOTP) must not refresh or
    // trigger logout — the 401 is surfaced to the caller as an ApiError.
    if (res.status === 401 && !skipAuthRefresh && unauthorizedHandler) {
      const recovered = await unauthorizedHandler(path);
      if (recovered) {
        res = await execute(url.toString(), options);
      }
    }

    return await parseResponse<T>(res);
  } catch (err: unknown) {
    if (err instanceof ApiError) throw err;

    // Compare by name: a DOMException is not an `Error` instance in every
    // runtime (jsdom, for one).
    const errorName = (err as { name?: unknown } | null)?.name;

    // `AbortSignal.timeout` rejects with a DOMException named `TimeoutError`.
    if (errorName === "TimeoutError") {
      throw new ApiError({
        status: 0,
        code: "REQUEST_TIMEOUT",
        message: "Request timed out",
        details: null,
        isNetworkError: true,
      });
    }

    // Caller-initiated abort (e.g. component unmount) is not a timeout.
    if (errorName === "AbortError") {
      throw new ApiError({
        status: 0,
        code: "REQUEST_ABORTED",
        message: "Request was aborted",
        details: null,
        isNetworkError: false,
      });
    }

    // Network error
    throw new ApiError({
      status: 0,
      code: "NETWORK_ERROR",
      message: "Network error. Please check your connection.",
      details: err instanceof Error ? err.message : String(err),
      isNetworkError: true,
    });
  }
}
