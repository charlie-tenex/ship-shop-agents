import { createUIMessageStreamResponse, type ModelMessage } from "ai";
import {
  createModelCallToUIChunkTransform,
  type ModelCallStreamPart,
} from "@ai-sdk/workflow";
import { cookies } from "next/headers";
import { getRun, start } from "workflow/api";
import { z } from "zod";
import { ADMIN_COOKIE_NAME, signToken, verifyToken } from "./admin-auth";
import { adminFlow } from "./workflows/admin-chat-flow";
import { shoppingFlow } from "./workflows/chat-flow";

type Audience = "shop" | "admin";
const input = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(6000),
      }),
    )
    .min(1)
    .max(30),
});

async function scopeFor(audience: Audience) {
  if (audience === "shop") return "shop";
  const session = verifyToken(
    "admin",
    (await cookies()).get(ADMIN_COOKIE_NAME)?.value,
  );
  return session && "staff:" + session;
}

function response(runId: string, token: string, uiStartIndex = 0) {
  const stream = getRun(runId)
    .getReadable<ModelCallStreamPart>()
    .pipeThrough(
      createModelCallToUIChunkTransform({
        uiStartIndex,
        sendReasoning: false,
        redactToolErrors: true,
        onError: () =>
          "The assistant could not complete this request. Please try again.",
      }),
    );
  return createUIMessageStreamResponse({
    stream,
    headers: {
      "x-workflow-run-id": token,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function send(request: Request, audience: Audience) {
  const scope = await scopeFor(audience);
  if (!scope) return new Response("Sign in required", { status: 401 });
  if (!process.env.SESSION_SECRET)
    return new Response("Chat is not configured", { status: 503 });
  const origin = request.headers.get("origin");
  // Next.js can normalize loopback URLs to localhost. Compare the browser's actual Host.
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  const protocol = process.env.VERCEL ? "https:" : url.protocol;
  if (origin && origin !== protocol + "//" + host)
    return new Response("Invalid origin", { status: 403 });
  const body = await request.text();
  if (body.length > 100000)
    return new Response("Message too large", { status: 413 });
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  const parsed = input.safeParse(payload);
  if (!parsed.success || parsed.data.messages.at(-1)?.role !== "user")
    return new Response("Check the chat message", { status: 400 });
  const messages: ModelMessage[] = parsed.data.messages;
  const run =
    audience === "admin"
      ? await start(adminFlow, [messages])
      : await start(shoppingFlow, [messages]);
  return response(run.runId, signToken(scope, run.runId));
}

export async function resume(
  request: Request,
  token: string,
  audience: Audience,
) {
  const scope = await scopeFor(audience);
  if (!scope) return new Response("Sign in required", { status: 401 });
  const id = verifyToken(scope, token);
  if (!id) return new Response("Conversation unavailable", { status: 404 });
  const offset = Number(new URL(request.url).searchParams.get("startIndex"));
  if (!Number.isSafeInteger(offset) || offset < 0)
    return new Response("Invalid cursor", { status: 400 });
  return response(id, token, offset);
}
