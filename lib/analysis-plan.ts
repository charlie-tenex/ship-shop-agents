type Dataset = "getInventoryStock" | "getSalesAnalytics" | "getReturnsHistory";
type Result = { toolName: string; output: unknown };

export function requiredDatasets(question: string): Dataset[] {
  if (/\b(remember|recall|preference[s]?|save this|forget)\b/i.test(question))
    return [];
  const inventory = /\b(inventory|stock|stocked|stocklevels)\b/i.test(question);
  const sales =
    /\b(sales|sold|sell|selling|sellers?|bestsellers?|revenue)\b/i.test(
      question,
    );
  const rates = /\breturn[s -]+rates?\b/i.test(question);
  const required: Dataset[] = [];
  if (inventory && sales) required.push("getInventoryStock");
  if (rates) required.push("getReturnsHistory");
  if (rates || (inventory && sales)) required.push("getSalesAnalytics");
  return required;
}

// Only completed reads from this run can unlock analysis. Zero rows is a
// successful fetch. A failed read must never be interpreted as an empty file.
export function analysisPlan(question: string, results: Result[]) {
  const required = requiredDatasets(question);
  const files = results.filter(
    ({ output }) =>
      !!output &&
      typeof output === "object" &&
      "file" in output &&
      typeof output.file === "string" &&
      output.file.endsWith(".json"),
  );
  const missing = required.filter(
    (name) => !files.some((r) => r.toolName === name),
  );
  if (missing.some((name) => results.some((r) => r.toolName === name)))
    return { toolChoice: "none" as const };
  if (missing.length) {
    const discovery = (
      ["getAllCategories", "searchProducts", "getProductDetails"] as const
    ).filter((name) => !results.some((r) => r.toolName === name));
    return {
      activeTools: [...missing, ...discovery],
      toolChoice: "required" as const,
    };
  }
  if (!files.length)
    return {
      activeTools: [
        "getInventoryStock",
        "getSalesAnalytics",
        "getReturnsHistory",
        "getSupportTickets",
        "searchProducts",
        "getAllCategories",
        "getProductDetails",
        "remember",
      ] as const,
    };
  if (required.length) {
    const report = results.find((r) => r.toolName === "rankProducts");
    if (!report)
      return {
        toolChoice: {
          type: "tool" as const,
          toolName: "rankProducts" as const,
        },
      };
    const output = report.output;
    if (
      !output ||
      typeof output !== "object" ||
      !("exitCode" in output) ||
      output.exitCode !== 0
    )
      return { toolChoice: "none" as const };
  }
  return {};
}

// The model may default to approved or completed returns even when the
// question asks for every decision. Apply only the requested restrictions.
export function rateFilters<
  T extends { decision?: string; status?: string; limit?: number },
>(question: string, input: T) {
  if (!requiredDatasets(question).includes("getReturnsHistory")) return input;
  const filters = { ...input, limit: 500 };
  if (
    /\ball decisions\b/i.test(question) ||
    !/\b(approved|rejected|needs[_ ]info)\b/i.test(question)
  )
    delete filters.decision;
  if (!/\b(pending|processing|completed)\b/i.test(question))
    delete filters.status;
  return filters;
}
