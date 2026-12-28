import assert from "node:assert/strict";
import { test } from "node:test";
import { createSession, signToken, verifyToken } from "./admin-auth";
import { chatHistory, hasFinalAnswer } from "./chat-context";
import type { UIMessage } from "ai";
import { shoppingTools } from "./agent";
import { adminReadTools } from "./tools";

test("shop and staff tools have separate capabilities", () => {
  assert.deepEqual(Object.keys(shoppingTools).sort(), [
    "getAllCategories",
    "getProductDetails",
    "returnOrder",
    "searchProducts",
  ]);
  assert.ok(!("returnOrder" in adminReadTools));
});

test("session and stream tokens are scoped and expire", (t) => {
  process.env.SESSION_SECRET = "temporary-test-secret";
  process.env.ADMIN_PASSWORD = "test-only";
  t.mock.timers.enable({ apis: ["Date"], now: 10_000 });
  assert.equal(createSession("wrong"), undefined);
  const token = createSession("test-only")!;
  assert.ok(verifyToken("admin", token));
  assert.equal(verifyToken("admin", "test-only"), undefined);
  const signed = signToken("staff:first", "run");
  assert.equal(verifyToken("staff:first", signed), "run");
  assert.equal(verifyToken("shop", signed), undefined);
  assert.equal(verifyToken("staff:second", signed), undefined);
  assert.equal(verifyToken("staff:first", signed + "x"), undefined);
  t.mock.timers.tick(86400001);
  assert.equal(verifyToken("admin", token), undefined);
  assert.equal(verifyToken("staff:first", signed), undefined);
});

test("unconfigured admin login fails closed", () => {
  delete process.env.ADMIN_PASSWORD;
  assert.equal(createSession(""), undefined);
  delete process.env.SESSION_SECRET;
  assert.equal(verifyToken("shop", "fake"), undefined);
});

test("request size accounts for JSON escaping without cutting the last user message", () => {
  const messages: UIMessage[] = Array.from({ length: 30 }, (_, i) => ({
    id: String(i),
    role: i % 2 ? "user" : "assistant",
    parts: [{ type: "text", text: '"'.repeat(4000) + i }],
  }));
  const recent = chatHistory(messages);
  assert.ok(JSON.stringify({ messages: recent }).length <= 100000);
  assert.equal(recent.at(-1)?.content, '"'.repeat(4000) + "29");
});

test("follow-up context retains catalog IDs without resending entire products", () => {
  const messages: UIMessage[] = [
    {
      role: "assistant",
      id: "a",
      parts: [
        {
          type: "tool-searchProducts",
          state: "output-available",
          toolCallId: "a",
          input: {},
          output: [{ id: "item_1", name: "Example", description: "omit" }],
        },
      ],
    },
  ];
  assert.deepEqual(chatHistory(messages), [
    { role: "assistant", content: "item_1 Example" },
  ]);
});

test("return lookup rejects in-flight and cancelled orders and removes personal data", async (t) => {
  const { lookupOrder } = await import("./workflows/return-flow");
  let status = "paid";
  const items = [{ productId: "test", quantity: 1, unitPrice: 200 }];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      success: true,
      data: { id: "demo", items, status, email: "private@example.org" },
    }),
  );
  assert.equal(await lookupOrder("demo"), null);
  status = "cancelled";
  assert.equal(await lookupOrder("demo"), null);
  status = "fulfilled";
  assert.deepEqual(await lookupOrder("demo"), {
    id: "demo",
    items: [{ productId: "test", quantity: 1 }],
  });
});

test("a completed tool after a preamble still needs a final answer", () => {
  const message: UIMessage = {
    id: "partial",
    role: "assistant",
    parts: [
      { type: "text", text: "Checking inventory…" },
      {
        type: "tool-getInventoryStock",
        toolCallId: "one",
        state: "output-available",
        input: {},
        output: { rows: 2 },
      },
      { type: "step-start" },
    ],
  };
  assert.equal(hasFinalAnswer(message), false);
  assert.equal(hasFinalAnswer(JSON.parse(JSON.stringify(message))), false);
  message.parts.push({ type: "text", text: "Two products matched." });
  assert.equal(hasFinalAnswer(message), true);
});

test("a stream that ends after only the user prompt is incomplete", () => {
  assert.equal(
    hasFinalAnswer({
      role: "user",
      id: "prompt",
      parts: [{ type: "text", text: "Check stock" }],
    }),
    false,
  );
});
