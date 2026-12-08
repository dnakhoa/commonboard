// Runs on `npm install` (the `prepare` script): points git at the hooks committed in .githooks.
// Does nothing outside a git checkout or in CI.
import { execFileSync } from "node:child_process";

if (process.env.CI) process.exit(0);

try {
  execFileSync("git", ["rev-parse", "--is-inside-work-tree"], { stdio: "ignore" });
} catch {
  process.exit(0);
}

execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "inherit" });
