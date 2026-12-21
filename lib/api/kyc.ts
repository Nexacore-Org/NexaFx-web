import { apiRequest, ApiError } from "../api-client";

/**
 * NOTE: the backend KYC contract is NOT confirmed. The app has no reachable
 * backend, so the shapes below are documented assumptions kept in this
 * module. Every field is normalised at the read boundary with `??`, so a
 * partial response renders a correct-but-partial page instead of crashing.
 *
 * Nothing in this module or its callers puts a BVN or NIN into a URL, into
 * storage, or into a log. Identity numbers travel in a POST body only.
 */

export type KycStatus = "not_started" | "pending" | "approved" | "rejected";

export const KYC_STATUSES: KycStatus[] = [
  "not_started",
  "pending",
  "approved",
  "rejected",
];

export interface KycTierLimits {
  /** Per-transaction ceiling in the account's base currency, if provided. */
  perTransaction?: number;
  perDay?: number;
  perMonth?: number;
}

export interface KycTier {
  id: string;
  label: string;
  /** Null when the API does not publish limits for this tier. */
  limits: KycTierLimits | null;
}

export interface KycStatusResponse {
  status: KycStatus;
  /** Present when `status` is `rejected`; shown to the user verbatim. */
  rejectionReason: string | null;
  /** True when the API has published limits; the table is hidden if false. */
  limitsAvailable: boolean;
  /** ISO-4217 currency code for tier limits (e.g. "NGN", "USD"), or null if omitted. */
  currency: string | null;
  /** ID of the user's current tier, or null if the API does not return one. */
  currentTier: string | null;
  tiers: KycTier[];
  /** Null unless a verification method is currently required. */
  requiredMethod: "bvn" | "nin" | "document" | null;
}

export interface KycDocumentUpload {
  kind: "identity" | "selfie" | "proof_of_address";
  file: File;
  signal?: AbortSignal;
}

/** Progress 0-100, or null when the request has no readable stream. */
export type UploadProgress = (percent: number | null) => void;

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function currencyCode(value: unknown): string | null {
  const raw = str(value)?.trim().toUpperCase();
  return raw && /^[A-Z]{3}\$/.test(raw) ? raw : null;
}

export function normaliseKycStatus(raw: unknown): KycStatusResponse {
  const empty: KycStatusResponse = {
    status: "not_started",
    rejectionReason: null,
    limitsAvailable: false,
    currency: null,
    currentTier: null,
    tiers: [],
    requiredMethod: null,
  };

  if (!raw || typeof raw !== "object") return empty;
  const data = raw as Record<string, unknown>;

  const status = KYC_STATUSES.includes(data.status as KycStatus)
    ? (data.status as KycStatus)
    : "not_started";

  const rawTiers = Array.isArray(data.tiers) ? data.tiers : [];
  const tiers: KycTier[] = rawTiers.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const tier = entry as Record<string, unknown>;
    const id = str(tier.id);
    if (!id) return [];

    // Limits are only rendered when the API actually sent numbers; nothing is
    // inferred or invented.
    const perTransaction = num(tier.perTransaction ?? tier.per_transaction);
    const perDay = num(tier.perDay ?? tier.per_day);
    const perMonth = num(tier.perMonth ?? tier.per_month);
    const hasAny = [perTransaction, perDay, perMonth].some(
      (v) => v !== undefined,
    );

    return [
      {
        id,
        label: str(tier.label) ?? id,
        limits: hasAny ? { perTransaction, perDay, perMonth } : null,
      },
    ];
  });

  const requiredMethodRaw = data.requiredMethod ?? data.required_method;
  const requiredMethod = ["bvn", "nin", "document"].includes(
    requiredMethodRaw as string,
  )
    ? (requiredMethodRaw as KycStatusResponse["requiredMethod"])
    : null;

  const currency = currencyCode(
    data.currency ?? data.baseCurrency ?? data.base_currency ?? data.accountCurrency,
  );
  const currentTier = str(data.currentTier ?? data.current_tier ?? data.tier);

  return {
    status,
    rejectionReason:
      status === "rejected"
        ? str(data.rejectionReason ?? data.rejection_reason)
        : null,
    limitsAvailable: (data.limitsAvailable ?? data.limits_available) === true,
    currency,
    currentTier,
    tiers,
    requiredMethod,
  };
}

