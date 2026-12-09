[![make.fun](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01) [![rank](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01) [![reward](https://make.fun/badge/token-radar-01/tylauj37/launchscope-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01)

# PreToken Ledger — evidence-first token launch radar

An entry for make.fun's **Build the best token launch radar** bounty. PreToken Ledger reads the sealed
DefiLlama snapshot (758 protocols, 2026-11-14), finds the protocols that **record no token** and are
not wrapped, staked or bridged products of one that trades, ranks the full rule-passing set by
odds-weighted implied launch value (ensemble gross × peer-record odds), and ships a static
dashboard: ranked board with best-farmable and evidence strips (walk-forward miss factors vs flat
baseline, odds AUC/Brier, blind coverage, Huber tournament and placebo verdict on the cover), a
detail view per protocol with gross-to-expected breakdown, nearest traded comparable, data-quality
flags, two-gate costed verdict with pro-rata slice math, a receipt and an EV waterfall, and a
10-step farm plan. Filters, sorting, a compare tray (up to 3), CSV export, a budget/hours planner
with explicit-assumption what-if sensitivity, an already-trading peer view, and a method view with
peer scatter with an in-page browser refit of the curve, excluded near-miss audit, funnel ledger
with lanes, model tournament and category errors. An integrity strip recomputes coverage, funnel
sums, a sample value and a board hash live in the page.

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
gross implied = exp( 0.75 × ln(linear[exp(intercept + slope × ln TVL) × category offset × growth × maturity])
                   + 0.25 × ln(quadratic curve in ln TVL × category offset^1.25) )
board implied_value_usd = gross implied × peer-record odds (expected value; board ranks by it)
```

- **Ensemble curve** — a 75/25 log-average of a tuned linear log-log fit (slope about 0.52, so size
  is priced sub-linearly) and a ridge quadratic in ln TVL carrying the category offset at 1.25×
  in log space (the quadratic alone has no category term), both fitted at runtime over the 128
  protocols whose token already trades with a recorded market cap. The dashboard refits the linear
  curve from its embedded peer points in the browser and checks it against the board (PASS).
- **Category offset** — the category peers' median residual against the curve, shrunk hard toward
  zero (weight n/(n+36)). The peer count behind each offset is disclosed on every detail view.
- **Growth tilt** — `1 + 0.20 × clamp(change_7d, −50, +100) / 100`; an unreported change counts as 0.
- **Maturity tilt** — 0.85 rising to 1.00 over three years tracked with no token recorded; an
  unknown listing date counts as one year rather than pretending to know.
- **Dual bands** — the board shows an inner p35–p65 band (multipliers about ×0.36 to ×2.57,
  containing 41% of held-out peers at 30% nominal); every detail view also carries the calibrated
  p20–p80 range widened in log space by the blind-test factor (about ×0.07 to ×14.1, containing
  83%). Both bands are labelled with measured coverage wherever they appear.

### Held-out validation

A 15-variant tournament runs at runtime and prints on the dashboard and in `board.json`: flat
baseline, log-log curve, category offset, growth and maturity tilts, quadratic curve, the 50/50 ensemble, the final 75/25 ensemble with offset on the quadratic, Huber, Theil-Sen, quantile (median), WLS, local-linear peer-similarity,
chain breadth, and a placebo noise control. Each variant is scored three held-out ways — miss =
exp(median |log error|): leave-one-out, frozen-train walk-forward blocks (train 48/72/96 earlier
peers, price next 16), and expanding one-step walk-forward over dated peers (train from 32, price
the next, expand; n=63). Final ensemble: LOO ×3.25, block ×3.10, one-step ×2.45, against flat
×5.07 / ×4.71 / ×5.23 and the previous 50/50 ensemble ×3.31 / ×3.10 / ×2.48 — it improves LOO
and one-step without worsening block. Huber (×3.40 / ×3.11 / ×2.74), Theil-Sen, quantile, WLS
and local-linear all lose the balanced tournament; chain breadth worsens error and is dropped;
the placebo degrades LOO to ×3.56 and is rejected by the noise gate. Ridge feature stacks,
kNN-residual and gradient-boosted-stump residual models were also tested offline and rejected:
all worsened LOO/block materially.

Proof depth, also computed at runtime and printed on the method view and in `board.json`:

- **Blind interval test** — the earlier-listed half of the peers (64) calibrates an 80% interval
  from its leave-one-out residuals; the later-listed half (64) is tested without being used for
  fitting or calibration. Uncalibrated blind coverage is 65.6% — later-listed peers are harder to
  price. A widening factor chosen conformal-style — smallest factor whose rolling-origin coverage
  inside the calibration half only reaches the nominal 80% (×1.58 in log space on a fine 0.01 grid, nested coverage
  83.3%) — lifts measured blind coverage to 89.1% at a median |log error| of 1.464, reported
  before/after on the dashboard and in `board.json`.
- **Bootstrap rank ranges** — the peer set is resampled with replacement 240 times under a fixed
  seed, the curve and offsets refitted, and the board repriced and re-ranked each time. Every row
  carries its rank and value p10–p90 across resamples (median rank width 20 places), shown on its
  detail view.
- **Category error table** — leave-one-out error by peer category, worst first (Privacy and
  Lending are the weakest), so thin or noisy categories are disclosed instead of hidden.

### Peer-record odds and board value

Each row shows peer-record odds: a fixed 50/50 blend of the cohort rate (share of same age-band,
same-category protocols already recording a token, shrunk with k=24 for thin cells) and fitted
logistic odds (log TVL, listed age, 7d change, chain count, young/old and missing-change flags,
Ethereum presence, category; L2-shrunk). Stacking and Platt calibration were tested with nested
cross-validation and rejected — neither beat the plain blend out of fold. It describes this snapshot's
peer record — it is not a probability that a protocol launches and it carries no date. Scored
honestly 5-fold cross-validated: blend AUC 0.765 and Brier 0.197 against a 0.249 base rate, beating
cohort alone (0.730 / 0.210) and logistic alone (0.752 / 0.204); a listing-order time split is
printed too (0.568 / 0.230) — time-split odds remain weak and are disclosed, not hidden. The board's `implied_value_usd` is expected value — gross implied ×
odds — and ranks by it, so the head of the board sits in a credible range (top row about $25.5M
expected on $89.8M gross) while gross implied stays visible on every row and detail view.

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
31 farm, 84 thin, 83 skip. Both shares print per row. Detail also prices the pro-rata slice
(deposit/TVL × 5% drop pool × expected value, minus sunk cost and 4% T-bill carry halved when the
deposit earns) with net per hour and break-even drop share. A best-farmable-now strip surfaces the
top farm/thin rows without hiding skip labels. Pool, wallet and carry figures are stated
assumptions; no airdrop yield is invented.

## Planner and what-if

The planner takes a capital budget and hours per week and greedily selects farm/thin rows by
expected value per dollar-hour, never selecting a skip, respecting both caps deterministically:
the same inputs always select the same set. At the default $5,000 and 3 hours/week it selects
10 farms committing $5,000 of capital and 2.3 hours/week, with $395 of total sunk cost and a
combined implied (expected) value of $71.7M (calibrated range $5.1M–$1.01B). Board implied
value is gross × peer-record odds, not a reward promise.

Beside it, a what-if calculator works only from assumptions the reader supplies — an assumed
reward pool, assumed qualifying deposits and their own deposit — and returns the per-wallet
reward if that pool were paid plus the break-even odds rate at which the odds-weighted reward
would just cover the row's sunk cost. Nothing in it is a protocol fact.

## Caveats

- "Records no token" is what the sealed snapshot says; it is not proof a token does not exist.
- Gross implied value is this entry's peer-priced claim; board implied value weights it by
  peer-record odds. Neither predicts whether or when a token launches, and it is not financial advice.
- Peer-record odds describe the snapshot record, not a launch probability or date.
- The snapshot does not verify farm eligibility, points, or rewards; plans say so on every row.
- TVL can be mercenary or double-counted across curators and allocators; the peer curve prices the
  record as it stands, which is what the bounty asks.

## Layout

- `main.ts` — entrypoint: snapshot in, `board.json` (rows plus funnel and model/validation block)
  + `data.js` + `dashboard/` + `screenshots/` + `dossier.json` out.
- `lib/model.ts` — eligibility filters and funnel, ensemble curve, model tournament, blind interval
  test, bootstrap rank ranges, category errors, cohort + logistic odds, farm verdicts, plan generator.
- `dashboard/` — static page (`index.html`, `app.css`, `app.js`), renders with no network.
- `vendor/makefun-board.ts` — make.fun's dossier library, copied byte-for-byte from the kit.
- `screenshots/` — board, detail, filtered and method views of the dashboard as 1280×800 JPEGs;
  the resulting `dossier.json` is about 600 KB.

## License

MIT — see `LICENSE`.
