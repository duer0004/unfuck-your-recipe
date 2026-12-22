import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
      // The real package throws outside of a React server bundle.
      "server-only": new URL("./tests/server-only.ts", import.meta.url)
        .pathname,
    },
  },
});
