// CoinGecko pricing + liquidity for Solana mints.
//
// Endpoints (confirmed against docs.coingecko.com on 2026-12-02, see README):
//   onchain price      GET /onchain/simple/networks/solana/token_price/{mints}
//                        ?include_24hr_price_change=true
//   onchain liquidity  GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools
//   keyless fallback   GET /simple/token_price/solana?contract_addresses={mint}&vs_currencies=usd&include_24hr_change=true
//
// Observed on 2026-12-02: every /onchain/* path answers 401 without a key, so
// the keyless fallback (price + 24h change only, one mint per request) is what
// runs when no key is set. It has no liquidity data.

import { fig, type Fig } from "./fig.ts";
import type { CallRecord, Ledger } from "./ledger.ts";

export const PRO_BASE = "https://pro-api.coingecko.com/api/v3";
export const PUBLIC_BASE = "https://api.coingecko.com/api/v3";
const NETWORK = "solana";
/** Smallest documented per-request cap across plans for the onchain endpoints. */
const ONCHAIN_CHUNK = 30;

export type Mode = "onchain-pro" | "onchain-demo" | "keyless-simple";

export interface PriceInfo {
  price?: Fig;
  change24h?: Fig;
  liquidity?: Fig;
  poolName?: string;
  /** ISO time the top pool was created; used to distrust brand-new pools. */
  poolCreatedAt?: string;
  symbol?: string;
  name?: string;
}

export interface PriceResult {
  mode: Mode;
  info: Map<string, PriceInfo>;
  notices: string[];
  liquidityAvailable: boolean;
  /** Plain-language description of how prices were obtained. */
  modeNote: string;
}

export interface CgConfig {
  apiKey?: string;
  /** "pro" (default) or "demo": which key type COINGECKO_API_KEY is. */
  plan?: "pro" | "demo";
}

const chunk = <T>(xs: T[], n: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += n) out.push(xs.slice(i, i + n));
  return out;
};

function call(rec: CallRecord, field: string, path: string) {
  return { kind: "call" as const, call: rec.id, field, path };
}

// ---------- pure parsers (exported for tests) ----------

export function parseOnchainSimplePrice(json: any, rec: CallRecord, mint: string, info: PriceInfo): void {
  const attrs = json?.data?.attributes;
  const p = attrs?.token_prices?.[mint];
  if (p !== undefined && p !== null && Number.isFinite(Number(p))) {
    info.price = fig("price (USD)", Number(p), [call(rec, "data.attributes.token_prices[<mint>]", `data.attributes.token_prices.${mint}`)]);
  }
  const c = attrs?.h24_price_change_percentage?.[mint];
  if (c !== undefined && c !== null && Number.isFinite(Number(c))) {
    info.change24h = fig("24h price change (%)", Number(c), [
      call(rec, "data.attributes.h24_price_change_percentage[<mint>]", `data.attributes.h24_price_change_percentage.${mint}`),
    ]);
  }
}

export function parseTokensMulti(json: any, rec: CallRecord): Map<string, PriceInfo> {
  const out = new Map<string, PriceInfo>();
  const included: any[] = Array.isArray(json?.included) ? json.included : [];
  (Array.isArray(json?.data) ? json.data : []).forEach((tok: any, di: number) => {
    const mint = tok?.attributes?.address;
    if (!mint) return;
    const info: PriceInfo = { symbol: tok.attributes.symbol, name: tok.attributes.name };
    const poolId = tok?.relationships?.top_pools?.data?.[0]?.id;
    const pi = included.findIndex((x) => x?.id === poolId && x?.type === "pool");
    const reserve = pi >= 0 ? included[pi]?.attributes?.reserve_in_usd : undefined;
    if (reserve !== undefined && reserve !== null && Number.isFinite(Number(reserve))) {
      info.liquidity = fig("top pool liquidity (USD)", Number(reserve), [
        call(rec, "included[<top pool>].attributes.reserve_in_usd", `included[${pi}].attributes.reserve_in_usd`),
      ]);
      info.poolName = included[pi]?.attributes?.name;
      const created = included[pi]?.attributes?.pool_created_at;
      if (typeof created === "string") info.poolCreatedAt = created;
    }
    void di;
    out.set(mint, info);
  });
  return out;
}

export function parseKeylessSimple(json: any, rec: CallRecord, mint: string, info: PriceInfo): void {
  const row = json?.[mint];
  if (!row) return;
  if (Number.isFinite(row.usd)) info.price = fig("price (USD)", row.usd, [call(rec, "<mint>.usd", `${mint}.usd`)]);
  if (Number.isFinite(row.usd_24h_change)) {
    info.change24h = fig("24h price change (%)", row.usd_24h_change, [call(rec, "<mint>.usd_24h_change", `${mint}.usd_24h_change`)]);
  }
}

// ---------- orchestration ----------

function errMsg(rec: CallRecord): string {
  const r = rec.response as any;
  return r?.status?.error_message ?? r?.error ?? `HTTP ${rec.status}`;
}

