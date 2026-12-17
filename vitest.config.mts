import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  esbuild: { jsx: "automatic" },
  resolve: { alias: { "@": path.resolve(__dirname) } },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts", "./vitest.timers.setup.ts"],
    include: ["**/*.test.{ts,tsx}", "__tests__/**/*.vitest.mjs"],
    exclude: ["node_modules/**", ".next/**"],
    // Explicit: import describe/it/vi from "vitest"; cleanup lives in vitest.setup.ts.
    globals: false,
  },
});
