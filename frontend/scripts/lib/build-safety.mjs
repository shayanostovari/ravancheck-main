import path from "node:path";

function normalized(value) {
  return String(value ?? "")
    .replaceAll("\\", "/")
    .toLowerCase();
}

export function isNodeServerProcess(processInfo, serverEntry) {
  const name = path.basename(String(processInfo?.name ?? "")).toLowerCase();
  if (name !== "node" && name !== "node.exe") return false;

  const commandLine = normalized(processInfo?.commandLine);
  const absoluteEntry = normalized(path.resolve(serverEntry));
  if (commandLine.includes(absoluteEntry)) return true;

  return /(?:^|[\s"'=])(?:\.\/)?(?:frontend\/)?\.output\/server\/index\.mjs(?=$|[\s"'?])/i.test(
    commandLine,
  );
}

export function parseWindowsNodeProcesses(raw) {
  const output = String(raw ?? "").trim();
  if (!output || output === "[]") return [];

  const decoded = JSON.parse(output);
  const rows = Array.isArray(decoded) ? decoded : [decoded];
  return rows.map((row) => ({
    pid: Number(row.ProcessId ?? row.pid),
    name: String(row.Name ?? row.name ?? ""),
    commandLine: String(row.CommandLine ?? row.commandLine ?? ""),
  }));
}

export function parsePosixNodeProcesses(raw) {
  return String(raw ?? "")
    .split(/\r?\n/)
    .map((line) => line.match(/^\s*(\d+)\s+(\S+)\s+(.*)$/))
    .filter(Boolean)
    .map(([, pid, name, commandLine]) => ({ pid: Number(pid), name, commandLine }));
}

export function findActiveNodeServerProcesses(processes, serverEntry) {
  return processes.filter((processInfo) => isNodeServerProcess(processInfo, serverEntry));
}
