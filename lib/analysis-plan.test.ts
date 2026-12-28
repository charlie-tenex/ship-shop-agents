import { test } from "node:test";
import assert from "node:assert/strict";
import { analysisPlan } from "./analysis-plan";

const question =
  "Join inventory with sales for Nov 28 to Dec 28 2026 in Python. Which low-stock product sold most units?";
const discovery = ["getAllCategories", "searchProducts", "getProductDetails"];
const inventory = {
  toolName: "getInventoryStock",
  output: { file: "inventory-1.json", rows: 0 },
};
const sales = {
  toolName: "getSalesAnalytics",
  output: { file: "sales-2.json", rows: 28 },
};

test("joins require both files from this turn before a calculation", () => {
  assert.deepEqual(analysisPlan(question, []), {
    activeTools: ["getInventoryStock", "getSalesAnalytics", ...discovery],
    toolChoice: "required",
  });
  assert.deepEqual(analysisPlan(question, [sales]).activeTools, [
    "getInventoryStock",
    ...discovery,
  ]);
  assert.deepEqual(analysisPlan(question, [inventory]).activeTools, [
    "getSalesAnalytics",
    ...discovery,
  ]);
  assert.deepEqual(analysisPlan(question, [inventory, sales]).toolChoice, {
    type: "tool",
    toolName: "bash",
  });
  assert.deepEqual(
    analysisPlan(question, [
      inventory,
      sales,
      { toolName: "bash", output: { exitCode: 0 } },
    ]),
    {},
  );
});

test("a failed read is not an empty dataset", () => {
  assert.equal(
    analysisPlan(question, [
      sales,
      { toolName: inventory.toolName, output: { error: "Unavailable" } },
    ]).toolChoice,
    "none",
  );
});

test("return rates require both returns and sales", () => {
  assert.deepEqual(analysisPlan("30-day return rates", [sales]).activeTools, [
    "getReturnsHistory",
    ...discovery,
  ]);
  assert.deepEqual(
    analysisPlan("low-stock best sellers and highest return rates", [sales])
      .activeTools,
    ["getInventoryStock", "getReturnsHistory", ...discovery],
  );
});

test("no shell on first step of other requests, and memory stays available", () => {
  const first = analysisPlan("Remember to display product IDs", []);
  assert.ok(first.activeTools?.some((name) => name === "remember"));
  assert.ok(!first.activeTools?.some((name) => String(name) === "bash"));
  assert.deepEqual(analysisPlan("List current stock", [inventory]), {});
});

test("memory and catalog remain available when the question mentions both inputs", () => {
  assert.ok(
    analysisPlan(
      "Remember to show return rates as percentages",
      [],
    ).activeTools?.some((n) => n === "remember"),
  );
  assert.ok(
    analysisPlan("Which low-stock bottles sell best?", []).activeTools?.some(
      (n) => n === "searchProducts",
    ),
  );
});

test("a terminal step error stops the query and command retries are bounded", () => {
  assert.equal(
    analysisPlan(question, [
      { toolName: "getInventoryStock", output: undefined },
    ]).toolChoice,
    "none",
  );
  const failure = { toolName: "bash", output: { exitCode: 1 } };
  assert.deepEqual(
    analysisPlan(question, [inventory, sales, failure]).toolChoice,
    { type: "tool", toolName: "bash" },
  );
  assert.equal(
    analysisPlan(question, [inventory, sales, failure, failure, failure])
      .toolChoice,
    "none",
  );
});
