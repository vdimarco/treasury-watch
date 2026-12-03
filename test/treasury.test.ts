import { describe, expect, test } from "bun:test";
import { fig, fmtUsd } from "../src/fig.ts";
import { redactUrl, type CallRecord, type Deps } from "../src/ledger.ts";
import { Footnotes, renderMemo } from "../src/memo.ts";
import { narrate, ungroundedNumbers } from "../src/narrate.ts";
import { buildRows, evaluate, parsePolicy, policyFigs, propose, USDC } from "../src/policy.ts";
import { runOnce } from "../src/run.ts";
// A real run recorded on 2026-12-02 against the public Solana RPC and the
// keyless CoinGecko endpoint. Not hand-written.
import recorded from "./fixtures/recorded-run.calls.json";
import keyed from "./fixtures/keyed-run.calls.json";

const calls = recorded as unknown as CallRecord[];
const ADDRESS = "CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu";
const POLICY_TEXT = `monthly_burn_usd: 4000
min_runway_months: 6
max_single_token_pct: 30
min_pool_liquidity_usd: 250000
stablecoin_mints: [${USDC}]`;

/** Serves the recorded responses back in the order they were made. */
function replayDeps(): Deps & { served: number } {
  const d = {
    served: 0,
    fetch: (async () => {
      const rec = calls[d.served++];
      if (!rec) throw new Error("more requests than were recorded");
      return new Response(JSON.stringify(rec.response), { status: rec.status });
    }) as unknown as typeof fetch,
    now: () => new Date("2026-12-02T13:15:49.302Z"),
    sleep: async () => {},
  };
  return d;
}

async function replay() {
  const deps = replayDeps();
  const policy = { policy: parsePolicy(POLICY_TEXT, "policy.yaml"), path: "policy.yaml", sha256: "0".repeat(64) };
  const report = await runOnce({ address: ADDRESS, policy, rpcUrl: "https://api.mainnet-beta.solana.com", coingecko: {} }, deps);
  return { report, deps };
}

describe("replay of the recorded run", () => {
  test("makes exactly the recorded requests, including the retry after a 429", async () => {
    const { report, deps } = await replay();
    expect(deps.served).toBe(calls.length);
    expect(report.calls.map((c) => c.status)).toEqual(calls.map((c) => c.status));
    expect(report.calls.some((c) => c.status === 429)).toBe(calls.some((c) => c.status === 429));
  });

  test("reaches the same check results as the live run", async () => {
    const { report } = await replay();
    expect(report.evaluation.runway.status).toBe("breach");
    expect(report.evaluation.concentration.status).toBe("breach");
    expect(report.evaluation.liquidity.status).toBe("unknown"); // no key, so not evaluated
  });

  test("totals are the sum of amount times price from the recorded data", async () => {
    const { report } = await replay();
    const priced = report.rows.filter((r) => r.value);
    const expected = priced.reduce((s, r) => s + r.amount.v * r.price!.v, 0);
    expect(report.evaluation.total.v).toBeCloseTo(expected, 6);
    expect(report.rows.filter((r) => !r.value).length).toBe(report.evaluation.unpriced.length);
  });

  test("the proposal trims the over-cap token to the cap and restores runway", async () => {
    const { report } = await replay();
    const p = report.proposal;
    expect(p.needed).toBe(true);
    expect(p.sells.length).toBe(1);
    const sell = p.sells[0]!;
    const cap = report.evaluation.total.v * 0.3;
    expect(sell.usd.v).toBeCloseTo(sell.row.value!.v - cap, 6);
    expect(sell.tokens.v).toBeLessThanOrEqual(sell.row.amount.v);
    expect(p.runwayAfter!.v).toBeGreaterThanOrEqual(6);
    expect(p.unrestorable).toBeUndefined();
  });

  test("every number in the memo's tables and check lines carries a footnote", async () => {
    const { report } = await replay();
    const memo = renderMemo(report);
    const body = memo.split("## Sources")[0]!;
    // Any $, % or months figure must be followed directly by a footnote marker.
    const figures = body.match(/-?\$[\d,.e-]+|\d[\d,.]*%|\d[\d,.]* months/g) ?? [];
    expect(figures.length).toBeGreaterThan(10);
    for (const f of figures) {
      const at = body.indexOf(f);
      expect(body.slice(at + f.length, at + f.length + 2)).toBe("[^");
    }
    // Every marker used has a definition, and each definition names a real call or the policy file.
    const used = new Set([...body.matchAll(/\[\^(\d+)\]/g)].map((m) => m[1]));
    const defs = new Set([...memo.matchAll(/^\[\^(\d+)\]: /gm)].map((m) => m[1]));
    for (const u of used) expect(defs.has(u)).toBe(true);
    expect(memo).toContain("Powered by [CoinGecko API]");
  });

  test("no API key or secret appears in the ledger or memo", async () => {
    const { report } = await replay();
    const dump = JSON.stringify(report.calls) + renderMemo(report);
    expect(dump).not.toMatch(/x-cg-(pro|demo)-api-key/i);
  });
});

