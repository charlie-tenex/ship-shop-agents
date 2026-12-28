import { Sandbox, SandboxUserAlreadyExistsError } from "@vercel/sandbox";

import { readPreferences } from "./preferences";

const memoryPath = "/vercel/sandbox/preferences.json";
async function workspace() {
  return Sandbox.getOrCreate({
    name: "ship-shop-ops-" + (process.env.VERCEL_ENV ?? "development"),
    networkPolicy: "deny-all",
    persistent: true,
    timeout: 300_000,
  });
}

export async function openAnalysis(user: string) {
  "use step";
  const box = await workspace();
  try {
    await box.createUser(user);
  } catch (error) {
    if (!(error instanceof SandboxUserAlreadyExistsError)) throw error;
  }
  const file = await box.readFileToBuffer({ path: memoryPath });
  return readPreferences(file?.toString("utf8"));
}

export async function remember(note: {
  note: string;
  showInventoryIds?: boolean;
}) {
  "use step";
  const box = await workspace();
  // Read, deduplicate and replace under a file lock so concurrent turns don't lose notes.
  const result = await box.runCommand("python3", [
    "-c",
    `
import fcntl, json, os, sys
os.umask(0o077)
path, raw = sys.argv[1:]
note = json.loads(raw)
os.makedirs(os.path.dirname(path), mode=0o700, exist_ok=True)
with open(path + ".lock", "a") as lock:
    fcntl.flock(lock, fcntl.LOCK_EX)
    notes = json.load(open(path)) if os.path.exists(path) else []
    notes = [n for n in notes if n != note] + [note]
    with open(path + ".new", "w") as f:
        json.dump(notes[-20:], f, ensure_ascii=False)
    os.replace(path + ".new", path)
`,
    memoryPath,
    JSON.stringify(note),
  ]);
  if (result.exitCode !== 0) throw new Error("Preference could not be saved.");
  return { saved: true };
}

export async function saveDataset(user: string, path: string, result: unknown) {
  "use step";
  const box = await workspace();
  await box
    .asUser(user)
    .writeFiles([{ path, content: JSON.stringify(result) }]);
}

export async function compute(command: string, user: string) {
  "use step";
  const box = await workspace();
  const result = await box
    .asUser(user)
    .runCommand(
      "bash",
      [
        "-c",
        'set -eu; ulimit -f 16384; timeout 15s bash -c "$1" >output.log 2>&1 || { status=$?; head -c 6000 output.log; exit "$status"; }; head -c 6000 output.log',
        "analysis",
        command,
      ],
      { timeoutMs: 20_000 },
    );
  return {
    exitCode: result.exitCode,
    output: ((await result.stdout()) || (await result.stderr())).slice(0, 6000),
  };
}

export async function closeAnalysis(user: string) {
  "use step";
  const box = await workspace();
  // Only expire the temporary account created for this run. Preferences belong to the sandbox owner.
  if (!/^ops_[a-z0-9_]{1,26}$/.test(user))
    throw new Error("Invalid analysis identity");
  const result = await box.runCommand({
    cmd: "bash",
    args: [
      "-c",
      'if id "$1" >/dev/null 2>&1; then pkill -KILL -u "$1" || true; userdel -r "$1"; fi',
      "cleanup",
      user,
    ],
    sudo: true,
  });
  if (result.exitCode !== 0) throw new Error("Analysis cleanup failed.");
}
