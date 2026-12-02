# Treasury memo: CvPL…pdTu

Wallet `CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu` on Solana. Generated 2026-12-02T13:15:49.302Z.
Holdings read from api.mainnet-beta.solana.com at slot 476581150. Keyless CoinGecko /simple/token_price on https://api.coingecko.com/api/v3 (one mint per request).

## Policy checks

### Runway: BREACH

Stablecoins are worth $19,101.59[^1][^2]. At the policy burn that is 4.78 months[^1][^2][^3] of runway, against a minimum of 6.00 months[^4].

### Single-token exposure: BREACH

Total priced value is $48,028.80[^1][^2][^5][^6][^7][^8][^9]. The cap for any one non-stable token is 30.00%[^10].

| Token | Share of total | Result |
|---|---|---|
| JitoSOL | 53.29%[^1][^2][^5][^6][^7][^8][^9] | over cap |
| SOL (native) | 6.94%[^1][^2][^5][^6][^7][^8][^9] | within cap |
| 7atg…cFv1 | 0.00%[^1][^2][^5][^6][^7][^8][^9] | within cap |

### Pool liquidity: NOT EVALUATED

Not evaluated: pool liquidity needs a CoinGecko API key (the onchain endpoints refuse keyless requests).

## Holdings

| Token | Mint | Amount | Price | 24h | Value |
|---|---|---|---|---|---|
| JitoSOL | `J1to…GCPn` | 270.10792[^1] | $94.76[^7] | -2.12%[^11] | $25,595.43[^1][^7] |
| USDC (stable) | `EPjF…Dt1v` | 19,112.183031[^1] | $0.9994[^2] | -0.01%[^12] | $19,101.59[^1][^2] |
| SOL (native) | `So11…1112` | 46.242393[^5] | $72.05[^6] | -2.34%[^13] | $3,331.76[^5][^6] |
| 7atg…cFv1 | `7atg…cFv1` | 960,000[^8] | $1.2e-8[^9] | -11.80%[^14] | $0.0115[^8][^9] |
| EHi5…QTFv | `EHi5…QTFv` | 1[^1] | unpriced | n/a | unpriced |
| 8PSv…8weE | `8PSv…8weE` | 13.000009[^1] | unpriced | n/a | unpriced |
| STEA…D3rG | `STEA…D3rG` | 103,639.665[^1] | unpriced | n/a | unpriced |
| GPmt…vXMq | `GPmt…vXMq` | 10[^1] | unpriced | n/a | unpriced |
| dfxQ…iLtw | `dfxQ…iLtw` | 42,792.582009[^1] | unpriced | n/a | unpriced |

5 holding(s) have no CoinGecko price and are left out of every total.

5 empty token account(s) were skipped.

## Draft rebalance proposal

This is a draft for a human to review. Nothing was signed or sent.

| Sell | Amount | Value | Into | Why |
|---|---|---|---|---|
| JitoSOL | 118.053898[^1][^2][^5][^6][^7][^8][^9][^10] | $11,186.79[^1][^2][^5][^6][^7][^8][^9][^10] | USDC | restore the single-token cap |

After these sells, stablecoins would be $30,288.38[^1][^2][^5][^6][^7][^8][^9][^10], or 7.57 months[^1][^2][^3][^5][^6][^7][^8][^9][^10] of runway, before fees and slippage.

Pool depth was not checked, so these sizes may not be executable at the quoted prices.


## Notices

- No COINGECKO_API_KEY set. The keyless onchain price endpoint refused the request (Requests without API key are not allowed for this endpoint. Sign up for an API plan at: https://www.coingecko.com/en/api/pricing.), so prices come from the keyless /simple/token_price endpoint instead.
- Pool liquidity is not available without a CoinGecko API key (onchain endpoints require one), so the liquidity check is not evaluated.

## Sources

Price data: Powered by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data provided by GeckoTerminal. Balances: Solana JSON-RPC.

[^1]: getTokenAccountsByOwner (spl-token): POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu",{"programId":"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"},{"encoding":"jsonParsed"}], fetched 2026-12-02T13:13:25.748Z (call C2), field `result.value[*].account.data.parsed.info.tokenAmount.uiAmountString`.
[^2]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:44.140Z (call C14), field `<mint>.usd`.
[^3]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `monthly_burn_usd`.
[^4]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `min_runway_months`.
[^5]: getBalance: POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu"], fetched 2026-12-02T13:13:25.665Z (call C1), field `result.value (lamports)`.
[^6]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=So11111111111111111111111111111111111111112&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:13:25.927Z (call C5), field `<mint>.usd`.
[^7]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:41.506Z (call C13), field `<mint>.usd`.
[^8]: getTokenAccountsByOwner (token-2022): POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu",{"programId":"TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"},{"encoding":"jsonParsed"}], fetched 2026-12-02T13:13:25.772Z (call C3), field `result.value[*].account.data.parsed.info.tokenAmount.uiAmountString`.
[^9]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=7atgF8KQo4wJrD5ATGX7t1V2zVvykPJbFfNeVf1icFv1&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:46.692Z (call C15), field `<mint>.usd`.
[^10]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `max_single_token_pct`.
[^11]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:41.506Z (call C13), field `<mint>.usd_24h_change`.
[^12]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:44.140Z (call C14), field `<mint>.usd_24h_change`.
[^13]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=So11111111111111111111111111111111111111112&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:13:25.927Z (call C5), field `<mint>.usd_24h_change`.
[^14]: simple token price (keyless): GET https://api.coingecko.com/api/v3/simple/token_price/solana?contract_addresses=7atgF8KQo4wJrD5ATGX7t1V2zVvykPJbFfNeVf1icFv1&vs_currencies=usd&include_24hr_change=true, fetched 2026-12-02T13:15:46.692Z (call C15), field `<mint>.usd_24h_change`.
