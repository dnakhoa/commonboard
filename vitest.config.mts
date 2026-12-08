import { defineConfig } from "vitest/config";

// Two projects:
// - unit: pure modules, no network. `npm test` (the pre-push hook runs this).
// - db: service functions run as seeded people against local Supabase. `npm run test:db`.
// One file: `npx vitest run <path>` (the file's name picks its project).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  // Never load .env files: .env.local may hold a hosted project's keys. The database tests take
  // their URL and keys from `supabase status` only (test/db/global-setup.ts).
  envDir: false,
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts", "src/**/*.test.tsx", "test/**/*.test.ts"],
          exclude: ["**/*.db.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "db",
          include: ["src/**/*.db.test.ts"],
          environment: "node",
          globalSetup: ["test/db/global-setup.ts"],
          testTimeout: 20_000,
          hookTimeout: 20_000,
        },
      },
    ],
  },
});
