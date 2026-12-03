# Treasury memo: CvPL…pdTu

Wallet `CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu` on Solana. Generated 2026-12-03T11:05:15.149Z.
Holdings read from api.mainnet-beta.solana.com at slot 476947717. CoinGecko onchain endpoints on https://pro-api.coingecko.com/api/v3 with a pro API key.

## Policy checks

### Runway: BREACH

Stablecoins are worth $19,118.76[^1][^2]. At the policy burn that is 4.78 months[^1][^2][^3] of runway, against a minimum of 6.00 months[^4].

### Single-token exposure: BREACH

Total priced value is $45,827.94[^1][^2][^5][^6]. The cap for any one non-stable token is 30.00%[^7].

| Token | Share of total | Result |
|---|---|---|
| JitoSOL | 49.85%[^1][^2][^5][^6] | over cap |
| SOL (native) | 6.56%[^1][^2][^5][^6] | within cap |
| DFX | 1.86%[^1][^2][^5][^6] | within cap |
| $CWIF | 0.00%[^1][^2][^5][^6] | within cap |

### Pool liquidity: BREACH

Minimum top-pool liquidity for a held token is $250,000.00[^8].

| Token | Top pool | Liquidity | Result |
|---|---|---|---|
| SOL (native) | MONERO / SOL | $2,038,933,259.39[^9] | not trusted: pool is 0 day(s) old |
| DFX | DFX / SOL | $15,565.53[^9] | below minimum |
| JitoSOL | JitoSOL / SOL | $3,497,959.89[^9] | ok |
| USDC | MONERO / USDC | $7,941,444,401.76[^9] | not trusted: pool is 1 day(s) old |
| $CWIF | $CWIF / SOL | $213,344.53[^9] | below minimum |

## Holdings

| Token | Mint | Amount | Price | 24h | Value |
|---|---|---|---|---|---|
| JitoSOL | `J1to…GCPn` | 270.10792[^1] | $84.59[^2] | -11.06%[^10] | $22,847.49[^1][^2] |
| USDC (stable) | `EPjF…Dt1v` | 19,112.183031[^1] | $1.00[^2] | 0.29%[^10] | $19,118.76[^1][^2] |
| SOL (native) | `So11…1112` | 46.242393[^5] | $65.03[^2] | -9.86%[^10] | $3,007.37[^2][^5] |
| DFX | `dfxQ…iLtw` | 42,792.582009[^1] | $0.0200[^2] | -16.55%[^10] | $854.30[^1][^2] |
| $CWIF | `7atg…cFv1` | 960,000[^6] | $1.1e-8[^2] | -6.49%[^10] | $0.0108[^2][^6] |
| EHi5…QTFv | `EHi5…QTFv` | 1[^1] | unpriced | n/a | unpriced |
| 8PSv…8weE | `8PSv…8weE` | 13.000009[^1] | unpriced | n/a | unpriced |
| STEAK | `STEA…D3rG` | 103,639.665[^1] | unpriced | 0.00%[^10] | unpriced |
| SCREAM | `GPmt…vXMq` | 10[^1] | unpriced | 0.00%[^10] | unpriced |

4 holding(s) have no CoinGecko price and are left out of every total.

5 empty token account(s) were skipped.

## Draft rebalance proposal

This is a draft for a human to review. Nothing was signed or sent.

| Sell | Amount | Value | Into | Why |
|---|---|---|---|---|
| JitoSOL | 107.571644[^1][^2][^5][^6][^7] | $9,099.11[^1][^2][^5][^6][^7] | USDC | restore the single-token cap |

After these sells, stablecoins would be $28,217.87[^1][^2][^5][^6][^7], or 7.05 months[^1][^2][^3][^5][^6][^7] of runway, before fees and slippage.


## Sources

Price data: Powered by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data provided by GeckoTerminal. Balances: Solana JSON-RPC.

[^1]: getTokenAccountsByOwner (spl-token): POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu",{"programId":"TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"},{"encoding":"jsonParsed"}], fetched 2026-12-03T11:05:14.921Z (call C2), field `result.value[*].account.data.parsed.info.tokenAmount.uiAmountString`.
[^2]: onchain token price: GET https://pro-api.coingecko.com/api/v3/onchain/simple/networks/solana/token_price/So11111111111111111111111111111111111111112,EHi5kp8xi4bhbx8BuFYTdkpsrad3AEooXnBAuaVvQTFv,8PSvzn5sZjAdYiaAz1p27qYBaeA9eCfaqsijSfHL8weE,STEAK3frqdoKybo3R8LU85BcfajYd7dVEHiYVBcD3rG,GPmtWkeHBWhxATmUKtAt4vwQTya8J2k9ComX4fHjvXMq,dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw,J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn,EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v,7atgF8KQo4wJrD5ATGX7t1V2zVvykPJbFfNeVf1icFv1?include_24hr_price_change=true, fetched 2026-12-03T11:05:14.962Z (call C4), field `data.attributes.token_prices[<mint>]`.
[^3]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `monthly_burn_usd`.
[^4]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `min_runway_months`.
[^5]: getBalance: POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu"], fetched 2026-12-03T11:05:14.845Z (call C1), field `result.value (lamports)`.
[^6]: getTokenAccountsByOwner (token-2022): POST https://api.mainnet-beta.solana.com/ params ["CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu",{"programId":"TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"},{"encoding":"jsonParsed"}], fetched 2026-12-03T11:05:14.943Z (call C3), field `result.value[*].account.data.parsed.info.tokenAmount.uiAmountString`.
[^7]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `max_single_token_pct`.
[^8]: Policy file `policy.example.yaml` (sha256 1233fb96625f), field `min_pool_liquidity_usd`.
[^9]: onchain tokens (top pool liquidity): GET https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/multi/So11111111111111111111111111111111111111112,EHi5kp8xi4bhbx8BuFYTdkpsrad3AEooXnBAuaVvQTFv,8PSvzn5sZjAdYiaAz1p27qYBaeA9eCfaqsijSfHL8weE,STEAK3frqdoKybo3R8LU85BcfajYd7dVEHiYVBcD3rG,GPmtWkeHBWhxATmUKtAt4vwQTya8J2k9ComX4fHjvXMq,dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw,J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn,EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v,7atgF8KQo4wJrD5ATGX7t1V2zVvykPJbFfNeVf1icFv1?include=top_pools, fetched 2026-12-03T11:05:15.130Z (call C5), field `included[<top pool>].attributes.reserve_in_usd`.
[^10]: onchain token price: GET https://pro-api.coingecko.com/api/v3/onchain/simple/networks/solana/token_price/So11111111111111111111111111111111111111112,EHi5kp8xi4bhbx8BuFYTdkpsrad3AEooXnBAuaVvQTFv,8PSvzn5sZjAdYiaAz1p27qYBaeA9eCfaqsijSfHL8weE,STEAK3frqdoKybo3R8LU85BcfajYd7dVEHiYVBcD3rG,GPmtWkeHBWhxATmUKtAt4vwQTya8J2k9ComX4fHjvXMq,dfxQsZjikuu5DGXPgX7yEpRog74HT5cJgytT3i5iLtw,J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn,EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v,7atgF8KQo4wJrD5ATGX7t1V2zVvykPJbFfNeVf1icFv1?include_24hr_price_change=true, fetched 2026-12-03T11:05:14.962Z (call C4), field `data.attributes.h24_price_change_percentage[<mint>]`.
