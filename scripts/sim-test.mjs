import { build } from "esbuild";
import { execFileSync } from "node:child_process";
await build({ entryPoints: ["test/sim-run.ts"], bundle: true, platform: "node", format: "esm", outfile: "node_modules/.cache/sim-run.mjs", logLevel: "error" });
execFileSync("node", ["node_modules/.cache/sim-run.mjs"], { stdio: "inherit" });
