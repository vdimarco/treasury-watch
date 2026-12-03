// Deterministic Markdown memo. Every number is printed through Footnotes.num(),
// so a figure cannot appear without the call (URL + fetch time) behind it.

import { fmtAmount, fmtMonths, fmtPct, fmtUsd, shortMint, type Fig, type Ref } from "./fig.ts";
import type { CallRecord } from "./ledger.ts";
import type { Evaluation, Proposal, Row, Status } from "./policy.ts";

export interface Report {
  address: string;
  generatedAt: string;
  rpcHost: string;
  slot?: number;
  emptyAccounts: number;
  priceModeNote: string;
  liquidityAvailable: boolean;
  notices: string[];
  rows: Row[];
  evaluation: Evaluation;
  proposal: Proposal;
  policy: { path: string; sha256: string };
  calls: CallRecord[];
  narration?: string;
  narrationNotice?: string;
}

const STATUS_WORD: Record<Status, string> = { pass: "PASS", breach: "BREACH", unknown: "NOT EVALUATED" };

export class Footnotes {
  private ids = new Map<string, number>();
  private defs: string[] = [];
  constructor(
    private calls: CallRecord[],
    private policy: { path: string; sha256: string },
  ) {}

  private idFor(r: Ref): number {
    const key = r.kind === "call" ? `c${r.call}|${r.field}` : `p|${r.key}`;
    let id = this.ids.get(key);
    if (!id) {
      id = this.ids.size + 1;
      this.ids.set(key, id);
      this.defs.push(`[^${id}]: ${this.describe(r)}`);
    }
    return id;
  }

  private describe(r: Ref): string {
    if (r.kind === "policy") {
      return `Policy file \`${this.policy.path}\` (sha256 ${this.policy.sha256.slice(0, 12)}), field \`${r.key}\`.`;
    }
    const c = this.calls.find((x) => x.id === r.call);
    if (!c) throw new Error(`figure cites call ${r.call}, which is not in the ledger`);
    const params = c.kind === "solana-rpc" ? ` params ${JSON.stringify((c.request as any)?.params)}` : "";
    return `${c.label}: ${c.method} ${c.url}${params}, fetched ${c.fetchedAt} (call C${c.id}), field \`${r.field}\`.`;
  }

  /** Footnote markers for a figure. A figure with no source is a bug, so it throws. */
  marks(f: Fig): string {
    if (!f.refs.length) throw new Error(`figure "${f.label}" has no source`);
    const ids = [...new Set(f.refs.map((r) => this.idFor(r)))].sort((a, b) => a - b);
    return ids.map((i) => `[^${i}]`).join("");
  }

  /** The only way a number reaches the memo. */
  num(f: Fig, fmt: (v: number) => string): string {
    return `${fmt(f.v)}${this.marks(f)}`;
  }

  definitions(): string[] {
    return this.defs;
  }
}

function cell(s: string): string {
  return s.replace(/\|/g, "\\|");
}

