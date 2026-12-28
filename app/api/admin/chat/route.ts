import { send } from "@/lib/chat-http";
export const maxDuration = 300;
export const POST = (request: Request) => send(request, "admin");
