import { resume } from "@/lib/chat-http";
export const maxDuration = 300;
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return resume(request, (await context.params).id, "admin");
}