export async function fetchKycStatus(): Promise<KycStatusResponse> {
  const data = await apiRequest<unknown>("/api/kyc/status");
  return normaliseKycStatus(data);
}

export async function submitBvn(bvn: string): Promise<KycStatusResponse> {
  try {
    const data = await apiRequest<unknown>("/api/kyc/bvn", {
      method: "POST",
      body: { bvn },
    });
    return normaliseKycStatus(data);
  } catch (err) {
    throw mapIdentityError(err);
  }
}

export async function submitNin(nin: string): Promise<KycStatusResponse> {
  try {
    const data = await apiRequest<unknown>("/api/kyc/nin", {
      method: "POST",
      body: { nin },
    });
    return normaliseKycStatus(data);
  } catch (err) {
    throw mapIdentityError(err);
  }
}

/**
 * Failure modes for identity-number verification that need specific user
 * guidance, rather than a generic "something went wrong".
 */
export type IdentityErrorReason =
  | "mismatch"
  | "provider_unavailable"
  | "already_verified"
  | "rejected"
  | "unknown";

export class IdentityVerificationError extends Error {
  reason: IdentityErrorReason;

  constructor(reason: IdentityErrorReason, message: string) {
    super(message);
    this.name = "IdentityVerificationError";
    this.reason = reason;
  }
}

/**
 * True when the user should be offered the document-upload fallback. Provider
 * outages and outright rejections both fall back, because the user still has
 * a route to verification either way.
 */
export function offersDocumentFallback(err: unknown): boolean {
  return (
    err instanceof IdentityVerificationError &&
    (err.reason === "provider_unavailable" || err.reason === "rejected")
  );
}

/**
 * Map backend failures onto specific guidance. The number itself is never
 * echoed back or included in any message.
 */
function mapIdentityError(err: unknown): never {
  if (err instanceof ApiError) {
    const code = err.code ?? "";

    if (code === "IDENTITY_MISMATCH" || err.status === 422) {
      throw new IdentityVerificationError(
        "mismatch",
        "The name or date of birth on this record does not match your NexaFx account.",
      );
    }
    if (
      code === "PROVIDER_UNAVAILABLE" ||
      code === "SERVICE_UNAVAILABLE" ||
      err.status === 502 ||
      err.status === 503 ||
      err.status === 504
    ) {
      throw new IdentityVerificationError(
        "provider_unavailable",
        "Our verification provider is unavailable right now.",
      );
    }
    if (code === "ALREADY_VERIFIED" || err.status === 409) {
      throw new IdentityVerificationError(
        "already_verified",
        "This identity number has already been used to verify an account.",
      );
    }
    if (err.status === 400 || err.status === 403) {
      throw new IdentityVerificationError(
        "rejected",
        "That identity number could not be verified.",
      );
    }
  }

  throw new IdentityVerificationError(
    "unknown",
    "We could not verify your identity at this time. Please try again.",
  );
}

export interface UploadKycDocumentResult {
  id: string;
}

export class KycUploadError extends Error {
  code: string | null;
  status: number | null;

  constructor(
    message: string,
    opts?: { code?: string | null; status?: number | null },
  ) {
    super(message);
    this.name = "KycUploadError";
    this.code = opts?.code ?? null;
    this.status = opts?.status ?? null;
  }
}

