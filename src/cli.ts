#!/usr/bin/env bun
// treasury-watch <address> --policy policy.example.yaml [--out out/] [--watch 30] [--narrate]

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { realDeps } from "./ledger.ts";
import { renderMemo } from "./memo.ts";
import { loadPolicy } from "./policy.ts";
import { runOnce, statusLine, type RunOptions } from "./run.ts";
import { DEFAULT_RPC, assertAddress } from "./solana.ts";

function arg(args: string[], name: string): string | undefined {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const address = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1]?.startsWith("--") !== true) ?? args[0];
  const policyPath = arg(args, "policy");
  if (!address || address.startsWith("--") || !policyPath) {
    console.error("usage: bun run src/cli.ts <solana address> --policy <file> [--out out/] [--watch <minutes>] [--narrate]");
    process.exit(2);
  }
  assertAddress(address);
  const out = arg(args, "out") ?? "out";
  const watch = arg(args, "watch");
  const plan = process.env.COINGECKO_API_PLAN === "demo" ? "demo" : "pro";

  const opts: RunOptions = {
    address,
    policy: loadPolicy(policyPath),
    rpcUrl: process.env.SOLANA_RPC_URL || DEFAULT_RPC,
    coingecko: { apiKey: process.env.COINGECKO_API_KEY || undefined, plan },
    narrate: args.includes("--narrate"),
    anthropicKey: process.env.ANTHROPIC_API_KEY || undefined,
  };

  const once = async () => {
    const report = await runOnce(opts, realDeps);
    mkdirSync(out, { recursive: true });
    const stamp = report.generatedAt.replace(/[:.]/g, "-");
    const base = join(out, `${address.slice(0, 8)}-${stamp}`);
    writeFileSync(`${base}.md`, renderMemo(report));
    writeFileSync(`${base}.calls.json`, JSON.stringify(report.calls, null, 2));
    return { report, base };
  };

  if (!watch) {
    const { report, base } = await once();
    const s = statusLine(report);
    console.log(`runway: ${s.runway} · exposure: ${s.concentration} · liquidity: ${s.liquidity}`);
    for (const n of report.notices) console.log(`note: ${n}`);
    console.log(`memo:  ${base}.md`);
    console.log(`calls: ${base}.calls.json (${report.calls.length} requests)`);
    return;
  }

  const minutes = Number(watch);
  if (!(minutes > 0)) throw new Error("--watch needs a number of minutes above zero");
  let last = "";
  for (;;) {
    try {
      const { report, base } = await once();
      const now = JSON.stringify(statusLine(report));
      if (now !== last) {
        console.log(`${report.generatedAt} ${last ? "changed" : "first check"}: ${now} -> ${base}.md`);
        last = now;
      }
    } catch (e) {
      console.error(`${new Date().toISOString()} run failed: ${(e as Error).message}`);
    }
    await realDeps.sleep(minutes * 60_000);
  }
}

main().catch((e) => {
  console.error(String(e?.message ?? e));
  process.exit(1);
});
