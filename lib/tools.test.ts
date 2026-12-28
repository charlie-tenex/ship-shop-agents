import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { adminReadTools, catalogTools } from "./tools";

const options = { toolCallId: "test", messages: [], context: {} };
const ok = (data: unknown, meta?: unknown) =>
  Response.json({ success: true, data, meta });
const missing = () =>
  Response.json(
    {
      success: false,
      error: { message: "private detail" },
    },
    { status: 404 },
  );

test("catalog exposes only public reads", () => {
  assert.deepEqual(Object.keys(catalogTools).sort(), [
    "getAllCategories",
    "getProductDetails",
    "searchProducts",
  ]);
});

test("tool schemas reject invalid filters and accept an unfiltered catalog", () => {
  const parse = (name: keyof typeof adminReadTools, value: unknown) =>
    (adminReadTools[name].inputSchema as z.ZodType).safeParse(value).success;
  assert.ok(parse("searchProducts", {}));
  assert.ok(!parse("getProductDetails", { idOrSlug: ".." }));
  assert.ok(!parse("getInventoryStock", { page: 0 }));
  assert.ok(!parse("getInventoryStock", { limit: 201 }));
  assert.ok(!parse("getSupportTickets", { priority: "unknown" }));
  assert.ok(!parse("getReturnsHistory", { limit: 501 }));
  assert.ok(!parse("getSalesAnalytics", { from: "2026-02-30" }));
  assert.ok(
    !parse("getSalesAnalytics", { from: "2026-02-01", to: "2026-01-01" }),
  );
});

test("inventory preserves false filters, pagination and empty results", async (t) => {
  const meta = { page: 2, total: 1 };
  const fetch = t.mock.method(globalThis, "fetch", async () => ok([], meta));
  const result = await adminReadTools.getInventoryStock.execute!(
    { inStock: false, lowStock: false, page: 2, productIds: ["a", "b"] },
    options,
  );
  const url = new URL(String(fetch.mock.calls[0].arguments[0]));
  assert.equal(url.searchParams.get("inStock"), "false");
  assert.equal(url.searchParams.get("lowStock"), "false");
  assert.equal(url.searchParams.get("page"), "2");
  assert.equal(url.searchParams.get("productIds"), "a,b");
  assert.deepEqual(result, { data: [], meta });
});

test("return records retain order and refund facts without callback URLs", async (t) => {
  const record = { order: { id: "abc" }, refundAmount: 1250 };
  t.mock.method(globalThis, "fetch", async () =>
    ok([{ ...record, callback: "private" }], { total: 1 }),
  );
  assert.deepEqual(
    await adminReadTools.getReturnsHistory.execute!({}, options),
    { data: [record], meta: { total: 1 } },
  );
});

test("missing stock does not hide the product", async (t) => {
  const product = { id: "abc", price: 1200 };
  t.mock.method(globalThis, "fetch", async (url: string) =>
    url.includes("/stock") ? missing() : ok(product),
  );
  assert.deepEqual(
    await catalogTools.getProductDetails.execute!({ idOrSlug: "abc" }, options),
    { product, stock: { error: "Current stock is unavailable." } },
  );
});

test("missing product does not reveal the upstream error", async (t) => {
  t.mock.method(globalThis, "fetch", async () => missing());
  assert.deepEqual(
    await catalogTools.getProductDetails.execute!({ idOrSlug: "abc" }, options),
    { error: "No matching record found." },
  );
});

test("catalog search forwards category and search terms with a bounded default", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => ok([]));
  const result = await catalogTools.searchProducts.execute!(
    { search: "blue cup", category: "seasonal" },
    options,
  );
  const { searchParams } = new URL(String(fetch.mock.calls[0].arguments[0]));
  assert.equal(searchParams.get("search"), "blue cup");
  assert.equal(searchParams.get("category"), "seasonal");
  assert.equal(searchParams.get("limit"), "10");
  assert.deepEqual(result, []);
});

test("service failures do not pass upstream messages to the caller", async (t) => {
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async () =>
    Response.json(
      {
        success: false,
        error: { message: "private detail" },
      },
      { status: 503 },
    ),
  );
  await assert.rejects(
    async () => catalogTools.getAllCategories.execute!({}, options),
    { message: "Store lookup failed. Please try again." },
  );
});

test("support rows omit customer email before sampling or writing datasets", async (t) => {
  const ticket = { id: "case1", priority: "urgent", status: "open" };
  t.mock.method(globalThis, "fetch", async () =>
    ok([{ ...ticket, customerEmail: "test@example.org" }], { count: 1 }),
  );
  assert.deepEqual(
    await adminReadTools.getSupportTickets.execute!({}, options),
    { data: [ticket], meta: { count: 1 } },
  );
});
