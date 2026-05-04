#!/usr/bin/env node
// Cross-platform sidecar fetcher. Delegates to platform-specific scripts.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const isWin = process.platform === "win32";
const script = path.join(here, isWin ? "fetch-binaries.ps1" : "fetch-binaries.sh");
const cmd = isWin ? "powershell.exe" : "bash";
const args = isWin ? ["-ExecutionPolicy", "Bypass", "-File", script] : [script];

const r = spawnSync(cmd, args, { stdio: "inherit" });
process.exit(r.status ?? 1);