describe("replay of the recorded keyed run (onchain price and liquidity paths)", () => {
  // Recorded on 2026-12-03 against pro-api.coingecko.com with a real key. The key is not in the file.
  const keyedCalls = keyed as unknown as CallRecord[];
  async function replayKeyed() {
    let served = 0;
    const deps: Deps = {
      fetch: (async () => {
        const rec = keyedCalls[served++];
        if (!rec) throw new Error("more requests than were recorded");
        return new Response(JSON.stringify(rec.response), { status: rec.status });
      }) as unknown as typeof fetch,
      now: () => new Date("2026-12-03T00:33:39.567Z"),
      sleep: async () => {},
    };
    const policy = { policy: parsePolicy(POLICY_TEXT, "policy.yaml"), path: "policy.yaml", sha256: "0".repeat(64) };
    const report = await runOnce(
      { address: ADDRESS, policy, rpcUrl: "https://api.mainnet-beta.solana.com", coingecko: { apiKey: "k-test-not-real", plan: "pro" } },
      deps,
    );
    return { report, served };
  }

  test("uses the two onchain endpoints and evaluates liquidity", async () => {
    const { report, served } = await replayKeyed();
    expect(served).toBe(keyedCalls.length);
    expect(report.liquidityAvailable).toBe(true);
    expect(report.evaluation.liquidity.evaluated).toBe(true);
    expect(report.evaluation.liquidity.status).toBe("breach");
    const below = report.evaluation.liquidity.rows.filter((l) => l.breach).map((l) => l.row.label);
    expect(below).toContain("DFX");
  });

  test("a huge reserve reported by a days-old pool is not trusted", async () => {
    const { report } = await replayKeyed();
    const rows = report.evaluation.liquidity.rows;
    const sol = rows.find((l) => l.row.label === "SOL (native)")!;
    expect(sol.row.liquidity!.v).toBeGreaterThan(1e9); // what the API reported
    expect(sol.tooNew).toBe(true);
    const jito = rows.find((l) => l.row.label === "JitoSOL")!;
    expect(jito.tooNew).toBe(false);
    expect(jito.breach).toBe(false);
    expect(renderMemo(report)).toContain("not trusted: pool is 0 day(s) old");
  });

  test("the key never reaches the ledger or the memo", async () => {
    const { report } = await replayKeyed();
    const dump = JSON.stringify(report.calls) + renderMemo(report);
    expect(dump).not.toContain("k-test-not-real");
  });
});