export async function fetchPrices(ledger: Ledger, mints: string[], cfg: CgConfig, sleep: (ms: number) => Promise<void>): Promise<PriceResult> {
  const info = new Map<string, PriceInfo>();
  mints.forEach((m) => info.set(m, {}));
  const notices: string[] = [];

  if (cfg.apiKey) {
    const plan = cfg.plan ?? "pro";
    const base = plan === "pro" ? PRO_BASE : PUBLIC_BASE;
    const header = { [plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: cfg.apiKey };
    const auth = plan === "pro" ? "coingecko-pro-key" : "coingecko-demo-key";
    let priced = false;
    let liquidity = false;
    for (const part of chunk(mints, ONCHAIN_CHUNK)) {
      const joined = part.join(",");
      const pr = await ledger.request({
        kind: "coingecko",
        label: "onchain token price",
        method: "GET",
        url: `${base}/onchain/simple/networks/${NETWORK}/token_price/${joined}?include_24hr_price_change=true`,
        headers: header,
        auth,
      });
      if (pr.ok) {
        priced = true;
        for (const m of part) parseOnchainSimplePrice(pr.response, pr, m, info.get(m)!);
      } else {
        notices.push(`CoinGecko onchain price request failed (${errMsg(pr)}); affected tokens are shown as unpriced.`);
      }
      const tk = await ledger.request({
        kind: "coingecko",
        label: "onchain tokens (top pool liquidity)",
        method: "GET",
        url: `${base}/onchain/networks/${NETWORK}/tokens/multi/${joined}?include=top_pools`,
        headers: header,
        auth,
      });
      if (tk.ok) {
        liquidity = true;
        for (const [m, t] of parseTokensMulti(tk.response, tk)) {
          const cur = info.get(m);
          if (!cur) continue;
          cur.liquidity = t.liquidity;
          cur.poolName = t.poolName;
          cur.poolCreatedAt = t.poolCreatedAt;
          cur.symbol = t.symbol;
          cur.name = t.name;
        }
      } else {
        notices.push(`CoinGecko onchain token/pool request failed (${errMsg(tk)}); liquidity is unknown for those tokens.`);
      }
    }
    if (priced) {
      return {
        mode: plan === "pro" ? "onchain-pro" : "onchain-demo",
        info,
        notices,
        liquidityAvailable: liquidity,
        modeNote: `CoinGecko onchain endpoints on ${base} with a ${plan} API key.`,
      };
    }
    notices.push("The keyed onchain price call did not succeed; falling back to the keyless public endpoint.");
  }

  // No key (or keyed call failed): try the documented keyless onchain path once, as specified.
  // Observed 2026-12-02: it answers 401. Record the refusal, then use the keyless simple price endpoint.
  if (!cfg.apiKey) {
    const probe = await ledger.request({
      kind: "coingecko",
      label: "onchain token price (keyless attempt)",
      method: "GET",
      url: `${PUBLIC_BASE}/onchain/simple/networks/${NETWORK}/token_price/${mints.slice(0, ONCHAIN_CHUNK).join(",")}?include_24hr_price_change=true`,
      auth: "none",
      maxAttempts: 2,
    });
    if (probe.ok && mints.length <= ONCHAIN_CHUNK) {
      // CoinGecko has opened the keyless onchain path: use it.
      for (const m of mints) parseOnchainSimplePrice(probe.response, probe, m, info.get(m)!);
      notices.push("Keyless onchain price endpoint answered; no liquidity data without a key.");
      return {
        mode: "keyless-simple",
        info,
        notices,
        liquidityAvailable: false,
        modeNote: `Keyless CoinGecko onchain price endpoint on ${PUBLIC_BASE}.`,
      };
    }
    notices.push(
      `No COINGECKO_API_KEY set. The keyless onchain price endpoint refused the request (${errMsg(probe)}), so prices come from the keyless /simple/token_price endpoint instead.`,
    );
  }

  for (const m of mints) {
    const rec = await ledger.request({
      kind: "coingecko",
      label: "simple token price (keyless)",
      method: "GET",
      url: `${PUBLIC_BASE}/simple/token_price/${NETWORK}?contract_addresses=${m}&vs_currencies=usd&include_24hr_change=true`,
      auth: "none",
    });
    if (rec.ok) parseKeylessSimple(rec.response, rec, m, info.get(m)!);
    else notices.push(`Keyless price request for ${m} failed (${errMsg(rec)}); shown as unpriced.`);
    await sleep(2500);
  }
  notices.push(
    "Pool liquidity is not available without a CoinGecko API key (onchain endpoints require one), so the liquidity check is not evaluated.",
  );
  return {
    mode: "keyless-simple",
    info,
    notices,
    liquidityAvailable: false,
    modeNote: `Keyless CoinGecko /simple/token_price on ${PUBLIC_BASE} (one mint per request).`,
  };
}
