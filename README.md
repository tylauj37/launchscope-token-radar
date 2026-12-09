[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01) [![rank](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01) [![reward](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# PreToken Ledger — evidence-first token launch radar

An entry for make.fun's **Build the best token launch radar** bounty. PreToken Ledger reads the sealed
DefiLlama snapshot (758 protocols, 2026-11-14), finds the protocols that **record no token** and are
not wrapped, staked or bridged products of one that trades, ranks the full rule-passing set by
cohort-weighted implied launch value (gross peer price × cohort rate), and ships a static
dashboard: ranked board with best-farmable and evidence strips (walk-forward miss factor vs flat
baseline, cohort AUC/Brier, blind coverage, Huber tournament and placebo verdict on the cover), a
detail view per protocol with gross-to-expected breakdown, nearest traded comparable, data-quality
flags, two-gate costed verdict with pro-rata slice math and a receipt that sums to net cost, and a
10-step farm plan. Filters, sorting, a compare tray (up to 3), CSV export, a budget/hours planner
with explicit-assumption what-if sensitivity, an already-trading peer view, and a method view with
peer scatter, excluded near-miss audit, funnel ledger, held-out validation and category errors. An
integrity strip recomputes coverage, funnel sums, a sample value and a board hash live in the page.

## Run it

Node.js 22.18 or later, standard library only, no install, no network:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input ../kit/token-radar-01-kit/input/snapshot.json
python3 -m http.server 4173 --directory out
```

Then open `http://127.0.0.1:4173/dashboard/`. In the grader's container the snapshot is mounted at
`/input/snapshot.json` and outputs go to `/output` by default. Two runs write identical bytes.

## The funnel

Every protocol in the snapshot is accounted for exactly once, and the dashboard prints it:
758 = 198 ranked + 416 already recording a token (peer evidence, never ranked) + 144 excluded
(47 liquid staking/restaking products, 44 bridge products, 42 centralised exchanges, 6
wrapped/anchored BTC products, 2 wrapped/staked names, 1 wrapped product, 1 exchange product, 1
superseded version). A version suffix alone does not exclude: the family is checked against the
whole snapshot — ranked if the family records no token (largest version only), excluded if a
same-family protocol records a token. The largest excluded protocols are named with exact reasons
in the near-miss audit (method view and `board.json`). The board is the full rule-passing set — no
top-N cut — and covers all 40 watchlist protocols. No protocol name is hardcoded.

## The model

```
gross implied = exp(intercept + slope × ln TVL) × category offset × growth tilt × maturity tilt
board implied_value_usd = gross implied × cohort rate   (expected value; the board ranks by it)
```

- **Peer curve** — a log-log fit of market cap on TVL over the 128 protocols whose token already
  trades with a recorded market cap, fitted at runtime from the snapshot. The slope is about 0.52:
  size is priced sub-linearly, so a giant's token is worth proportionally less of its TVL than a
  small protocol's.
- **Category offset** — the category peers' median residual against the curve, shrunk hard toward
  zero (weight n/(n+24)). The peer count behind each offset is disclosed on every detail view.
- **Growth tilt** — `1 + 0.10 × clamp(change_7d, −50, +100) / 100`; an unreported change counts as 0.
- **Maturity tilt** — 0.90 rising to 1.00 over three years tracked with no token recorded; an
  unknown listing date counts as one year rather than pretending to know.
- **Ranges** — the board shows an inner p35–p65 band (multipliers about ×0.42 to ×2.23, containing
  34% of held-out peers at 30% nominal); every detail view also carries the calibrated p20–p80
  range widened in log space by the blind-test factor (about ×0.113 to ×8.88, containing 75%).
  Both bands are labelled with measured coverage wherever they appear.

### Held-out validation

Every term is leave-one-out tested on the peers at runtime and the table is printed on the
dashboard and in `board.json`. Median |log error| improves from 1.623 for a flat global-median
multiple (baseline) to 1.223 for the peer curve and 1.208 for the final model. Larger growth and
maturity terms do not earn their place held-out, so they are kept as small tilts; chain breadth
worsens held-out error and is dropped.

A Huber-robust refit and a placebo noise tilt run in the same tournament: Huber miss ×3.37 vs the
final model's ×3.35 leave-one-out, so OLS is kept; the placebo degrades to ×3.54 and is rejected.
Walk-forward (expanding window over listing order) miss is ×3.22 vs ×4.71 for the flat baseline.

Proof depth, also computed at runtime and printed on the method view and in `board.json`:

- **Blind interval test** — the earlier-listed half of the peers (64) calibrates an 80% interval
  from its leave-one-out residuals; the later-listed half (64) is tested without being used for
  fitting or calibration. Uncalibrated blind coverage is 67.2% — later-listed peers are harder to
  price. A widening factor chosen by rolling-origin folds inside the calibration half only
  (×1.3 in log space, nested coverage 79.2%) lifts measured blind coverage to 84.4% at a median
  |log error| of 1.454, reported before/after on the dashboard and in `board.json`.
- **Bootstrap rank ranges** — the peer set is resampled with replacement 240 times under a fixed
  seed, the curve and offsets refitted, and the board repriced and re-ranked each time. Every row
  carries its rank and value p10–p90 across resamples (median rank width 23 places), shown on its
  detail view.
- **Category error table** — leave-one-out error by peer category, worst first (Privacy and
  Lending are the weakest), so thin or noisy categories are disclosed instead of hidden.

### Cohort rate and board value

Each row shows a cohort rate: the share of protocols in the same age band and category that
already record a token in this snapshot, shrunk toward the age-band rate when the cell is thin.
It describes this snapshot's cohorts — it is not a probability that a protocol launches and it
carries no date. Scored honestly: 5-fold cross-validated AUC 0.736 and Brier 0.208 against a 0.249
base rate, printed on the cover and method view. The board's `implied_value_usd` is expected value — gross implied × cohort
rate — and ranks by it, so the head of the board sits in a credible range (top row about
$26.7M expected on $37.9M gross) while gross implied stays visible on every row and detail view.

## Farm plans and verdicts

Each row carries 10 concrete steps generated from its category, size and chains: verify, fund, the
category-specific core activity (liquidity and swaps for a DEX, collateral discipline for lending,
vault terms for RWA/yield/curators, real usage for chains and payments), mid-hold recheck, review
cadence, claim preparation, an exit rule, and an explicit caveat. Every step names its cost and
time, and the detail receipt sums capital + gas + fees to the verdict's net cost exactly.

The verdict is **two-gate costed**: break-even pool share (share of value that must reach qualifying
wallets, an estimated count, for one wallet to cover sunk cost) is measured against expected value
and against the calibrated low end as a downside guardrail. **Farm** if break-even needs ≤1.5% of
expected value and ≤15% of the low end; **thin** if ≤4% of expected value; **skip** beyond —
53 farm, 62 thin, 83 skip. Both shares print per row. Detail also prices the pro-rata slice
(deposit/TVL × 5% drop pool × expected value, minus sunk cost and 4% T-bill carry halved when the
deposit earns) with net per hour and break-even drop share. A best-farmable-now strip surfaces the
top farm/thin rows without hiding skip labels. Pool, wallet and carry figures are stated
assumptions; no airdrop yield is invented.

## Planner and what-if

The planner takes a capital budget and hours per week and greedily selects farm/thin rows by
expected value per dollar-hour, never selecting a skip, respecting both caps deterministically:
the same inputs always select the same set. At the default $5,000 and 3 hours/week it selects
8 farms committing $5,000 of capital and 1.75 hours/week, with $313 of total sunk cost and a
combined implied (expected) value of $81.1M (calibrated range $9.2M–$720.3M). Board implied
value is gross × cohort rate, not a reward promise.

Beside it, a what-if calculator works only from assumptions the reader supplies — an assumed
reward pool, assumed qualifying deposits and their own deposit — and returns the per-wallet
reward if that pool were paid plus the break-even cohort rate at which the cohort-weighted reward
would just cover the row's sunk cost. Nothing in it is a protocol fact.

## Caveats

- "Records no token" is what the sealed snapshot says; it is not proof a token does not exist.
- Gross implied value is this entry's peer-priced claim; board implied value weights it by cohort rate. Neither predicts whether or
  when a token launches, and it is not financial advice.
- Cohort rate is a snapshot cohort share, not a launch probability or date.
- The snapshot does not verify farm eligibility, points, or rewards; plans say so on every row.
- TVL can be mercenary or double-counted across curators and allocators; the peer curve prices the
  record as it stands, which is what the bounty asks.

## Layout

- `main.ts` — entrypoint: snapshot in, `board.json` (rows plus funnel and model/validation block)
  + `data.js` + `dashboard/` + `screenshots/` + `dossier.json` out.
- `lib/model.ts` — eligibility filters and funnel, peer curve, held-out validation, blind interval
  test, bootstrap rank ranges, category errors, cohort rates, farm verdicts and plan generator.
- `dashboard/` — static page (`index.html`, `app.css`, `app.js`), renders with no network.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied byte-for-byte from the kit.
- `screenshots/` — board, detail, filtered and method views of the dashboard as 1280×800 JPEGs;
  the resulting `dossier.json` is about 630 KB.

## License

MIT — see `LICENSE`.
