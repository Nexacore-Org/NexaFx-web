import "server-only";

/**
 * Returns the server-side auth backend base URL without a trailing slash.
 *
 * Returns null when the variable is unset so callers can fail clearly instead
 * of forwarding session cookies to a placeholder host.
 */
export function getAuthApiUrl(): string | null {
  const value = process.env.AUTH_API_URL?.trim();
  if (!value) return null;
  return value.replace(/\/+$/, "");
}
