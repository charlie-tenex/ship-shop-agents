"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { formatPrice } from "@/lib/format";
import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow/client";
import { getToolName, isToolUIPart, type UIMessage } from "ai";
import { LoaderCircle, Plus } from "lucide-react";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
} from "./ai-elements/conversation";
import { Message, MessageContent } from "./ai-elements/message";
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
} from "./ai-elements/prompt-input";
import { Suggestion } from "./ai-elements/suggestion";
import { inventoryText } from "@/lib/preferences";
import { chatHistory, hasFinalAnswer } from "@/lib/chat-context";
import { ProductCard } from "./product-card";
import type { Product, StockInfo } from "@/lib/types";

const prompts = {
  shop: ["Browse the catalog", "Show me bottles", "Start a return"],
  admin: [
    "Low-stock best sellers",
    "30-day return rates",
    "Open urgent tickets",
  ],
};

type Turn = { messages: UIMessage[]; run?: string };
const key = "ship-shop:shopping:v1";
function savedTurn(): Turn {
  try {
    return (
      JSON.parse(sessionStorage.getItem(key) ?? "null") ?? { messages: [] }
    );
  } catch {
    return { messages: [] };
  }
}
function save(turn: Turn) {
  try {
    sessionStorage.setItem(key, JSON.stringify(turn));
  } catch {
    /* Storage may be disabled. */
  }
}

const labels: Record<string, string> = {
  getProductDetails: "Product details",
  searchProducts: "Catalog",
  getAllCategories: "Categories",
  returnOrder: "Return request",
  getInventoryStock: "Stock levels",
  getSupportTickets: "Support tickets",
  getSalesAnalytics: "Sales",
  getReturnsHistory: "Return history",
  remember: "Saved preferences",
  bash: "Sandbox calculation",
};

type Part = UIMessage["parts"][number];
function RenderPart({
  part,
  admin,
  parts,
}: {
  part: Part;
  admin: boolean;
  parts: Part[];
}) {
  if (part.type === "text") {
    const products = admin
      ? parts.flatMap((p) => {
          if (
            !isToolUIPart(p) ||
            getToolName(p) !== "getInventoryStock" ||
            p.state !== "output-available"
          )
            return [];
          const data = p.output as {
            products?: { id: string; name: string }[];
          };
          return data?.products ?? [];
        })
      : [];
    return (
      <p className="whitespace-pre-wrap break-words">
        {products.length ? inventoryText(part.text, products) : part.text}
      </p>
    );
  }
  if (!isToolUIPart(part)) return null;
  const name = getToolName(part);
  const label = labels[name] ?? "Store lookup";
  const failed =
    part.state === "output-error" || part.state === "output-denied";
  if (admin && (name === "bash" || name === "rankProducts")) {
    const input = part.input as { command?: string } | undefined;
    const result = part.output as
      { exitCode: number; output: string; command?: string } | undefined;
    return (
      <details
        className="min-w-0 max-w-full rounded-lg border p-3 text-xs"
        open={!result || result.exitCode !== 0}
      >
        <summary className="cursor-pointer font-medium">
          Sandbox ·{" "}
          {failed || result?.exitCode
            ? "Failed"
            : result
              ? "Finished"
              : "Running…"}
        </summary>
        <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all">
          {result?.command ??
            input?.command ??
            "Running product rankings in Python…"}
        </pre>
        <pre className="mt-2 max-h-60 overflow-auto whitespace-pre-wrap break-all">
          {failed ? "Could not run calculation." : result?.output}
        </pre>
      </details>
    );
  }
  if (failed)
    return <span role="alert">{label} unavailable. Please try again.</span>;
  if (part.state !== "output-available")
    return (
      <span role="status" className="text-muted-foreground">
        {label} in progress…
      </span>
    );
  const data = part.output as {
    error?: string;
    product?: Product;
    stock?: StockInfo;
    status?: string;
    rows?: number;
  };
  if (data?.error) return <span role="alert">{data.error}</span>;
  if (name === "searchProducts" && Array.isArray(data))
    return data.length ? (
      <div className="grid w-full gap-2">
        {data.map((product: Product) => (
          <Link
            key={product.id}
            href={`/products/${product.id}`}
            className="flex min-w-0 items-center gap-3 rounded-lg border p-2 hover:border-foreground/40 focus-visible:ring-2"
          >
            {product.images[0] && (
              <Image
                src={product.images[0]}
                alt=""
                width={64}
                height={64}
                className="size-16 shrink-0 rounded-md bg-secondary object-cover"
              />
            )}
            <span className="min-w-0 text-sm font-medium leading-snug">
              {product.name}
              <span className="mt-1 block text-muted-foreground">
                {formatPrice(product.price, product.currency)}
              </span>
            </span>
          </Link>
        ))}
      </div>
    ) : (
      <span>No products matched. Try a different search.</span>
    );
  if (name === "getProductDetails" && data.product)
    return (
      <div className="grid gap-2">
        <ProductCard product={data.product} />
        <p>{data.product.description}</p>
        <p className="font-medium">
          {typeof data.stock?.stock === "number"
            ? data.stock.inStock
              ? data.stock.stock + " in stock"
              : "Out of stock"
            : "Stock unavailable"}
        </p>
      </div>
    );
  if (
    admin &&
    name === "getInventoryStock" &&
    "products" in data &&
    Array.isArray(data.products) &&
    data.products.length
  ) {
    return (
      <details className="text-sm">
        <summary className="cursor-pointer">
          Stock levels · {data.rows} records · Product IDs
        </summary>
        <ul className="max-h-48 overflow-auto">
          {data.products.map(({ id, name }: { id: string; name: string }) => (
            <li key={id}>
              {name} ({id})
            </li>
          ))}
        </ul>
      </details>
    );
  }
  if (name === "returnOrder") return <span role="status">{data.status}</span>;
  return (
    <span className="text-xs text-muted-foreground">
      {label} · {data.rows === undefined ? "Done" : data.rows + " records"}
    </span>
  );
}

