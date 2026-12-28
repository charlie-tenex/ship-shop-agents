import { tool } from "ai";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { z } from "zod";
import { lookupOrder, returnFlow } from "./workflows/return-flow";
import { catalogTools } from "./tools";

export const shoppingTools = {
  ...catalogTools,
  returnOrder: tool({
    description:
      "File a whole-order return only when the shopper explicitly asks for it and supplies the order ID and reason.",
    inputSchema: z.strictObject({
      orderId: z
        .string()
        .trim()
        .regex(/^[a-zA-Z0-9_-]{1,100}$/),
      reason: z.string().trim().min(1).max(500),
    }),
    execute: async ({ orderId, reason }) => {
      const order = await lookupOrder(orderId);
      if (!order)
        return { error: "Order missing or ineligible. Check the order ID." };
      try {
        await start(returnFlow, [order.id, order.items, reason], {
          hook: { token: "ship-return:" + order.id, minRetention: "24 hours" },
        });
        return {
          orderId: order.id,
          status:
            "Request filed. Processing in the background. No refund confirmed.",
        };
      } catch (error) {
        if (HookConflictError.is(error))
          return {
            orderId: order.id,
            status: "A request already exists. No second request started.",
          };
        return {
          error:
            "Could not confirm the return request. Contact support before retrying.",
        };
      }
    },
  }),
};
