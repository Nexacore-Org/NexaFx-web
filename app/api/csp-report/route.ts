/**
 * Receives Content-Security-Policy violation reports.
 *
 * Accepts both the legacy `report-uri` format (`application/csp-report`,
 * `{ "csp-report": {...} }`) and the Reporting API format
 * (`application/reports+json`, `[{ type: "csp-violation", body: {...} }]`).
 * Reports are logged as a compact summary; query strings and fragments are
 * stripped from URLs so tokens never land in logs.
 */

export const MAX_REPORT_BYTES = 16 * 1024;
const MAX_REPORTS_PER_REQUEST = 20;

export interface CspViolationSummary {
  documentUri: string | null;
  blockedUri: string | null;
  violatedDirective: string | null;
  effectiveDirective: string | null;
  disposition: string | null;
  sourceFile: string | null;
  lineNumber: number | null;
}

type RawReport = Record<string, unknown>;

function str(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value.slice(0, 512) : null;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Drops query string and fragment; keeps keywords like `inline` / `eval`. */
export function scrubUri(value: unknown): string | null {
  const raw = str(value);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return `${url.origin}${url.pathname}`;
  } catch {
    return raw.split(/[?#]/)[0];
  }
}

function summarise(report: RawReport): CspViolationSummary {
  const pick = (...keys: string[]) => {
    for (const key of keys) if (report[key] !== undefined) return report[key];
    return undefined;
  };
  return {
    documentUri: scrubUri(pick("document-uri", "documentURL")),
    blockedUri: scrubUri(pick("blocked-uri", "blockedURL")),
    violatedDirective: str(pick("violated-directive")),
    effectiveDirective: str(pick("effective-directive", "effectiveDirective")),
    disposition: str(pick("disposition")),
    sourceFile: scrubUri(pick("source-file", "sourceFile")),
    lineNumber: num(pick("line-number", "lineNumber")),
  };
}

/** Normalises either report format into violation summaries. */
export function parseCspReports(payload: unknown): CspViolationSummary[] {
  if (Array.isArray(payload)) {
    return payload
      .slice(0, MAX_REPORTS_PER_REQUEST)
      .filter(
        (entry): entry is { type?: unknown; body: RawReport } =>
          typeof entry === "object" &&
          entry !== null &&
          typeof (entry as { body?: unknown }).body === "object" &&
          (entry as { body?: unknown }).body !== null &&
          ((entry as { type?: unknown }).type === undefined ||
            (entry as { type?: unknown }).type === "csp-violation"),
      )
      .map((entry) => summarise(entry.body));
  }

  if (typeof payload === "object" && payload !== null) {
    const legacy = (payload as { "csp-report"?: unknown })["csp-report"];
    if (typeof legacy === "object" && legacy !== null) {
      return [summarise(legacy as RawReport)];
    }
  }

  return [];
}

function noContent(status = 204) {
  return new Response(null, { status });
}

export async function POST(request: Request) {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > MAX_REPORT_BYTES) return noContent(413);

  let text: string;
  try {
    text = await request.text();
  } catch {
    return noContent(400);
  }
  if (text.length > MAX_REPORT_BYTES) return noContent(413);

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return noContent(400);
  }

  const reports = parseCspReports(payload);
  if (reports.length === 0) return noContent(400);

  for (const report of reports) {
    console.warn("[csp-report]", JSON.stringify(report));
  }

  return noContent(204);
}