export function AgentChat({ admin = false }: { admin?: boolean }) {
  const [initial, setInitial] = useState<Turn>();
  useEffect(() => setInitial(admin ? { messages: [] } : savedTurn()), [admin]);
  const [generation, setGeneration] = useState(0);
  if (!initial) return null;
  return (
    <Panel
      key={generation}
      admin={admin}
      initial={initial}
      reset={() => {
        if (!admin) save({ messages: [] });
        setInitial({ messages: [] });
        setGeneration((n) => n + 1);
      }}
    />
  );
}

function Panel({
  admin,
  initial,
  reset,
}: {
  admin: boolean;
  initial: Turn;
  reset: () => void;
}) {
  const [input, setInput] = useState("");
  const [transport] = useState(
    () =>
      new WorkflowChatTransport<UIMessage>({
        api: admin ? "/api/admin/chat" : "/api/chat",
        prepareSendMessagesRequest: ({ messages }) => ({
          body: {
            messages: chatHistory(messages),
          },
        }),
        onChatSendMessage: (response, { messages }) => {
          if (!admin)
            save({
              messages: messages.slice(-30),
              run: response.headers.get("x-workflow-run-id")!,
            });
        },
      }),
  );
  const { messages, sendMessage, status, error } = useChat({
    id: initial.run,
    messages: initial.messages,
    transport,
    resume: !!initial.run,
    onFinish: ({ messages, isDisconnect, isError, isAbort }) => {
      if (isDisconnect || isError || isAbort) return;
      if (!admin) save({ messages: messages.slice(-30) });
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const incomplete =
    !busy && last?.role === "assistant" && !hasFinalAnswer(last);
  function send(text: string) {
    if (busy || !text.trim() || text.length > 4000) return;
    setInput("");
    void sendMessage({ text: text.trim() });
  }
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <Conversation className="min-h-0 flex-1">
        <ConversationContent className="gap-4 p-4">
          {!messages.length && (
            <div className="space-y-3">
              <h2 className="font-semibold">
                {admin
                  ? "What would you like to investigate?"
                  : "How can I help?"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {admin
                  ? "Explore tickets, returns, inventory and sales. Store data is read-only."
                  : "Find a product, check stock or request a return."}
              </p>
              <div className="flex flex-wrap gap-2">
                {prompts[admin ? "admin" : "shop"].map((p) => (
                  <Suggestion
                    className="h-auto max-w-full whitespace-normal py-2 text-left"
                    key={p}
                    suggestion={p}
                    onClick={send}
                  />
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => (
            <Message from={m.role} key={m.id}>
              <MessageContent>
                {m.parts.map((part, i) => (
                  <RenderPart
                    key={i}
                    part={part}
                    admin={admin}
                    parts={m.parts}
                  />
                ))}
              </MessageContent>
            </Message>
          ))}
          {busy && (
            <div
              role="status"
              className="flex items-center gap-2 text-sm text-muted-foreground"
            >
              <LoaderCircle className="size-4 animate-spin" />
              Working…
            </div>
          )}
          {(error || incomplete) && (
            <p role="alert" className="text-sm text-destructive">
              {admin ? (
                "The answer is incomplete. Wait a minute and try again."
              ) : (
                <>
                  The response is incomplete. You can still{" "}
                  <Link className="underline" href="/search">
                    browse products
                  </Link>
                  . If you requested a return, check its status before trying
                  again.
                </>
              )}
            </p>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>
      <div className="border-t p-3">
        <PromptInput onSubmit={({ text }) => send(text)}>
          <PromptInputBody>
            <PromptInputTextarea
              maxLength={4000}
              value={input}
              onChange={(e) => setInput(e.currentTarget.value)}
              aria-label={
                admin ? "Ask the admin agent" : "Ask the shopping agent"
              }
              placeholder={
                admin
                  ? "Ask about store operations…"
                  : "Ask about products or returns…"
              }
            />
          </PromptInputBody>
          <PromptInputFooter>
            <button
              type="button"
              disabled={busy}
              onClick={reset}
              className="flex items-center gap-1 rounded px-2 py-1 text-xs hover:bg-muted disabled:opacity-50"
            >
              <Plus className="size-3" />
              New chat
            </button>
            <PromptInputSubmit
              status={busy ? status : "ready"}
              aria-label="Send message"
              disabled={busy || !input.trim()}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
