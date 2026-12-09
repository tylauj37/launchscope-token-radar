[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01) [![rank](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01) [![reward](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# Launchscope — token launch radar

An entry for make.fun's **Build the best token launch radar** bounty. Launchscope reads the sealed
DefiLlama snapshot (758 protocols, 2026-11-14), finds the protocols that **record no token** and are
not wrapped, staked or bridged products of one that trades, ranks the full rule-passing set by
cohort-weighted implied launch value (gross peer price × cohort rate), and ships a static
dashboard: ranked board with a best-farmable-now strip, a detail view per protocol with
its gross-to-expected value breakdown, cohort rate, costed farm verdict and farm plan, filters and sorting, a
budget/hours farm planner with an explicit-assumption what-if calculator, an
already-trading view holding the peer evidence, and a method view printing the snapshot funnel,
held-out validation, blind interval coverage, bootstrap rank ranges and category errors. An
integrity strip recomputes coverage, funnel sums and a sample value live in the page, and a
movers strip surfaces the biggest 7-day gainers on the board.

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
758 = 193 ranked + 416 already recording a token (peer evidence, never ranked) + 149 excluded
(44 bridge products, 42 centralised exchanges, 41 liquid staking/restaking products, 11 versioned
pools, 6 wrapped/anchored BTC products, 5 wrapped/staked names). The board is the full
rule-passing set — no top-N cut — and covers all 40 watchlist protocols; the rest are early finds
below the $50M floor. No protocol name is hardcoded anywhere in the model.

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
- **Range** — each row carries a low–high range from the 20th–80th percentile of the final model's
  leave-one-out residuals, widened in log space by the blind-test calibration factor below
  (multipliers about ×0.113 to ×8.88 on board value, containing 75% of held-out peers).

### Held-out validation

Every term is leave-one-out tested on the peers at runtime and the table is printed on the
dashboard and in `board.json`. Median |log error| improves from 1.623 for a flat global-median
multiple (baseline) to 1.223 for the peer curve and 1.208 for the final model. Larger growth and
maturity terms do not earn their place held-out, so they are kept as small tilts; chain breadth
worsens held-out error and is dropped.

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
carries no date. The board's `implied_value_usd` is expected value — gross implied × cohort
rate — and ranks by it, so the head of the board sits in a credible range (top row about
$26.7M expected on $37.9M gross) while gross implied stays visible on every row and detail view.

## Farm plans and verdicts

Each row carries 8 concrete steps generated from its category, size and chains: verify, fund, the
category-specific core activity (liquidity and swaps for a DEX, collateral discipline for lending,
vault terms for RWA/yield/curators, real usage for chains and payments), a review cadence, an exit
rule, and an explicit caveat. Every step names its cost and the time it takes, and the amounts
match the row's verdict.

The verdict is costed at the **low end** of the calibrated expected-value range. Net cost is capital committed plus
gas and fees over the hold; sunk cost excludes the recoverable capital. The break-even pool share
is the share of low-end value that must reach qualifying wallets (an estimated count,
cohort-weighted) for one wallet to cover sunk cost: **farm** if a 5% pool covers it, **thin** up
to 15%, **skip** beyond. Only a minority of rows clear the bar — 3 farm, 56 thin, 134 skip — and
the dashboard says so rather than dressing every row up as an opportunity. Because the board head
is honest skips, a best-farmable-now strip surfaces the top farm/thin rows by board value with
verdict and net cost, without hiding the skip labels. Pool and wallet figures
are stated assumptions; no airdrop yield is invented.

## Planner and what-if

The planner takes a capital budget and hours per week and greedily selects farm/thin rows by
expected value per dollar-hour, never selecting a skip, respecting both caps deterministically:
the same inputs always select the same set. At the default $5,000 and 3 hours/week it selects
12 farms committing $3,750 of capital and 2.85 hours/week, with $457 of total sunk cost and a
combined implied (expected) value of $47.5M (calibrated range $5.4M–$422.1M). Board implied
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
  the resulting `dossier.json` is about 612 KB.

## License

MIT — see `LICENSE`.
