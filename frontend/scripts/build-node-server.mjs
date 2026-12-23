import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import {
  findActiveNodeServerProcesses,
  parsePosixNodeProcesses,
  parseWindowsNodeProcesses,
} from "./lib/build-safety.mjs";

const frontendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const serverEntry = path.join(frontendRoot, ".output", "server", "index.mjs");

function listNodeProcesses() {
  if (process.platform === "win32") {
    const command = [
      "$ErrorActionPreference = 'Stop'",
      "$rows = @(Get-CimInstance -ClassName Win32_Process -Filter \"Name = 'node.exe'\" | ForEach-Object {",
      "  [pscustomobject]@{ ProcessId = $_.ProcessId; Name = $_.Name; CommandLine = $_.CommandLine }",
      "})",
      "if ($rows.Count -eq 0) { '[]' } else { ConvertTo-Json -InputObject $rows -Depth 3 -Compress }",
    ].join("; ");
    const raw = execFileSync(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", command],
      {
        cwd: frontendRoot,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    return parseWindowsNodeProcesses(raw);
  }

  const raw = execFileSync("ps", ["-eo", "pid=,comm=,args="], {
    cwd: frontendRoot,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return parsePosixNodeProcesses(raw);
}

let activeServers;
try {
  activeServers = findActiveNodeServerProcesses(listNodeProcesses(), serverEntry);
} catch (error) {
  console.error("Cannot verify whether the Node SSR output is in use; refusing to build.");
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(2);
}

if (activeServers.length > 0) {
  const pids = activeServers
    .map(({ pid }) => pid)
    .filter(Number.isFinite)
    .join(", ");
  console.error(
    `Refusing to replace ${path.relative(frontendRoot, serverEntry)} while a Node SSR process is using it${pids ? ` (PID ${pids})` : ""}.`,
  );
  console.error(
    "Use a separate versioned output directory or wait until the owner-managed SSR process is no longer using this artifact.",
  );
  process.exit(2);
}

if (process.argv.includes("--preflight-only")) {
  console.log("No active Node SSR process references the current .output server entry.");
  process.exit(0);
}

const viteCli = path.join(frontendRoot, "node_modules", "vite", "bin", "vite.js");
const buildArgs = [viteCli, "build", ...process.argv.slice(2)];
const result = spawnSync(process.execPath, buildArgs, {
  cwd: frontendRoot,
  env: { ...process.env, NITRO_PRESET: "node-server" },
  stdio: "inherit",
});

if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