function mapUploadError(status: number, body: unknown): KycUploadError {
  const data =
    body && typeof body === "object" ? (body as Record<string, unknown>) : null;
  const code = typeof data?.code === "string" ? data.code : null;
  const serverMessage =
    typeof data?.message === "string"
      ? data.message
      : typeof data?.error === "string"
        ? data.error
        : null;

  if (status === 413) {
    return new KycUploadError(
      serverMessage ?? "This file is too large to upload.",
      { code: code ?? "FILE_TOO_LARGE", status },
    );
  }
  if (status === 415 || code === "UNSUPPORTED_FILE_TYPE") {
    return new KycUploadError(
      serverMessage ?? "This file type is not supported.",
      { code: code ?? "UNSUPPORTED_FILE_TYPE", status },
    );
  }
  if (status === 400) {
    return new KycUploadError(
      serverMessage ?? "The upload request was invalid. Please check the file and try again.",
      { code, status },
    );
  }
  if (status === 401 || status === 403) {
    return new KycUploadError(
      serverMessage ?? "You are not authorized to upload this document.",
      { code, status },
    );
  }
  return new KycUploadError(
    serverMessage ?? "We could not upload your document. Please try again.",
    { code, status },
  );
}

export interface UploadKycDocumentOptions extends KycDocumentUpload {
  onProgress?: (percent: number) => void;
  timeoutMs?: number;
}

/**
 * Upload a KYC document to the same /api/kyc/* base as other KYC calls.
 * Reports real upload progress when `onProgress` is provided. Combines the
 * caller signal with a timeout so stalled uploads fail with a clear error.
 */
export async function uploadKycDocument({
  kind,
  file,
  signal,
  onProgress,
  timeoutMs = 60000,
}: UploadKycDocumentOptions): Promise<UploadKycDocumentResult> {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("kind", kind);

  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const combinedSignal = signal
    ? AbortSignal.any([signal, timeoutSignal])
    : timeoutSignal;

  return await new Promise<UploadKycDocumentResult>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/kyc/upload");
    xhr.responseType = "text";

    const onAbort = () => {
      xhr.abort();
    };
    combinedSignal.addEventListener("abort", onAbort, { once: true });

    xhr.upload.onprogress = (event) => {
      if (!onProgress) return;
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };

    xhr.onerror = () => {
      combinedSignal.removeEventListener("abort", onAbort);
      reject(
        new KycUploadError(
          "Network error while uploading. Please check your connection and try again.",
          { code: "NETWORK_ERROR" },
        ),
      );
    };

    xhr.onabort = () => {
      combinedSignal.removeEventListener("abort", onAbort);
      if (signal?.aborted) {
        reject(new KycUploadError("Upload was cancelled.", { code: "UPLOAD_CANCELLED" }));
      } else {
        reject(new KycUploadError("The upload timed out. Please try again.", { code: "UPLOAD_TIMEOUT" }));
      }
    };

    xhr.onload = () => {
      combinedSignal.removeEventListener("abort", onAbort);
      const raw = xhr.responseText ?? "";
      let body: unknown = null;
      if (raw.length > 0) {
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw;
        }
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(mapUploadError(xhr.status, body));
        return;
      }

      const data =
        body && typeof body === "object" ? (body as Record<string, unknown>) : null;
      const id =
        typeof data?.id === "string"
          ? data.id
          : typeof data?.documentId === "string"
            ? data.documentId
            : null;
      if (!id) {
        reject(
          new KycUploadError(
            "The server did not return a document ID. Please try again.",
            { code: "MISSING_DOCUMENT_ID", status: xhr.status },
          ),
        );
        return;
      }

      onProgress?.(100);
      resolve({ id });
    };

    xhr.send(formData);
  });
}

export async function submitKycDocuments(payload: {
  documentIds: string[];
}): Promise<KycStatusResponse> {
  if (payload.documentIds.some((id) => !id)) {
    throw new KycUploadError(
      "A document upload is missing an ID. Please re-upload the documents.",
      { code: "MISSING_DOCUMENT_ID" },
    );
  }
  const data = await apiRequest<unknown>("/api/kyc/submit", {
    method: "POST",
    body: { documentIds: payload.documentIds },
  });
  return normaliseKycStatus(data);
}
