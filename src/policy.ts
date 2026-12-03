// Policy loading and evaluation. Plain deterministic code; no LLM anywhere in here.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { derive, fig, fmtAmount, fmtMonths, fmtPct, fmtUsd, shortMint, sum, type Fig } from "./fig.ts";

export const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";
export const KNOWN_SYMBOLS: Record<string, string> = {
  [USDC]: "USDC",
  [USDT]: "USDT",
  So11111111111111111111111111111111111111112: "SOL",
  J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn: "JitoSOL",
};

export interface Policy {
  monthly_burn_usd: number;
  min_runway_months: number;
  max_single_token_pct: number;
  min_pool_liquidity_usd: number;
  stablecoin_mints: string[];
}

export interface LoadedPolicy {
  policy: Policy;
  path: string;
  sha256: string;
}

export function parsePolicy(text: string, name: string): Policy {
  const raw: any = name.endsWith(".json") ? JSON.parse(text) : Bun.YAML.parse(text);
  if (!raw || typeof raw !== "object") throw new Error("policy file is empty or not a mapping");
  const num = (k: string, min: number, max = Infinity): number => {
    const v = raw[k];
    if (typeof v !== "number" || !Number.isFinite(v) || v < min || v > max) {
      throw new Error(`policy: "${k}" must be a number between ${min} and ${max === Infinity ? "infinity" : max}`);
    }
    return v;
  };
  const stable = raw.stablecoin_mints ?? [USDC, USDT];
  if (!Array.isArray(stable) || stable.some((m) => typeof m !== "string")) throw new Error('policy: "stablecoin_mints" must be a list of mint addresses');
  return {
    monthly_burn_usd: num("monthly_burn_usd", 0.01),
    min_runway_months: num("min_runway_months", 0),
    max_single_token_pct: num("max_single_token_pct", 0, 100),
    min_pool_liquidity_usd: num("min_pool_liquidity_usd", 0),
    stablecoin_mints: stable,
  };
}

export function loadPolicy(path: string): LoadedPolicy {
  const text = readFileSync(path, "utf8");
  return { policy: parsePolicy(text, path), path, sha256: createHash("sha256").update(text).digest("hex") };
}

// ---------- portfolio ----------

export interface Row {
  mint: string;
  native: boolean;
  label: string;
  amount: Fig;
  price?: Fig;
  change24h?: Fig;
  value?: Fig;
  liquidity?: Fig;
  poolName?: string;
  poolCreatedAt?: string;
  stable: boolean;
}

export type Status = "pass" | "breach" | "unknown";

export interface PolicyFigs {
  burn: Fig;
  minRunway: Fig;
  maxPct: Fig;
  minLiq: Fig;
}

export function policyFigs(p: Policy): PolicyFigs {
  const f = (key: string, v: number) => fig(`policy ${key}`, v, [{ kind: "policy", key }]);
  return {
    burn: f("monthly_burn_usd", p.monthly_burn_usd),
    minRunway: f("min_runway_months", p.min_runway_months),
    maxPct: f("max_single_token_pct", p.max_single_token_pct),
    minLiq: f("min_pool_liquidity_usd", p.min_pool_liquidity_usd),
  };
}

export interface RunwayCheck {
  id: "runway";
  status: Status;
  stableUsd: Fig;
  runway: Fig;
  target: PolicyFigs["minRunway"];
  unpricedStables: string[];
}
export interface ConcentrationRow {
  row: Row;
  pct: Fig;
  breach: boolean;
}
export interface ConcentrationCheck {
  id: "concentration";
  status: Status;
  total: Fig;
  limit: Fig;
  rows: ConcentrationRow[];
}
export interface LiquidityRow {
  row: Row;
  breach: boolean;
  missing: boolean;
  /** The top pool is younger than MIN_POOL_AGE_DAYS, so its reserve figure is not trusted. */
  tooNew: boolean;
  poolAgeDays?: number;
}
export interface LiquidityCheck {
  id: "liquidity";
  status: Status;
  limit: Fig;
  rows: LiquidityRow[];
  evaluated: boolean;
}

export interface Evaluation {
  runway: RunwayCheck;
  concentration: ConcentrationCheck;
  liquidity: LiquidityCheck;
  unpriced: Row[];
  total: Fig;
}

const ZERO = () => fig("zero", 0, []);

