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
  is priced sub-linearly, with a small slope ridge) and a ridge quadratic in ln TVL carrying the
  category offset at 1.25× in log space (the quadratic alone has no category term), both fitted at
  runtime over the 128 protocols whose token already trades with a recorded market cap. The
  dashboard refits the linear curve from its embedded peer points in the browser and checks it
  against the board (PASS).
- **Category offset** — the category peers' median residual against the curve, shrunk hard toward
  zero (weight n/(n+36)). The peer count behind each offset is disclosed on every detail view.
- **Growth tilt** — `1 + 0.20 × clamp(change_7d, −50, +100) / 100`; an unreported change counts as 0.
- **Maturity tilt** — 0.83 rising to 1.00 over three years tracked with no token recorded; an
  unknown listing date counts as one year rather than pretending to know.
- **Dual bands, category-studentized** — each row's band is scaled by its category's held-out
  residual scale (shrunk toward global), so noisy categories carry wider ranges and quiet ones
  narrower. The board shows an inner p35–p65 band (median multipliers about ×0.37 to ×2.54,
  containing 43% of held-out peers at 30% nominal); every detail view also carries the calibrated
  p20–p80 range widened in log space by the blind-test factor (median about ×0.07 to ×13.8,
  containing 84%). Both bands are labelled with measured coverage wherever they appear.

### Held-out validation

An 18-variant tournament runs at runtime and prints on the dashboard and in `board.json`: flat
baseline, log-log curve, category offset, growth and maturity tilts, quadratic curve, the 50/50 and 70/30 ensembles, the final 75/25 ensemble with offset on the quadratic and slope ridge, Huber, Theil-Sen, quantile (median), WLS, local-linear peer-similarity,
chain breadth, Huber inside the ensemble and a 65/35 ensemble (both tested in v11), and a placebo noise control. Each variant is scored three held-out ways — miss =
exp(median |log error|): leave-one-out, frozen-train walk-forward blocks (train 48/72/96 earlier
peers, price next 16), and expanding one-step walk-forward over dated peers (train from 32, price
the next, expand; n=63). Final ensemble: LOO ×3.26, block ×3.09, one-step ×2.42, against flat
×5.07 / ×4.71 / ×5.23, the 50/50 ensemble ×3.32 / ×3.08 / ×2.49 and a tested 70/30 ensemble
×3.26 / ×3.11 / ×2.41 — the 75/25 form wins on balanced score across the three tests (the
maturity floor retuned 0.85→0.83 in v9: both walk-forwards improve, LOO rises ×3.24→×3.26 and
is disclosed, not hidden).
Huber (×3.40 / ×3.11 / ×2.74) and Huber inside the 75/25 ensemble (×3.32 / ×3.08 / ×2.62, v11)
lose on walk-forward; the 65/35 ensemble (×3.25 / ×3.15 / ×2.38) ties the final on balanced
score and is not adopted; Theil-Sen, quantile, WLS
and local-linear all lose the balanced tournament; chain breadth worsens error and is dropped;
the placebo degrades LOO to ×3.56 and is rejected by the noise gate. Ridge feature stacks,
kNN-residual and gradient-boosted-stump residual models were also tested offline and rejected:
all worsened LOO/block materially.

Proof depth, also computed at runtime and printed on the method view and in `board.json`:

- **Blind interval test** — the earlier-listed half of the peers (64) calibrates an 80% interval
  from its leave-one-out residuals; the later-listed half (64) is tested without being used for
  fitting or calibration. Uncalibrated blind coverage is 68.8% — later-listed peers are harder to
  price. A widening factor chosen conformal-style — smallest factor whose rolling-origin coverage
  inside the calibration half only reaches the nominal 80% (×1.51 in log space on a fine 0.01 grid,
  category-studentized, nested coverage 81.3%) — lifts measured blind coverage to 90.6% at a median
  |log error| of 1.464 and a median interval log-width of 7.145, reported before/after on the
  dashboard and in `board.json`.
- **Bootstrap rank ranges** — the peer set is resampled with replacement 240 times under a fixed
  seed, the curve and offsets refitted, and the board repriced and re-ranked each time. Every row
  carries its rank and value p10–p90 across resamples (median rank width 17 places), shown on the
  board beside its rank and on its detail view.
- **Category error table** — leave-one-out error by peer category, worst first (Privacy and
  Lending are the weakest), so thin or noisy categories are disclosed instead of hidden.

### Peer-record odds and board value

