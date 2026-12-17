import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// #1374: Vitest globals are off (vitest.config.mts), so RTL cannot register its own
// auto-cleanup; unmount rendered trees after every test so DOM never leaks between tests.
afterEach(() => {
  cleanup();
});
