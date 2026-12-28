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

// Only carry scope through consecutive return-rate follow-ups.
export function rateQuestion(question: string, previous: string[]) {
  let report = "";
  for (const text of [...previous, question]) {
    const follows =
      /\b(same|again|instead|as before|what about|how about)\b/i.test(text);
    const rates = requiredDatasets(text).includes("getReturnsHistory");
    if (
      !follows ||
      !report ||
      (!rates &&
        /\b(stock|inventory|tickets?|sales|remember|forget)\b/i.test(text))
    ) {
      report = rates ? text : "";
      continue;
    }
    const decision = /\b(approved|rejected|needs[_ ]info|all decisions)\b/gi;
    const status = /\b(pending|processing|completed|all statuses)\b/gi;
    const inherited = [decision, status].flatMap((pattern) =>
      text.match(pattern) ? [] : (report.match(pattern) ?? []),
    );
    report = [text, ...(rates ? [] : ["return rates"]), ...inherited].join(" ");
  }
  return report || question;
}

export function rateFilters<
  T extends { decision?: string; status?: string; limit?: number },
>(question: string, input: T) {
  if (!requiredDatasets(question).includes("getReturnsHistory")) return input;
  const filters = { ...input, limit: 500 };
  const lower = question.toLowerCase();
  const decisions = lower.match(/\b(approved|rejected|needs[_ ]info)\b/g) ?? [];
  const statuses = lower.match(/\b(pending|processing|completed)\b/g) ?? [];
  if (!decisions.length || /\ball decisions\b/.test(lower))
    delete filters.decision;
  else if (decisions.length === 1)
    filters.decision = decisions[0].replace(" ", "_");
  if (!statuses.length || /\ball statuses\b/.test(lower)) delete filters.status;
  else if (statuses.length === 1) filters.status = statuses[0];
  return filters;
}
