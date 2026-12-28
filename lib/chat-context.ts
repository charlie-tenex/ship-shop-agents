import { getToolName, isToolUIPart, type UIMessage } from "ai";
import type { Product } from "./types";

function context(message: UIMessage) {
  const content = message.parts
    .map((part) => {
      if (part.type === "text") return part.text;
      if (!isToolUIPart(part) || part.state !== "output-available") return "";
      const name = getToolName(part);
      if (name === "searchProducts" && Array.isArray(part.output))
        return part.output.map((p: Product) => p.id + " " + p.name).join(", ");
      if (name === "getProductDetails" || name === "returnOrder")
        return JSON.stringify(part.output).slice(0, 800);
      return "";
    })
    .filter(Boolean)
    .join("\n");
  return {
    role: message.role,
    content: message.role === "user" ? content : content.slice(0, 6000),
  };
}

export function chatHistory(messages: UIMessage[]) {
  const recent = messages
    .slice(-30)
    .map(context)
    .filter((m) => m.content.trim());
  let size = 20;
  for (let i = recent.length - 1; i >= 0; i--) {
    size += JSON.stringify(recent[i]).length + 1;
    if (size > 100000) return recent.slice(i + 1);
  }
  return recent;
}

export function hasFinalAnswer(message: UIMessage) {
  if (message.role !== "assistant") return false;
  const last = message.parts.findLast(
    (part) => isToolUIPart(part) || (part.type === "text" && part.text.trim()),
  );
  return last?.type === "text";
}
