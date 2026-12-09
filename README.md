# Token Launch Radar v11

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar-v11/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/cloudberry08/token-launch-radar-v11/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Which pre-token protocol is worth farming — and what to do about it.
Built for the make.fun bounty `token-radar-01` ($1,325 USDC, closes 14 Dec 2026).

Implied value = **if-it-launches value** × **token odds**, both fitted from the
sealed snapshot (2026-11-14, 758 protocols, 40 on the watchlist) — nothing
hardcoded by name, no network at runtime.

## Model (v11, "radar-11-floor-audit")

- **Coverage proof (new in v11):** a floor audit that names every protocol
  at or above the $50M floor by disposition — 319 protocols, 58 ranked
  (40 watchlist + 18 off-list), 187 live tokens, 74 set aside by a named
  rule, **0 missing** — plus below-floor accounting (439: 131 ranked
  early, 229 live, 79 set aside) and a detail page for every one of the
  758 slugs. The board ranks every pre-token protocol at or above the
  floor, not just the watchlist.
- **Value:** log-mcap size curve on the 95 dated priced protocols, plus a
  per-category residual that is a **trimmed mean** (comps more than ±1.5 log
  from the curve are dropped from the average) shrunk n/(n+6), own row
  excluded. Multiple at $100M TVL ×0.152; size slope −0.54 ± 0.10
  (200 bootstrap). Held-out: LOO ×3.00 / walk-forward split ×4.30 /
  newest-10 ×6.46 / rolling ×2.59 — unchanged from v10 (the v11
  tournament re-tested trim ±1.0/±1.25/±1.75/±2.0, winsorised offsets
  and all-128 comps; every challenger regresses a split or the newest-10).
- **Odds:** logistic (Newton-converged) on age + size + age×size + age² +
  7-day growth + category residual capped at ±0.25 logit + a ridge-5
  1–2y cohort dummy — unchanged from v10. Brier 0.193 ten-fold / 0.208
  walk-forward (base 0.250 / 0.320). Every age cohort predicted within
  0.02 of actual. Four new challengers (growth clipped [−50%,+100%] and
  [−10%,+25%], 1–2y dummy ridge 2 and 10) all moved Brier by ±0.001–0.002
  — noise, rejected.
- **Ranges:** now **per-age** (young <1y vs old ≥1y) on the same pooled
  walk-forward residuals (n=84: young 20, old 64). Young rows have fatter
  downside tails (young P10 −2.66 vs old −1.46), so one band understated
  young uncertainty. Coverage: LOO 47%/76%, rolling 53%/83%,
  split **50%/80%** (nominal; v10 split was 45%/75%). Newest-10 actuals
  inside P10–P90: 9/10.
- **Why the top odds are 0.56, not 0.85:** Steakhouse's own age×TVL cell
  launches at 0.62 and the only rate ≥0.85 is the 3y+ cohort (0.87) — twice
  its age. Printing 0.85 would extrapolate that cohort onto a 1.5y
  protocol. The detail page shows the cell and cohort rates as upside
  scenarios, never as the estimate.
- **Farm:** FARM only when net after a 4% T-bill still pays $25/hr, odds
  ≥ 0.50 and break-even drop share ≤ 5%. Gas $3.20/tx, capital charge
  2%/yr, 12-week horizon, $25,000 standard deposit or a $25 probe.
  12 FARM rows.

## v11 vs v10

Same board, same point estimates (board checksum unchanged:
`8beb8a4d556e933d`), same value and odds specs. What is new: the floor
audit with its per-protocol table and disposition pages for all 758 slugs,
per-age range bands, and finer LOW-confidence evidence (the LOO cliff is
at 1y, not 0.5y: 0.5–1y still misses ×8.48 vs ×2.24 for 1–2y, so the flag
stays at 83). Dossier 389,411 B (v10: 390,961 B).

## Run

```sh
node main.ts
```

Reads `MAKEFUN_INPUT_DIR` (default `/input`), writes `MAKEFUN_OUTPUT_DIR`
(default `/output`): `board.json`, `data.js`, `dashboard/`,
`screenshots/`, `dossier.json`. Deterministic — two runs are byte-identical.

## Layout

- `main.ts` — entrypoint (Node 22, stdlib only)
- `lib/model.ts` — fits, ladders, ledger, floor audit, farm economics, board
- `dashboard/` — `index.html`, `app.css`, `app.js` (source < 64 KB)
- `vendor/makefun-board.ts` — kit file, byte-for-byte unmodified
- `screenshots/` — 1-board, 2-detail (one-shot detail), 3-coverage (floor audit)

## License

MIT. See `LICENSE`.
