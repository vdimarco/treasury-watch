// Reads holdings for one address from a Solana JSON-RPC endpoint.
// Methods used: getBalance, getTokenAccountsByOwner (jsonParsed) for both token programs.

import { derive, fig, type Fig } from "./fig.ts";
import type { CallRecord, Ledger } from "./ledger.ts";

export const DEFAULT_RPC = "https://api.mainnet-beta.solana.com";
export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function assertAddress(a: string): void {
  if (!BASE58.test(a)) throw new Error(`"${a}" does not look like a Solana address (base58, 32-44 chars)`);
}

export interface Holding {
  mint: string;
  /** Native SOL is reported as the wrapped-SOL mint so it can be priced. */
  native: boolean;
  amount: Fig;
  decimals: number;
  accounts: number;
  program: "native" | "spl-token" | "token-2022";
}

export interface HoldingsResult {
  holdings: Holding[];
  emptyAccounts: number;
  slot?: number;
}

function rpcBody(method: string, params: unknown[]) {
  return { jsonrpc: "2.0", id: 1, method, params };
}

function errOf(rec: CallRecord): string {
  const r = rec.response as { error?: { message?: string } };
  return r?.error?.message ?? `HTTP ${rec.status}`;
}

export async function getHoldings(ledger: Ledger, rpcUrl: string, address: string): Promise<HoldingsResult> {
  assertAddress(address);
  const holdings: Holding[] = [];
  let slot: number | undefined;

  const bal = await ledger.request({
    kind: "solana-rpc",
    label: "getBalance",
    method: "POST",
    url: rpcUrl,
    maskPath: true,
    body: rpcBody("getBalance", [address]),
    auth: "none",
  });
  if (!bal.ok || (bal.response as any)?.error) throw new Error(`getBalance failed: ${errOf(bal)}`);
  const lamports = (bal.response as any).result.value as number;
  slot = (bal.response as any).result?.context?.slot;
  holdings.push({
    mint: WSOL_MINT,
    native: true,
    decimals: 9,
    accounts: 1,
    program: "native",
    amount: fig(
      "SOL balance",
      lamports / 1e9,
      [{ kind: "call", call: bal.id, field: "result.value (lamports)", path: "result.value" }],
      "lamports / 1e9",
    ),
  });

  let emptyAccounts = 0;
  for (const [program, name] of [
    [TOKEN_PROGRAM, "spl-token"],
    [TOKEN_2022_PROGRAM, "token-2022"],
  ] as const) {
    const rec = await ledger.request({
      kind: "solana-rpc",
      label: `getTokenAccountsByOwner (${name})`,
      method: "POST",
      url: rpcUrl,
      maskPath: true,
      body: rpcBody("getTokenAccountsByOwner", [address, { programId: program }, { encoding: "jsonParsed" }]),
      auth: "none",
    });
    if (!rec.ok || (rec.response as any)?.error) throw new Error(`getTokenAccountsByOwner (${name}) failed: ${errOf(rec)}`);
    const value = ((rec.response as any).result?.value ?? []) as any[];
    const byMint = new Map<string, { idx: number; ui: number; decimals: number }[]>();
    value.forEach((acc, idx) => {
      const info = acc?.account?.data?.parsed?.info;
      if (!info?.mint || !info?.tokenAmount) return;
      const ui = Number(info.tokenAmount.uiAmountString ?? info.tokenAmount.uiAmount ?? 0);
      if (!(ui > 0)) {
        emptyAccounts++;
        return;
      }
      const list = byMint.get(info.mint) ?? [];
      list.push({ idx, ui, decimals: info.tokenAmount.decimals });
      byMint.set(info.mint, list);
    });
    for (const [mint, accs] of byMint) {
      const parts = accs.map((a) =>
        fig(
          "token balance",
          a.ui,
          [
            {
              kind: "call",
              call: rec.id,
              field: "result.value[*].account.data.parsed.info.tokenAmount.uiAmountString",
              path: `result.value[${a.idx}].account.data.parsed.info.tokenAmount.uiAmountString`,
            },
          ],
        ),
      );
      const total = parts.reduce((s, p) => s + p.v, 0);
      holdings.push({
        mint,
        native: false,
        decimals: accs[0]!.decimals,
        accounts: accs.length,
        program: name,
        amount: parts.length === 1 ? parts[0]! : derive("token balance", total, parts, `sum of ${parts.length} token accounts`),
      });
    }
  }
  return { holdings, emptyAccounts, slot };
}
