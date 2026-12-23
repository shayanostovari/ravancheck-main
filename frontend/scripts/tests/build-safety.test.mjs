import assert from "node:assert/strict";
import test from "node:test";

import {
  findActiveNodeServerProcesses,
  isNodeServerProcess,
  parsePosixNodeProcesses,
  parseWindowsNodeProcesses,
} from "../lib/build-safety.mjs";

const windowsServerEntry = "D:\\RavanCheck\\frontend\\.output\\server\\index.mjs";

test("matches a Windows Node process using the exact SSR artifact", () => {
  assert.equal(
    isNodeServerProcess(
      {
        name: "node.exe",
        commandLine: `\"C:\\Program Files\\nodejs\\node.exe\" ${windowsServerEntry}`,
      },
      windowsServerEntry,
    ),
    true,
  );
});

test("matches relative SSR entry commands on Windows and POSIX", () => {
  assert.equal(
    isNodeServerProcess(
      { name: "node.exe", commandLine: "node .\\.output\\server\\index.mjs" },
      windowsServerEntry,
    ),
    true,
  );
  assert.equal(
    isNodeServerProcess(
      { name: "node", commandLine: "node ./.output/server/index.mjs" },
      "/workspace/frontend/.output/server/index.mjs",
    ),
    true,
  );
});

test("ignores non-Node processes and unrelated Node commands", () => {
  assert.equal(
    isNodeServerProcess(
      { name: "python.exe", commandLine: windowsServerEntry },
      windowsServerEntry,
    ),
    false,
  );
  assert.equal(
    isNodeServerProcess(
      { name: "node.exe", commandLine: "node vite dev --host 127.0.0.1" },
      windowsServerEntry,
    ),
    false,
  );
  assert.equal(
    isNodeServerProcess(
      { name: "node", commandLine: "node /other/app/.output/server/index.mjs" },
      "/workspace/frontend/.output/server/index.mjs",
    ),
    false,
  );
});

test("parses Windows CIM process rows as an array", () => {
  const rows = parseWindowsNodeProcesses(
    JSON.stringify({
      ProcessId: 18468,
      Name: "node.exe",
      CommandLine: "node .output/server/index.mjs",
    }),
  );
  assert.deepEqual(rows, [
    { pid: 18468, name: "node.exe", commandLine: "node .output/server/index.mjs" },
  ]);
});

test("parses POSIX process rows and finds only the active SSR process", () => {
  const rows = parsePosixNodeProcesses(
    " 18468 node node .output/server/index.mjs\n 9548 node node proxy.mjs\n 16480 python python manage.py runserver",
  );
  const active = findActiveNodeServerProcesses(
    rows,
    "/workspace/frontend/.output/server/index.mjs",
  );
  assert.deepEqual(
    active.map(({ pid }) => pid),
    [18468],
  );
});
