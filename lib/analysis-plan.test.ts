import { test } from "node:test";
import assert from "node:assert/strict";
import { analysisPlan, rateQuestion, rateFilters } from "./analysis-plan";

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
    toolName: "rankProducts",
  });
  assert.deepEqual(
    analysisPlan(question, [
      inventory,
      sales,
      { toolName: "rankProducts", output: { exitCode: 0 } },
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

test("a terminal step error stops the query and a failed report cannot unlock shell access", () => {
  assert.equal(
    analysisPlan(question, [
      { toolName: "getInventoryStock", output: undefined },
    ]).toolChoice,
    "none",
  );
  const failure = { toolName: "rankProducts", output: { exitCode: 1 } };
  assert.equal(
    analysisPlan(question, [inventory, sales, failure]).toolChoice,
    "none",
  );
});

test("return rates use all decisions and statuses unless explicitly filtered", () => {
  const input = {
    from: "2026-11-28",
    to: "2026-12-28",
    decision: "approved",
    status: "completed",
    limit: 8,
  };
  assert.deepEqual(
    rateFilters("highest product return rates, all decisions", input),
    { from: input.from, to: input.to, limit: 500 },
  );
  assert.deepEqual(rateFilters("approved completed return rates", input), {
    ...input,
    limit: 500,
  });
  assert.deepEqual(rateFilters("latest returns", input), input);
});

test("follow-ups retain only relevant return filters and respect overrides", () => {
  const history = ["Approved completed return rates for December"];
  for (const next of ["Same return rates for November", "Same for November"]) {
    const query = rateQuestion(next, history);
    assert.deepEqual(rateFilters(query, {}), {
      decision: "approved",
      status: "completed",
      limit: 500,
    });
    assert.deepEqual(
      rateFilters(
        rateQuestion("Same return rates, rejected instead", [...history, next]),
        {},
      ),
      { decision: "rejected", status: "completed", limit: 500 },
    );
  }
  for (const next of [
    "Same return rates, all decisions and all statuses",
    "Return rates for October",
  ]) {
    assert.deepEqual(
      rateFilters(rateQuestion(next, history), {
        decision: "approved",
        status: "completed",
      }),
      { limit: 500 },
    );
  }
  assert.deepEqual(
    rateFilters(
      rateQuestion("What about return rates for November?", [
        "Pending tickets",
      ]),
      { status: "pending" },
    ),
    { limit: 500 },
  );
  assert.equal(
    rateFilters("Compare approved and rejected return rates", {
      decision: "rejected",
    }).decision,
    "rejected",
  );
});