export function buildRows(
  holdings: { mint: string; native: boolean; amount: Fig }[],
  info: Map<string, { price?: Fig; change24h?: Fig; liquidity?: Fig; poolName?: string; poolCreatedAt?: string; symbol?: string }>,
  stableMints: string[],
): Row[] {
  const stables = new Set(stableMints);
  return holdings.map((h) => {
    const i = info.get(h.mint) ?? {};
    const symbol = KNOWN_SYMBOLS[h.mint] ?? i.symbol;
    const label = h.native ? "SOL (native)" : h.mint === "So11111111111111111111111111111111111111112" ? "wSOL (token account)" : symbol ?? shortMint(h.mint);
    const row: Row = {
      mint: h.mint,
      native: h.native,
      label,
      amount: h.amount,
      price: i.price,
      change24h: i.change24h,
      liquidity: i.liquidity,
      poolName: i.poolName,
      poolCreatedAt: i.poolCreatedAt,
      stable: stables.has(h.mint),
    };
    if (i.price) {
      row.value = derive(`${label} value (USD)`, h.amount.v * i.price.v, [h.amount, i.price], `${fmtAmount(h.amount.v)} × ${fmtUsd(i.price.v)}`);
    }
    return row;
  });
}

/** A pool newer than this can report any reserve it likes (one side is often a worthless token). */
export const MIN_POOL_AGE_DAYS = 7;

export function evaluate(rows: Row[], pf: PolicyFigs, liquidityAvailable: boolean, now: Date = new Date()): Evaluation {
  const priced = rows.filter((r) => r.value && r.value.v > 0);
  const unpriced = rows.filter((r) => !r.value);
  const total = sum("total priced value (USD)", priced.map((r) => r.value!), "sum of priced holdings");

  // 1. Runway: stablecoin value / monthly burn.
  const stableRows = rows.filter((r) => r.stable);
  const unpricedStables = stableRows.filter((r) => !r.value).map((r) => r.label);
  const stableUsd = stableRows.length
    ? sum("stablecoin value (USD)", stableRows.filter((r) => r.value).map((r) => r.value!), "sum of stablecoin holdings")
    : ZERO();
  const runwayV = stableUsd.v / pf.burn.v;
  const runway = derive("runway (months)", runwayV, [stableUsd, pf.burn], `${fmtUsd(stableUsd.v)} / ${fmtUsd(pf.burn.v)}`);
  const runwayStatus: Status = unpricedStables.length ? "unknown" : runwayV >= pf.minRunway.v ? "pass" : "breach";

  // 2. Concentration: non-stable priced token value / total priced value.
  const nonStable = priced.filter((r) => !r.stable);
  const concRows: ConcentrationRow[] = nonStable.map((r) => {
    const pct = derive(`${r.label} share of total (%)`, (r.value!.v / total.v) * 100, [r.value!, total], `${fmtUsd(r.value!.v)} / ${fmtUsd(total.v)} × 100`);
    return { row: r, pct, breach: pct.v > pf.maxPct.v };
  });
  const concStatus: Status = total.v <= 0 ? "unknown" : concRows.some((c) => c.breach) ? "breach" : "pass";

  // 3. Liquidity: top-pool reserve for every priced held token.
  const liqRows: LiquidityRow[] = priced.map((r) => {
    const created = r.poolCreatedAt ? Date.parse(r.poolCreatedAt) : NaN;
    const poolAgeDays = Number.isFinite(created) ? (now.getTime() - created) / 86_400_000 : undefined;
    return {
      row: r,
      missing: !r.liquidity,
      // A reserve below the minimum is a breach at any pool age; one above it only counts from a pool old enough to trust.
      tooNew: !!r.liquidity && poolAgeDays !== undefined && poolAgeDays < MIN_POOL_AGE_DAYS,
      poolAgeDays,
      breach: !!r.liquidity && r.liquidity.v < pf.minLiq.v,
    };
  });
  const liqStatus: Status = !liquidityAvailable
    ? "unknown"
    : liqRows.some((l) => l.breach)
      ? "breach"
      : liqRows.some((l) => l.missing || l.tooNew)
        ? "unknown"
        : "pass";

  return {
    runway: { id: "runway", status: runwayStatus, stableUsd, runway, target: pf.minRunway, unpricedStables },
    concentration: { id: "concentration", status: concStatus, total, limit: pf.maxPct, rows: concRows },
    liquidity: { id: "liquidity", status: liqStatus, limit: pf.minLiq, rows: liqRows, evaluated: liquidityAvailable },
    unpriced,
    total,
  };
}

// ---------- rebalance proposal (arithmetic only; text, never a transaction) ----------

export interface Sell {
  row: Row;
  usd: Fig;
  tokens: Fig;
  reasons: string[];
}
export interface Proposal {
  needed: boolean;
  sells: Sell[];
  destination: string;
  /** Runway shortfall that selling cannot cover, if any. */
  unrestorable?: Fig;
  stableAfter?: Fig;
  runwayAfter?: Fig;
}

