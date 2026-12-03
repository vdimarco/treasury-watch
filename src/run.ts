// One full pass: holdings -> prices -> policy -> proposal -> report.

import { fetchPrices, type CgConfig } from "./coingecko.ts";
import { Ledger, redactUrl, type Deps } from "./ledger.ts";
import { allowedFigures, type Report } from "./memo.ts";
import { narrate } from "./narrate.ts";
import { buildRows, evaluate, policyFigs, propose, type LoadedPolicy } from "./policy.ts";
import { getHoldings } from "./solana.ts";

export interface RunOptions {
  address: string;
  policy: LoadedPolicy;
  rpcUrl: string;
  coingecko: CgConfig;
  narrate?: boolean;
  anthropicKey?: string;
}

export async function runOnce(opts: RunOptions, deps: Deps): Promise<Report> {
  const ledger = new Ledger(deps);
  const h = await getHoldings(ledger, opts.rpcUrl, opts.address);
  const mints = [...new Set(h.holdings.map((x) => x.mint))];
  const prices = await fetchPrices(ledger, mints, opts.coingecko, deps.sleep);

  // Native SOL and a wrapped-SOL token account share a mint; both rows get the same price.
  const rows = buildRows(h.holdings, prices.info, opts.policy.policy.stablecoin_mints);
  const pf = policyFigs(opts.policy.policy);
  const evaluation = evaluate(rows, pf, prices.liquidityAvailable, deps.now());
  const proposal = propose(evaluation, rows, pf, opts.policy.policy.stablecoin_mints);

  const report: Report = {
    address: opts.address,
    generatedAt: deps.now().toISOString(),
    rpcHost: new URL(redactUrl(opts.rpcUrl, { maskPath: true })).host,
    slot: h.slot,
    emptyAccounts: h.emptyAccounts,
    priceModeNote: prices.modeNote,
    liquidityAvailable: prices.liquidityAvailable,
    notices: prices.notices,
    rows,
    evaluation,
    proposal,
    policy: { path: opts.policy.path, sha256: opts.policy.sha256 },
    calls: ledger.calls,
  };

  if (opts.narrate) {
    const n = await narrate(
      {
        statuses: statusLine(report),
        figures: allowedFigures(report),
        sells: proposal.sells.map((s) => `${s.row.label}: ${s.reasons.join("; ")}`),
      },
      opts.anthropicKey,
      deps.fetch,
    );
    report.narration = n.text;
    report.narrationNotice = n.notice;
  }
  return report;
}

export function statusLine(r: Report): Record<string, string> {
  return {
    runway: r.evaluation.runway.status,
    concentration: r.evaluation.concentration.status,
    liquidity: r.evaluation.liquidity.status,
  };
}
