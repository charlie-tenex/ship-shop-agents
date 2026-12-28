import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rankingCommand } from "./rank-products";

function fixture(t: import("node:test").TestContext) {
  const cwd = mkdtempSync(join(tmpdir(), "rank-"));
  t.after(() => rmSync(cwd, { recursive: true }));
  return {
    write(name: string, month: string, unitsSold?: number) {
      const meta = { from: month + "-01", to: month + "-28" };
      const data =
        unitsSold === undefined
          ? [{ id: month, items: [{ productId: "p", quantity: 1 }] }]
          : [
              {
                productId: "p",
                product: { name: "Bottle" },
                currency: "USD",
                unitsSold,
                revenue: 100,
              },
            ];
      writeFileSync(join(cwd, name + ".json"), JSON.stringify({ data, meta }));
    },
    run: () =>
      execFileSync("bash", ["-c", rankingCommand(false, true, false)], {
        cwd,
        encoding: "utf8",
        stdio: "pipe",
      }),
  };
}

test("return rates pair datasets by dates even when filenames sort in reverse", (t) => {
  const { write, run } = fixture(t);
  write("sales-a", "2026-11", 10);
  write("returns-b", "2026-11");
  write("sales-b", "2026-12", 20);
  write("returns-a", "2026-12");
  const output = run();
  assert.match(output, /2026-11-01[^]*?10\.00%/);
  assert.match(output, /2026-12-01[^]*?5\.00%/);
});

test("unmatched windows and conflicting same-period reads cannot produce a rate", (t) => {
  const { write, run } = fixture(t);
  write("sales-a", "2026-11", 10);
  write("returns-a", "2026-12");
  assert.throws(run);
  write("returns-a", "2026-11");
  write("sales-b", "2026-11", 20);
  assert.throws(run);
});

test("oversized rankings fail explicitly before the Sandbox output cap", (t) => {
  const { write, run } = fixture(t);
  for (let i = 1; i <= 36; i++) {
    const month = new Date(Date.UTC(2020, i, 1)).toISOString().slice(0, 7);
    write("sales-" + i, month, 10);
    write("returns-" + i, month);
  }
  assert.throws(run, /exceeds output limit/);
});
