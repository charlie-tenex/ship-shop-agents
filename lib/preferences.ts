import { z } from "zod";

export const preference = z.strictObject({
  note: z.string().trim().min(1).max(350),
  showInventoryIds: z
    .boolean()
    .optional()
    .describe(
      "Set true or false only for explicit requests to show or hide product IDs in inventory reports. Otherwise omit.",
    ),
});

type Note = string | z.infer<typeof preference>;

export function readPreferences(raw?: string): Note[] {
  if (!raw) return [];
  return z
    .array(z.union([z.string(), preference]))
    .parse(JSON.parse(raw))
    .slice(-20);
}

export function inventoryIds(notes: Note[]) {
  for (const entry of notes.slice().reverse()) {
    if (typeof entry !== "string") {
      if (entry.showInventoryIds !== undefined) return entry.showInventoryIds;
      continue;
    }
    // Support legacy plain-text settings without treating unrelated notes as settings.
    const action = entry.match(
      /\b(show|include|display|hide|omit|exclude) product IDs?\b/i,
    );
    if (action && /inventory/i.test(entry)) {
      return (
        !/\b(do not|don't|never) (show|include|display)/i.test(entry) &&
        /^(show|include|display)$/i.test(action[1])
      );
    }
  }
  return false;
}

export function inventoryText(
  text: string,
  products: { name: string; id: string }[],
) {
  return text
    .split("\n")
    .map((line) => {
      for (const { name, id } of products) {
        if (name && line.includes(name) && !line.includes(id)) {
          line = line.replace(name, () => name + " (" + id + ")");
        }
      }
      return line;
    })
    .join("\n");
}
