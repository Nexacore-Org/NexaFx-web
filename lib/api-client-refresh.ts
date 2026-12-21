import { setUnauthorizedHandler } from "./api-client";

const SKIP_REFRESH_PATHS = ["/auth/refresh", "/auth/login"];

type ApiAuthConfig = {
  onRefresh: () => Promise<void>;
  onAuthFailure: () => void;
};

let apiAuthConfig: ApiAuthConfig | null = null;
let refreshInFlight: Promise<boolean> | null = null;

/**
 * Registers the auth callbacks used by the API client's 401 retry path.
 */
export function configureApiClient(config: ApiAuthConfig | null): void {
  apiAuthConfig = config;
  setUnauthorizedHandler(
    config
      ? (path) =>
          shouldSkipRefresh(path)
            ? Promise.resolve(false)
            : refreshAccessToken()
      : null,
  );
}

/**
 * Whether a request path should never trigger an automatic token refresh.
 * Auth endpoints that legitimately return 401 for bad credentials are
 * excluded so a failed login/refresh does not recurse or log the user out.
 */
export function shouldSkipRefresh(path: string): boolean {
  return SKIP_REFRESH_PATHS.some((skip) => path.includes(skip));
}

/**
 * Attempt to refresh the access token. Returns true when a new token was
 * obtained, false otherwise. On failure the auth-failure handler is invoked
 * so the app can log the user out.
 */
export async function refreshAccessToken(): Promise<boolean> {
  const config = apiAuthConfig;
  if (!config) return false;

  if (!refreshInFlight) {
    refreshInFlight = config
      .onRefresh()
      .then(
        () => true,
        () => {
          config.onAuthFailure();
          return false;
        },
      )
      .finally(() => {
        refreshInFlight = null;
      });
  }

  return refreshInFlight;
}