export function renderMemo(r: Report): string {
  const fn = new Footnotes(r.calls, r.policy);
  const ev = r.evaluation;
  const L: string[] = [];

  L.push(`# Treasury memo: ${shortMint(r.address)}`);
  L.push("");
  L.push(`Wallet \`${r.address}\` on Solana. Generated ${r.generatedAt}.`);
  L.push(`Holdings read from ${r.rpcHost}${r.slot ? ` at slot ${r.slot}` : ""}. ${r.priceModeNote}`);
  L.push("");

  if (r.narration) {
    L.push("## Summary");
    L.push("");
    L.push(r.narration);
    L.push("");
  } else if (r.narrationNotice) {
    L.push(`> ${r.narrationNotice}`);
    L.push("");
  }

  L.push("## Policy checks");
  L.push("");
  // Runway
  const rw = ev.runway;
  L.push(`### Runway: ${STATUS_WORD[rw.status]}`);
  L.push("");
  if (rw.status === "unknown") {
    L.push(`Not evaluated: no price for ${rw.unpricedStables.join(", ")}.`);
  } else if (rw.stableUsd.refs.length === 0) {
    L.push(`The wallet holds no stablecoins on the policy list, so runway is zero against a minimum of ${fn.num(rw.target, fmtMonths)}.`);
  } else {
    L.push(
      `Stablecoins are worth ${fn.num(rw.stableUsd, fmtUsd)}. At the policy burn that is ${fn.num(rw.runway, fmtMonths)} of runway, against a minimum of ${fn.num(rw.target, fmtMonths)}.`,
    );
  }
  L.push("");

  // Concentration
  const cc = ev.concentration;
  L.push(`### Single-token exposure: ${STATUS_WORD[cc.status]}`);
  L.push("");
  if (cc.status === "unknown") {
    L.push("Not evaluated: nothing in the wallet could be priced.");
  } else {
    L.push(`Total priced value is ${fn.num(cc.total, fmtUsd)}. The cap for any one non-stable token is ${fn.num(cc.limit, fmtPct)}.`);
    L.push("");
    if (cc.rows.length) {
      L.push("| Token | Share of total | Result |");
      L.push("|---|---|---|");
      for (const c of [...cc.rows].sort((a, b) => b.pct.v - a.pct.v)) {
        L.push(`| ${cell(c.row.label)} | ${fn.num(c.pct, fmtPct)} | ${c.breach ? "over cap" : "within cap"} |`);
      }
    } else L.push("No priced non-stable tokens.");
  }
  L.push("");

  // Liquidity
  const lq = ev.liquidity;
  L.push(`### Pool liquidity: ${STATUS_WORD[lq.status]}`);
  L.push("");
  if (!lq.evaluated) {
    L.push("Not evaluated: pool liquidity needs a CoinGecko API key (the onchain endpoints refuse keyless requests).");
  } else {
    L.push(`Minimum top-pool liquidity for a held token is ${fn.num(lq.limit, fmtUsd)}.`);
    L.push("");
    L.push("| Token | Top pool | Liquidity | Result |");
    L.push("|---|---|---|---|");
    for (const l of lq.rows) {
      const liq = l.row.liquidity ? fn.num(l.row.liquidity, fmtUsd) : "no data";
      L.push(`| ${cell(l.row.label)} | ${cell(l.row.poolName ?? "n/a")} | ${liq} | ${l.missing ? "unknown" : l.breach ? "below minimum" : l.tooNew ? `not trusted: pool is ${Math.max(0, Math.floor(l.poolAgeDays ?? 0))} day(s) old` : "ok"} |`);
    }
  }
  L.push("");

  // Holdings
  L.push("## Holdings");
  L.push("");
  L.push("| Token | Mint | Amount | Price | 24h | Value |");
  L.push("|---|---|---|---|---|---|");
  const sorted = [...r.rows].sort((a, b) => (b.value?.v ?? -1) - (a.value?.v ?? -1));
  for (const row of sorted) {
    L.push(
      `| ${cell(row.label)}${row.stable ? " (stable)" : ""} | \`${shortMint(row.mint)}\` | ${fn.num(row.amount, fmtAmount)} | ${
        row.price ? fn.num(row.price, fmtUsd) : "unpriced"
      } | ${row.change24h ? fn.num(row.change24h, fmtPct) : "n/a"} | ${row.value ? fn.num(row.value, fmtUsd) : "unpriced"} |`,
    );
  }
  L.push("");
  if (ev.unpriced.length) {
    L.push(`${ev.unpriced.length} holding(s) have no CoinGecko price and are left out of every total.`);
    L.push("");
  }
  if (r.emptyAccounts) {
    L.push(`${r.emptyAccounts} empty token account(s) were skipped.`);
    L.push("");
  }

  // Proposal
  L.push("## Draft rebalance proposal");
  L.push("");
  const p = r.proposal;
  if (!p.needed) {
    L.push("No rebalance is needed: no check is in breach.");
  } else {
    L.push("This is a draft for a human to review. Nothing was signed or sent.");
    L.push("");
    if (p.sells.length) {
      L.push(`| Sell | Amount | Value | Into | Why |`);
      L.push("|---|---|---|---|---|");
      for (const s of p.sells) {
        L.push(`| ${cell(s.row.label)} | ${fn.num(s.tokens, fmtAmount)} | ${fn.num(s.usd, fmtUsd)} | ${p.destination} | ${s.reasons.join("; ")} |`);
      }
      L.push("");
    }
    if (p.stableAfter && p.runwayAfter && p.stableAfter.refs.length) {
      L.push(`After these sells, stablecoins would be ${fn.num(p.stableAfter, fmtUsd)}, or ${fn.num(p.runwayAfter, fmtMonths)} of runway, before fees and slippage.`);
      L.push("");
    }
    if (p.unrestorable) {
      L.push(`Selling every priced non-stable holding still leaves a shortfall of ${fn.num(p.unrestorable, fmtUsd)} against the runway minimum.`);
      L.push("");
    }
    if (!lq.evaluated) {
      L.push("Pool depth was not checked, so these sizes may not be executable at the quoted prices.");
      L.push("");
    }
  }
  L.push("");

  if (r.notices.length) {
    L.push("## Notices");
    L.push("");
    for (const n of r.notices) L.push(`- ${n}`);
    L.push("");
  }

  L.push("## Sources");
  L.push("");
  L.push("Price data: Powered by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data provided by GeckoTerminal. Balances: Solana JSON-RPC.");
  L.push("");
  L.push(...fn.definitions());
  L.push("");
  return L.join("\n");
}

/** The figures a summary is allowed to quote, as formatted text. */
export function allowedFigures(r: Report): string[] {
  const out = new Set<string>();
  const add = (f: Fig | undefined, fmt: (v: number) => string) => f && f.refs.length && out.add(fmt(f.v));
  const ev = r.evaluation;
  add(ev.runway.stableUsd, fmtUsd);
  add(ev.runway.runway, fmtMonths);
  add(ev.runway.target, fmtMonths);
  add(ev.concentration.total, fmtUsd);
  add(ev.concentration.limit, fmtPct);
  for (const c of ev.concentration.rows) add(c.pct, fmtPct);
  add(ev.liquidity.limit, fmtUsd);
  for (const row of r.rows) {
    add(row.value, fmtUsd);
    add(row.liquidity, fmtUsd);
  }
  for (const s of r.proposal.sells) add(s.usd, fmtUsd);
  add(r.proposal.stableAfter, fmtUsd);
  add(r.proposal.runwayAfter, fmtMonths);
  add(r.proposal.unrestorable, fmtUsd);
  return [...out];
}
