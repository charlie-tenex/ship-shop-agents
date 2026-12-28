import { tool } from "ai";
import { z } from "zod";
import {
  ApiRequestError,
  getBackOfficeReturns,
  getBackOfficeSales,
  getBackOfficeStock,
  getBackOfficeSupportTickets,
  getCategories,
  getProductById,
  getProducts,
  getProductStock,
} from "./api";

const term = z.string().trim().min(1).max(200);
const productId = term.regex(/^[a-zA-Z0-9_-]+$/);
const page = z.int().positive().optional();
const date = z.union([z.iso.date(), z.iso.datetime({ offset: true })]);
const range = { from: date.optional(), to: date.optional() };
const limit = z.int().positive().max(500).optional();

function ordered({ from, to }: { from?: string; to?: string }) {
  return !from || !to || Date.parse(from) <= Date.parse(to);
}

// Keep upstream response bodies and deployment credentials out of tool errors.
async function readStore<T>(request: () => Promise<T>) {
  try {
    return await request();
  } catch (error) {
    if (error instanceof ApiRequestError) {
      if (error.status === 404) return { error: "No matching record found." };
      if (error.status === 400)
        return { error: "Check the requested filters." };
    }
    throw new Error("Store lookup failed. Please try again.");
  }
}

async function readProduct(id: string) {
  "use step";
  return readStore(() => getProductById(id));
}

async function readStock(id: string) {
  "use step";
  try {
    return await getProductStock(id);
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404)
      return { error: "Current stock is unavailable." };
    throw new Error("Stock lookup failed");
  }
}

export const catalogTools = {
  searchProducts: tool({
    description:
      "Browse products by page. Omit filters to browse all categories.",
    inputSchema: z.strictObject({
      search: term.optional(),
      category: term.optional().describe("A slug returned by getAllCategories"),
      page,
      limit: z.int().positive().max(20).optional(),
    }),
    execute: async (filters) => {
      "use step";
      return readStore(() => getProducts({ limit: 10, ...filters }));
    },
  }),
  getAllCategories: tool({
    description: "List current category names, slugs and product counts.",
    inputSchema: z.strictObject({}),
    execute: async () => {
      "use step";
      return readStore(getCategories);
    },
  }),
  getProductDetails: tool({
    description:
      "Look up one catalog product and its current stock by ID or slug.",
    inputSchema: z.strictObject({ idOrSlug: productId }),
    execute: async ({ idOrSlug }) => {
      const product = await readProduct(idOrSlug);
      if ("error" in product) return product;
      const stock = await readStock(product.id).catch(() => ({
        error: "Current stock is unavailable.",
      }));
      return { product, stock };
    },
  }),
};

export const adminReadTools = {
  ...catalogTools,
  getSupportTickets: tool({
    description:
      "Find support tickets by date, status, priority, category or assignee.",
    inputSchema: z
      .strictObject({
        ...range,
        status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
        priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
        category: z
          .enum([
            "shipping",
            "returns",
            "product_quality",
            "sizing",
            "billing",
            "payment",
            "account",
            "other",
          ])
          .optional(),
        assignee: term.optional(),
        limit,
      })
      .refine(ordered, "Start date must precede or equal end date"),
    execute: async (filters) => {
      "use step";
      return readStore(async () => {
        const { data, meta } = await getBackOfficeSupportTickets(filters);
        return {
          data: data.map(({ customerEmail, ...ticket }) => ticket),
          meta,
        };
      });
    },
  }),
  getReturnsHistory: tool({
    description:
      "Read historical returns with associated order and refund details.",
    inputSchema: z
      .strictObject({
        ...range,
        status: z.enum(["pending", "processing", "completed"]).optional(),
        decision: z.enum(["approved", "rejected", "needs_info"]).optional(),
        limit,
      })
      .refine(ordered, "Start date must precede or equal end date"),
    execute: async (filters) => {
      "use step";
      return readStore(async () => {
        const { data, meta } = await getBackOfficeReturns(filters);
        // Callback URLs belong to the return service, never the model.
        return { data: data.map(({ callback, ...record }) => record), meta };
      });
    },
  }),
  getInventoryStock: tool({
    description: "Read paginated inventory. Low stock means one to five units.",
    inputSchema: z.strictObject({
      productIds: z.array(productId).min(1).max(200).optional(),
      lowStock: z.boolean().optional(),
      inStock: z.boolean().optional(),
      page,
      limit: z.int().positive().max(200).optional(),
    }),
    execute: async (filters) => {
      "use step";
      return readStore(() => getBackOfficeStock(filters));
    },
  }),
  getSalesAnalytics: tool({
    description:
      "Read sales and revenue by date range and optional product ID.",
    inputSchema: z
      .strictObject({
        ...range,
        productId: productId.optional(),
      })
      .refine(ordered, "Start date must precede or equal end date"),
    execute: async (filters) => {
      "use step";
      return readStore(() => getBackOfficeSales(filters));
    },
  }),
};
