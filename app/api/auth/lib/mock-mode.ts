/**
 * Whether route handlers may serve their E2E stubs. This is the only place
 * that decides it, so a stub cannot be exposed by one route's own variant.
 */
export function isMockMode(): boolean {
  return process.env.E2E_MOCK === "1" || process.env.NODE_ENV === "test";
}
