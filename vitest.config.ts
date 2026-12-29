import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@": path("./src"), "server-only": path("./tests/empty.ts") } },
  test: {
    include: ["tests/**/*.test.{ts,tsx}"],
    env: {
      DATABASE_PATH: ":memory:",
      APP_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-tests",
      STRIPE_SECRET_KEY: "sk_test_not_a_real_key",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    },
  },
});