describe("policy maths", () => {
  const src = [{ kind: "policy" as const, key: "test" }];
  const mk = (mint: string, amount: number, price: number) => ({
    holding: { mint, native: false, amount: fig("amt", amount, src) },
    info: [mint, { price: fig("price", price, src) }] as const,
  });
  const run = (burn: number, parts: ReturnType<typeof mk>[]) => {
    const pol = parsePolicy(`monthly_burn_usd: ${burn}\nmin_runway_months: 6\nmax_single_token_pct: 30\nmin_pool_liquidity_usd: 0`, "p.yaml");
    const rows = buildRows(parts.map((p) => p.holding), new Map(parts.map((p) => p.info)), pol.stablecoin_mints);
    const pf = policyFigs(pol);
    const ev = evaluate(rows, pf, false);
    return { ev, proposal: propose(ev, rows, pf, pol.stablecoin_mints) };
  };

  test("runway exactly at the minimum passes", () => {
    const { ev } = run(1000, [mk(USDC, 6000, 1)]);
    expect(ev.runway.runway.v).toBe(6);
    expect(ev.runway.status).toBe("pass");
  });
  test("runway just under the minimum breaches", () => {
    expect(run(1000, [mk(USDC, 5999, 1)]).ev.runway.status).toBe("breach");
  });
  test("a token at exactly the cap is within it; above it breaches", () => {
    expect(run(1, [mk(USDC, 70, 1), mk("TokenA", 30, 1)]).ev.concentration.status).toBe("pass");
    expect(run(1, [mk(USDC, 69, 1), mk("TokenA", 31, 1)]).ev.concentration.status).toBe("breach");
  });
  test("nothing in breach means no proposal", () => {
    expect(run(1, [mk(USDC, 70, 1), mk("TokenA", 30, 1)]).proposal.needed).toBe(false);
  });
  test("a shortfall that cannot be covered is reported, not hidden", () => {
    const { proposal } = run(1000, [mk(USDC, 1000, 1), mk("TokenA", 10, 100)]);
    expect(proposal.unrestorable!.v).toBeCloseTo(4000, 6);
  });
  test("a bad policy is refused", () => {
    expect(() => parsePolicy("monthly_burn_usd: 0\nmin_runway_months: 6\nmax_single_token_pct: 30\nmin_pool_liquidity_usd: 0", "p.yaml")).toThrow();
    expect(() => parsePolicy("monthly_burn_usd: 5\nmin_runway_months: 6\nmax_single_token_pct: 130\nmin_pool_liquidity_usd: 0", "p.yaml")).toThrow();
  });
});

describe("citations and grounding", () => {
  test("a figure with no source cannot be printed", () => {
    const fn = new Footnotes([], { path: "p", sha256: "0".repeat(64) });
    expect(() => fn.num(fig("orphan", 1, []), fmtUsd)).toThrow("no source");
  });
  test("a figure citing a call that is not in the ledger is refused", () => {
    const fn = new Footnotes([], { path: "p", sha256: "0".repeat(64) });
    expect(() => fn.num(fig("x", 1, [{ kind: "call", call: 9, field: "f", path: "f" }]), fmtUsd)).toThrow("not in the ledger");
  });
  test("a summary with an invented number is caught", () => {
    expect(ungroundedNumbers("Runway is 4.78 months on $19,101.59.", ["4.78 months", "$19,101.59"])).toEqual([]);
    expect(ungroundedNumbers("Runway is about 5 months.", ["4.78 months"])).toEqual(["5"]);
  });
  test("a model summary containing an invented number is discarded", async () => {
    const fake = (async () =>
      new Response(JSON.stringify({ content: [{ type: "text", text: "Runway is 9 months." }] }))) as unknown as typeof fetch;
    const r = await narrate({ statuses: {}, figures: ["4.78 months"], sells: [] }, "k-test", fake);
    expect(r.text).toBeUndefined();
    expect(r.notice).toContain("discarded");
  });
  test("narration is skipped with a notice when no key is set", async () => {
    const r = await narrate({ statuses: {}, figures: [], sells: [] }, undefined);
    expect(r.notice).toContain("ANTHROPIC_API_KEY");
  });
  test("secret-looking query values are redacted", () => {
    expect(redactUrl("https://rpc.example.org/v1?api-key=abc123&x=1")).toBe("https://rpc.example.org/v1?api-key=REDACTED&x=1");
  });
  test("tiny prices do not round to zero", () => {
    expect(fmtUsd(0.000000012)).toBe("$1.2e-8");
    expect(fmtUsd(1234.5)).toBe("$1,234.50");
  });
});
