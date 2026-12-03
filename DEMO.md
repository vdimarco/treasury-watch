# Demo video script (3 minutes)

Screen recording of a terminal and the rendered memo, with voice-over. Target 2:50. Record with a CoinGecko key set, so the liquidity check runs; the numbers below come from the keyless run on 2 December and will differ on the day.

## Before recording

- `.env` has `COINGECKO_API_KEY`. Confirm the run prints a liquidity result, not "unknown".
- Terminal font large, window cleared, `out/` empty.
- Open the memo in a Markdown preview that renders footnotes.
- Never show `.env` on screen.

## Shots

| Time | On screen | Say |
|---|---|---|
| 0:00 to 0:20 | Title card: "Treasury Watch". Then the wallet address on a block explorer. | "A startup or DAO that keeps its treasury on Solana has a policy: so many months of runway in stablecoins, no single token above a set share. Checking it means a spreadsheet and a lot of copying. Treasury Watch does the check and shows its working." |
| 0:20 to 0:40 | `policy.example.yaml` in the editor: four numbers. | "The policy is four numbers. Monthly burn, minimum runway, the cap on any one token, and the minimum pool liquidity for anything we hold." |
| 0:40 to 1:05 | Run `bun run src/cli.ts <address> --policy policy.example.yaml`. The three results print. | "One command. It reads the wallet's balances straight from Solana, prices every token with the CoinGecko API, and checks the policy. Runway: breach. Exposure: breach. Liquidity: [result]." |
| 1:05 to 1:45 | The memo. Scroll the policy checks, then hover a footnote on the runway figure, then on the exposure table. | "This is the memo. Stablecoins cover 4.78 months against a six-month minimum. JitoSOL is 53 percent of the treasury against a 30 percent cap. Every one of those numbers has a footnote. This one is the exact CoinGecko request and the time it was fetched. This one is the Solana call that returned the balance." |
| 1:45 to 2:10 | The draft rebalance table. | "Because two checks failed, it drafts a fix: sell 118 JitoSOL into USDC. That brings JitoSOL back to the cap and runway to seven and a half months. It is a draft for a person to approve. The agent never signs anything." |
| 2:10 to 2:35 | `out/*.calls.json` open: URL, timestamp, status, raw response. Then `bun test` passing. | "Beside the memo is the ledger: every request, its status and the raw response, so anyone can re-check a figure. The code cannot print a number without a source; that is enforced, and tested against a recorded live run." |
| 2:35 to 2:50 | `--watch 30` running, one line printed. End card with the repo URL. | "Leave it running and it speaks up only when a check changes state. Treasury Watch: policy checks you can audit, built on CoinGecko data and Solana." |

## What each judging point sees

- Usefulness: a named user (finance lead) and a job they do monthly.
- CoinGecko data at work: prices, 24h change and pool liquidity drive all three checks.
- Execution: one command, real wallet, tests shown passing.
- Solana integration: balances read from Solana onchain data for both token programs.
- Track lens (acts on its own, grounded): the watch loop, and the footnotes plus ledger.

## Still needed before recording

- Done on 3 December: a keyed run confirmed the liquidity path. The result was a breach (DFX and $CWIF pools below the minimum), and SOL and USDC came back "not trusted" because their top pools were hours old. Say that in shot 3 and show it in shot 4: it is the best proof that the agent does not take API numbers at face value.
- Decide whether to show `--narrate`. It needs an Anthropic key and has not been run live either. Leave it out unless it is tested first.
- Done on 3 December: 4 screenshots in the README, from the 11:05 UTC live run.
- Repo switched to public (a submission requirement).
