// Optional plain-English summary. The model is never a source of numbers:
// it is given the allowed figures, and any summary that contains a number
// outside that list is thrown away.

export const NARRATE_MODEL = "claude-sonnet-5-5";

/** Every number-like token in a text, normalised (no $ , % or thousands separators). */
export function numbersIn(text: string): string[] {
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));
}

/** Numbers in `summary` that do not appear in any allowed figure. Empty means grounded. */
export function ungroundedNumbers(summary: string, allowed: string[]): string[] {
  const ok = new Set(allowed.flatMap(numbersIn));
  return numbersIn(summary).filter((n) => !ok.has(n));
}

export interface NarrateResult {
  text?: string;
  notice?: string;
}

export async function narrate(
  facts: { statuses: Record<string, string>; figures: string[]; sells: string[] },
  apiKey: string | undefined,
  fetchImpl: typeof fetch = fetch,
): Promise<NarrateResult> {
  if (!apiKey) return { notice: "Summary skipped: --narrate needs ANTHROPIC_API_KEY, which is not set." };
  const prompt = [
    "Write a 3-sentence plain-English summary of this treasury check for a finance lead.",
    "Use only the figures listed, copied exactly as written. Do not compute, round or invent any number.",
    "No advice beyond what the draft sells already say.",
    "",
    `Check results: ${JSON.stringify(facts.statuses)}`,
    `Figures you may quote: ${JSON.stringify(facts.figures)}`,
    `Draft sells: ${JSON.stringify(facts.sells)}`,
  ].join("\n");
  let res: Response;
  try {
    res = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: NARRATE_MODEL, max_tokens: 300, messages: [{ role: "user", content: prompt }] }),
    });
  } catch (e) {
    return { notice: `Summary skipped: the model request failed (${(e as Error).message}).` };
  }
  if (!res.ok) return { notice: `Summary skipped: the model answered HTTP ${res.status}.` };
  const body: any = await res.json();
  const text = (body?.content ?? []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("").trim();
  if (!text) return { notice: "Summary skipped: the model returned no text." };
  const bad = ungroundedNumbers(text, facts.figures);
  if (bad.length) {
    return { notice: `Summary discarded: it contained numbers that are not in the data (${bad.join(", ")}).` };
  }
  return { text };
}
