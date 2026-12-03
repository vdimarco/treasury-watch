# Treasury Watch

An agent for the finance lead of a startup or DAO that keeps its treasury on Solana. Give it a wallet address and a short policy file. It reads the holdings, prices them, checks the policy, and writes a memo in which every number carries a footnote to the exact request that produced it. When a check is in breach it drafts a rebalance proposal as text. It never signs or sends a transaction.

Built for the Long Tail hackathon (CoinGecko API and Superteam, AI Agents track). All work dates from 2 December 2026.

## Screenshots

All four come from one live run on 3 December 2026 at 11:05 UTC, saved in `examples/den-treasury-memo-keyed.md` and its `.calls.json`.

**One command, three checks.** The run, then the test suite.

![Terminal: the run prints runway, exposure and liquidity results, then 22 tests pass](docs/screenshots/1-terminal.png)

**The memo.** Every number carries footnotes. SOL and USDC are "not trusted" because their top pools were 0 and 1 days old.

![Memo: the three policy checks, each in breach, with footnoted figures](docs/screenshots/2-memo-checks.png)

**The draft fix and its sources.** A sell proposal for a person to approve, then the exact request behind each footnote.

![Memo: the draft rebalance proposal and the numbered sources](docs/screenshots/3-memo-proposal.png)

**The call ledger.** The record behind footnote 9, trimmed to the pool the agent refused: over $2 billion in reserves, created the day before. The API key is not stored.

![Call ledger: the CoinGecko request record with URL, time, status and the top pool's creation date](docs/screenshots/4-ledger.png)

## What it checks

| Check | Rule |
|---|---|
| Runway | stablecoin value ÷ `monthly_burn_usd` must be at least `min_runway_months` |
| Single-token exposure | no non-stable token may exceed `max_single_token_pct` of total priced value |
| Pool liquidity | each held token's top pool must hold at least `min_pool_liquidity_usd` (needs an API key) |

The checks and the proposal sizes are plain arithmetic. No language model produces or changes a number.

## Run it

Needs [bun](https://bun.sh) 1.4 or later. There are no dependencies to install.

```bash
cp .env.example .env        # optional; it runs without any key
bun run src/cli.ts CvPL8PbDMngMNwKFGcG4LpuEN3hc1ZvubPmdMHyEpdTu --policy policy.example.yaml
bun test
```

It prints the three check results and writes two files to `out/`: the memo (`.md`) and the call ledger (`.calls.json`), which holds every request URL, its timestamp, its status and the raw response.

Options: `--out <dir>`, `--watch <minutes>` (re-run on an interval and print only when a check changes state), `--narrate` (add a three-sentence summary; see below).

Two real runs are saved in `examples/`, each with its ledger beside it: `den-treasury-memo-keyed.md` (with a key, all three checks) and `den-treasury-memo.md` (no key, liquidity not evaluated). The address is a public wallet that a block explorer labels as a DAO treasury multisig; the label was not checked further.

## How CoinGecko API is used

CoinGecko prices every holding and supplies pool liquidity, so the three checks cannot run without it.

| Purpose | Endpoint | Status |
|---|---|---|
| Token price and 24h change | `GET /onchain/simple/networks/solana/token_price/{mints}?include_24hr_price_change=true` | needs a key; run live on 3 December 2026 |
| Top-pool liquidity, symbol, pool age | `GET /onchain/networks/solana/tokens/multi/{mints}?include=top_pools` (`reserve_in_usd` and `pool_created_at` of the top pool) | needs a key; run live on 3 December 2026 |
| Keyless fallback price | `GET /simple/token_price/solana?contract_addresses={mint}&vs_currencies=usd&include_24hr_change=true` | run live; used when no key is set |

With `COINGECKO_API_KEY` set, the onchain endpoints are used (`COINGECKO_API_PLAN=demo` switches to the demo host and header). Without a key, the onchain endpoints answer 401, so the agent records that refusal in the ledger and falls back to the keyless price endpoint, one mint per request. That path has no liquidity data, so the liquidity check reports "not evaluated" instead of guessing.

The first keyed run showed why a reserve figure cannot be taken at face value: the top pool returned for SOL was a pool created that same day, pairing SOL with a new token and reporting over $2 billion in reserves. So a reserve above the minimum only counts when the pool is at least 7 days old. A younger pool is shown as "not trusted" with its age, and the check cannot pass on it. A reserve below the minimum is a breach at any age.

Price data: Powered by [CoinGecko API](https://www.coingecko.com/en/api). On-chain data provided by GeckoTerminal.

## How Solana is used

Holdings come straight from Solana onchain data over JSON-RPC: `getBalance` for native SOL and `getTokenAccountsByOwner` (jsonParsed) for both the SPL Token and Token-2022 programs. Balances across several accounts of one mint are summed. `SOLANA_RPC_URL` sets the endpoint; the default is the public mainnet endpoint. Prices and pools are queried on CoinGecko's `solana` network.

## Grounding

- A figure is a number plus references to the calls it came from (`src/fig.ts`). Derived figures inherit the references of their inputs.
- The memo prints numbers only through one function, which throws if a figure has no source or cites a call missing from the ledger.
- `--narrate` asks a Claude model for a short summary, given only the already-formatted figures. Any summary containing a number that is not in that list is discarded. Without `ANTHROPIC_API_KEY` it is skipped with a notice.
- API keys are sent as headers and never written to the ledger or the memo.

## Tests

`bun test` runs 22 tests. The main ones replay two real recorded runs: a keyless one (`test/fixtures/recorded-run.calls.json`, including a 429 and its retry) and a keyed one (`test/fixtures/keyed-run.calls.json`, the onchain price and liquidity paths). They check the results, the totals, the proposal sizes, the pool-age rule, and that every figure in the memo has a footnote. The rest cover policy boundaries, citation guards and the summary's number check.

## Not built

- The demo-plan host and header (`COINGECKO_API_PLAN=demo`) have not been run live; only the paid-plan host has.
- Only the single top pool per token is read. A token whose top pool is new gets "not trusted" even if it has older, deeper pools.
- `--narrate` has not been run against the live model; only its guard is tested, with a stubbed response.
- No web page, wallet connection, transaction signing, or posting to chat tools.
- Token names beyond a few well-known mints appear only when a key is set, since they come from the onchain token endpoint.