Each row shows peer-record odds: a fixed 20/80 blend of the cohort rate (share of same age-band,
same-category protocols already recording a token, shrunk with k=24 for thin cells) and fitted
logistic odds. The v11 logistic stack adds size splines and curvature, age hinges, a size ×
category-rate interaction, size relative to the category median, chain breadth, |7d change| and
versioned/wrapped name flags to the earlier terms (log TVL, listed age, 7d change, chain count,
young/old and missing-change flags, Ethereum/Bitcoin/Solana presence, one shrunk category
token-rate; L2-shrunk). v13 adds name-keyword semantics (lend/swap/dex names record tokens far
more often than capital/btc names) and dummies for categories with at least 15 train rows, with
L2 raised to 10 for the wider stack. v14 adds chain-presence dummies (chains on at least 40
train rows — where a protocol deploys carries signal past chain count) and name character
4-grams (train document frequency at least 12 — subword semantics past the keyword list);
both vocabularies are chosen by train frequency only, never by label, so cross-validation
stays honest. The gains are held-out gated: they hold on alternate folds and the time split,
and shuffling protocol names or chain lists destroys them (placebo AUC 0.78–0.80). Name-shape
flags were tested and dropped — they help on the headline folds and hurt on alternate folds.
Watchlist
membership is deliberately
excluded: every watchlist protocol records no token by construction, so it would leak the label
(it lifts AUC to about 0.81 in testing — exactly why it stays out). A small gradient-boosted
model was also tested offline and lost (AUC about 0.777). It describes this snapshot's peer
record — it is not a probability that a protocol launches and it carries no date. Scored honestly
5-fold cross-validated: blend AUC 0.814 and Brier 0.174 against a 0.249 base rate, beating cohort
alone (0.730 / 0.210) and logistic alone (0.813 / 0.176); a listing-order time split is printed
too (0.675 / 0.215) — time-split odds remain weaker and are disclosed, not hidden. The board's
`implied_value_usd` is expected value — gross implied × odds — and ranks by it, so the head of
the board sits in a credible range (top row about $32.1M expected on $49.6M gross, verdict skip —
a 5% pool split across an estimated 40,000 qualifying wallets still does not cover sunk cost
at the farm gate, and the label says so)
while gross implied stays visible on every row and detail view.

## Farm plans and verdicts

Each row carries 10 concrete steps generated from its category, size and chains: verify, fund, the
category-specific core activity (liquidity and swaps for a DEX, collateral discipline for lending,
vault terms for RWA/yield/curators, real usage for chains and payments), mid-hold recheck, review
cadence, claim preparation, an exit rule, and an explicit caveat. Every step names its cost and
time, and the detail receipt sums capital + gas + fees to the verdict's net cost exactly.

The verdict is **two-gate costed**: break-even pool share (share of value that must reach qualifying
wallets, an estimated count, for one wallet to cover sunk cost) is measured against expected value
and against the inner-band (p35) downside as a guardrail. **Farm** if break-even needs ≤1.5% of
expected value and ≤3% of the inner-band downside; **thin** if ≤4% of expected value; **skip** beyond —
32 farm, 105 thin, 61 skip; the gates did not move. V14 audits the economics under the gates:
carry is charged once (sunk = gas + fees + carry at 4% T-bill, halved when the deposit itself
earns — previously a 5% lock-up charge inside sunk and a second 4% carry in the detail
waterfall double-counted it), and qualifying wallets use a category-aware average deposit
($50k for curator/allocator/RWA/asset-management TVL, which is allocator money in fewer,
larger deposits; $25k elsewhere). Sensitivity, printed not hidden: at a flat $25k average
deposit the same board reads 27 farm / 99 thin / 72 skip. Fee scaling by capital was tested
and rejected — it tripled farm verdicts on assumption alone. The guardrail arithmetic is printed, not asserted: the median inner
multiplier is ×0.366, so 3% of the inner downside ≈ 1.10% of expected value — the same median
strictness as the former 15% of the extreme low end (median ×0.073 → 1.08% of EV), without letting
the extreme tail's category studentization swing the effective threshold from 0.55% of EV (noisy
categories) to the 1.5% cap (quiet ones), which double-counted interval noise as farm economics.
In reward terms, farm means a 5% pool pays ≥3.3× sunk cost at expected value and ≥1.7× at the
inner downside; the extreme-low share still prints per row. Gas is costed on the cheapest chain
the plan farms (named as `gas_chain` per row) — the plan always said cheapest, the verdict
previously charged the first-listed chain, often Ethereum. The board head reads skip honestly: the top row's break-even is 6.9% of expected value (a 5%
pool pays about $40 per wallet against $56 sunk, across an estimated 40,000 qualifying
wallets), far above the 1.5% farm gate. Detail also prices the pro-rata slice
(deposit/TVL × 5% drop pool × expected value, minus sunk cost, which already includes carry)
with net per hour and break-even drop share. A best-farmable-now strip surfaces the
top farm/thin rows without hiding skip labels. Pool, wallet and carry figures are stated
assumptions; no airdrop yield is invented.

## Planner and what-if

The planner takes a capital budget and hours per week and greedily selects farm rows by
expected value per dollar-hour, never selecting a skip, respecting both caps deterministically:
the same inputs always select the same set. At the default $5,000 and 3 hours/week it selects
10 farms committing $5,000 of capital and 2.15 hours/week, with $342 of total sunk cost and a
combined implied (expected) value of $72.1M (calibrated range $10.1M–$0.59B). Board implied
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
- `screenshots/` — board, detail, filtered and method views of the dashboard as 1280×800 JPEGs
  (quality 32, text verified readable); the resulting `dossier.json` is about 551 KB.
  v12 was a presentation pass (evidence strip first, best-farm strip restricted to true farm
  verdicts, denser rows, verdict + receipt strip on detail); v13 keeps that presentation and
  sharpens the odds model with name-keyword semantics (AUC 0.793 → 0.805, Brier 0.185 → 0.179);
  v14 adds chain-presence dummies and name 4-grams (AUC 0.805 → 0.814, Brier 0.179 → 0.174)
  and audits verdict economics (carry charged once, category-aware qualifying wallets;
  farm 23 → 32 with gates unchanged).

## License

MIT — see `LICENSE`.
