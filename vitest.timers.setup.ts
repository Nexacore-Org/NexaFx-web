import { afterEach, vi } from "vitest";

/**
 * #1379: timers left pending by a test fire after jsdom is torn down and
 * surface as unhandled "window is not defined" errors. Drop them and restore
 * real timers after every test.
 */
afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
});
