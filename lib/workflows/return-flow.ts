import { FatalError } from "workflow";
import {
  ApiRequestError,
  createReturn,
  getOrder,
  notifyReturnInProcess,
  preauthorizeRefund,
} from "../api";
import type { Order } from "../types";

export async function lookupOrder(orderId: string) {
  "use step";
  try {
    const { id, items, status } = await getOrder(orderId);
    if ((status !== "fulfilled" && status !== "delivered") || !items.length)
      return null;
    return {
      id,
      items: items.map(({ productId, quantity }) => ({ productId, quantity })),
    };
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status))
      return null;
    throw new Error("Order lookup unavailable");
  }
}

async function notify(id: string) {
  "use step";
  await notifyReturnInProcess(id);
}

async function authorize(id: string) {
  "use step";
  await preauthorizeRefund(id);
}

type ReturnItems = Pick<Order["items"][number], "productId" | "quantity">[];
async function file(orderId: string, items: ReturnItems, reason: string) {
  "use step";
  const result = await createReturn({ orderId, items, reason });
  if (!result.id)
    throw new FatalError("The store did not confirm this request.");
  return result.id;
}

export async function returnFlow(
  orderId: string,
  items: ReturnItems,
  reason: string,
) {
  "use workflow";
  await notify(orderId);
  await authorize(orderId);
  return await file(orderId, items, reason);
}
