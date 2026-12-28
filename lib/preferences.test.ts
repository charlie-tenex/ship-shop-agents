import assert from "node:assert/strict";
import { test } from "node:test";
import { inventoryIds, inventoryText, readPreferences } from "./preferences";

test("memory preserves the newest twenty complete escaped notes", () => {
  const notes = Array.from({ length: 21 }, (_, i) => i + '"'.repeat(345));
  assert.ok(JSON.stringify(notes).length > 8000);
  assert.deepEqual(readPreferences(JSON.stringify(notes)), notes.slice(1));
  assert.deepEqual(readPreferences(), []);
});

test("the latest applicable inventory preference wins", () => {
  const notes = [
    "Include product IDs alongside names in inventory reports",
    "Use USD",
  ];
  assert.equal(inventoryIds([]), false);
  assert.equal(inventoryIds(notes), true);
  assert.equal(
    inventoryIds([...notes, "Omit product IDs for inventory"]),
    false,
  );
});

test("inventory display adds missing IDs without duplicating existing ones", () => {
  const rows = [
    { name: "Pin", id: "pin_1" },
    { name: "Hoodie", id: "hoodie_2" },
  ];
  assert.equal(
    inventoryText("Pin — 92\nHoodie (hoodie_2) — 66", rows),
    "Pin (pin_1) — 92\nHoodie (hoodie_2) — 66",
  );
});

test("mixed instructions and unrelated joins do not override an explicit ID setting", () => {
  const setting = {
    note: "Include product IDs in inventory, not sales",
    showInventoryIds: true,
  };
  assert.equal(inventoryIds(["Use product IDs for inventory joins"]), false);
  assert.equal(
    inventoryIds(
      readPreferences(JSON.stringify([setting, { note: "Hide prices" }])),
    ),
    true,
  );
  assert.equal(
    inventoryIds([
      setting,
      { note: "Stop showing IDs", showInventoryIds: false },
    ]),
    false,
  );
});
