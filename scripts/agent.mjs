#!/usr/bin/env node
// Runs CommonBoard's command-line agent (src/mcp/cli.ts) from any folder. An agent such as
// Claude Code starts this file; `npm run agent -- login` signs in first.

import { fileURLToPath } from "node:url";
import { tsImport } from "tsx/esm/api";

const [node, minor] = process.versions.node.split(".").map(Number);
if (node < 22 || (node === 22 && minor < 12)) {
  console.error(`CommonBoard needs Node.js 22.12 or later; this is ${process.versions.node}.`);
  process.exit(1);
}

process.env.COMMONBOARD_LAUNCHER = fileURLToPath(import.meta.url);

try {
  const { main } = await tsImport("../src/mcp/cli.ts", {
    parentURL: import.meta.url,
    // The app's own settings, wherever this was started from: they hold the "@/" paths.
    tsconfig: fileURLToPath(new URL("../tsconfig.json", import.meta.url)),
  });
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