export function propose(ev: Evaluation, rows: Row[], pf: PolicyFigs, stableMints: string[]): Proposal {
  const heldStable = rows.find((r) => r.stable && r.value);
  const destMint = heldStable?.mint ?? stableMints[0] ?? USDC;
  const destination = KNOWN_SYMBOLS[destMint] ?? shortMint(destMint);
  const concBreach = ev.concentration.rows.filter((c) => c.breach);
  const runwayBreach = ev.runway.status === "breach";
  if (!concBreach.length && !runwayBreach) return { needed: false, sells: [], destination };

  const usdSold = new Map<Row, { usd: Fig; reasons: string[] }>();
  const addSell = (row: Row, usd: Fig, reason: string) => {
    const cur = usdSold.get(row);
    if (!cur) usdSold.set(row, { usd, reasons: [reason] });
    else usdSold.set(row, { usd: derive(usd.label, cur.usd.v + usd.v, [cur.usd, usd], `${fmtUsd(cur.usd.v)} + ${fmtUsd(usd.v)}`), reasons: [...cur.reasons, reason] });
  };

  // Step 1: trim each over-limit token back to the cap (selling into a stablecoin keeps the total unchanged).
  let stableAfter = ev.runway.stableUsd;
  for (const c of concBreach) {
    const cap = (ev.concentration.total.v * pf.maxPct.v) / 100;
    const excess = derive(
      `${c.row.label} excess over cap (USD)`,
      c.row.value!.v - cap,
      [c.row.value!, ev.concentration.total, pf.maxPct],
      `${fmtUsd(c.row.value!.v)} − ${fmtUsd(ev.concentration.total.v)} × ${fmtPct(pf.maxPct.v)}`,
    );
    addSell(c.row, excess, "restore the single-token cap");
    stableAfter = derive("stablecoin value after sells (USD)", stableAfter.v + excess.v, [stableAfter, excess], `${fmtUsd(stableAfter.v)} + ${fmtUsd(excess.v)}`);
  }

  // Step 2: if runway is still short, sell the largest remaining non-stable positions.
  let unrestorable: Fig | undefined;
  const targetUsd = derive("stablecoin value needed (USD)", pf.minRunway.v * pf.burn.v, [pf.minRunway, pf.burn], `${fmtMonths(pf.minRunway.v)} × ${fmtUsd(pf.burn.v)}`);
  if (stableAfter.v < targetUsd.v) {
    let shortfall = derive("runway shortfall (USD)", targetUsd.v - stableAfter.v, [targetUsd, stableAfter], `${fmtUsd(targetUsd.v)} − ${fmtUsd(stableAfter.v)}`);
    const candidates = rows
      .filter((r) => r.value && !r.stable)
      .map((r) => ({ r, left: r.value!.v - (usdSold.get(r)?.usd.v ?? 0) }))
      .sort((a, b) => b.left - a.left);
    for (const { r, left } of candidates) {
      if (shortfall.v <= 0) break;
      if (left <= 0) continue;
      const takeV = Math.min(shortfall.v, left);
      const take = derive(`${r.label} sale for runway (USD)`, takeV, [shortfall, r.value!], `min(${fmtUsd(shortfall.v)} shortfall, ${fmtUsd(left)} position left)`);
      addSell(r, take, "restore minimum runway");
      shortfall = derive("runway shortfall (USD)", shortfall.v - takeV, [shortfall, take], `${fmtUsd(shortfall.v)} − ${fmtUsd(takeV)}`);
      stableAfter = derive("stablecoin value after sells (USD)", stableAfter.v + takeV, [stableAfter, take], `${fmtUsd(stableAfter.v)} + ${fmtUsd(takeV)}`);
    }
    if (shortfall.v > 0.005) unrestorable = shortfall;
  }

  const sells: Sell[] = [...usdSold.entries()]
    .filter(([, s]) => s.usd.v > 0.005)
    .map(([row, s]) => {
      const raw = s.usd.v / row.price!.v;
      const tokens = Math.min(raw, row.amount.v);
      return {
        row,
        usd: s.usd,
        reasons: s.reasons,
        tokens: derive(`${row.label} to sell`, tokens, [s.usd, row.price!, row.amount], `${fmtUsd(s.usd.v)} / ${fmtUsd(row.price!.v)}`),
      };
    })
    .sort((a, b) => b.usd.v - a.usd.v);

  const runwayAfter = derive("runway after sells (months)", stableAfter.v / pf.burn.v, [stableAfter, pf.burn], `${fmtUsd(stableAfter.v)} / ${fmtUsd(pf.burn.v)}`);
  return { needed: true, sells, destination, unrestorable, stableAfter, runwayAfter };
}
