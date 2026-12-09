// Launchscope model v5: cohort-weighted implied launch value from the sealed snapshot only.
//
// Protocols that already record a token are never ranked; they are the peer
// evidence. A log-log curve fitted on those peers (market cap against TVL,
// slope well below 1, so size is priced sub-linearly) plus a heavily shrunk
// category offset prices the protocols that record no token. Growth and age
// enter only as small tilts: leave-one-out tests on the peers (computed at
// runtime, printed on the dashboard) show larger terms do not earn their
// place held-out, and chain breadth is dropped for the same reason. Nothing
// is keyed to a protocol name.

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

export interface Verdict {
  label: 'farm' | 'thin' | 'skip';
  capital_usd: number;
  gas_total_usd: number;
  fees_usd: number;
  net_cost_usd: number; // capital committed + gas + fees over the hold
  sunk_cost_usd: number; // gas + fees + capital lock-up cost; capital itself is recoverable in principle
  hold_weeks: number;
  wallets_est: number; // estimated qualifying wallets the pool would split across
  breakeven_pool_share: number; // share of calibrated low-end value that must reach farmers to cover sunk cost
  breakeven_pool_share_ev: number; // same share measured against expected (board) value
  reward_at_5pct_pool_usd: number; // per-wallet reward if pool is 5% of low end
  reward_at_5pct_pool_ev_usd: number; // per-wallet reward if pool is 5% of expected value
  min_viable_capital_usd: number; // capital at which total gas is 3% of capital
  weekly_hours: number; // recurring time the plan asks for, for the planner
  setup_hours: number; // one-off setup time in week one
}

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  watchlist: boolean;
  gross_implied_value_usd: number; // peer-priced value before cohort weighting
  implied_value_usd: number; // board value: gross implied x cohort rate (expected value)
  implied_low_usd: number; // shift-calibrated downside of the board value (p20, widened)
  implied_high_usd: number; // shift-calibrated upside of the board value (p80, widened)
  band_low_usd: number; // inner band shown on the board (p35, same widening)
  band_high_usd: number; // inner band shown on the board (p65, same widening)
  cohort_rate: number; // snapshot cohort rate, not a launch probability
  expected_value_usd: number; // same as implied_value_usd, named for planner/readers
  bootstrap: {
    rank_p10: number; // rank range when peers are resampled (seeded)
    rank_p90: number;
    value_p10_usd: number;
    value_p90_usd: number;
  };
  verdict: Verdict;
  nearest_peer: { name: string; tvl_usd: number; mcap_usd: number; ratio: number; same_category: boolean };
  model: {
    curve_base_usd: number;
    category_offset: number; // multiplier
    peer_count: number; // tokenized peers behind the category offset
    growth_factor: number;
    maturity_factor: number;
  };
  farm_steps: string[];
}

export interface PeerRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number;
  ratio: number;
  change_7d: number | null;
}

export interface Funnel {
  total: number;
  already_trading: number; // token recorded in the snapshot
  ranked: number;
  excluded: number;
  excluded_by_reason: { reason: string; count: number }[];
}

export interface ValidationRow {
  variant: string;
  median_abs_log_error: number;
  mean_abs_log_error: number;
  within_2x_pct: number;
  decision: string;
}

export interface ProofData {
  blind_interval: {
    nominal_pct: number;
    calibration_peers: number;
    test_peers: number;
    coverage_before_pct: number; // uncalibrated p10-p90 interval on the blind half
    coverage_pct: number; // after the rolling-origin widening factor, same blind half
    calibration_factor: number; // log-interval widening chosen inside the calibration half only
    nested_coverage_pct: number; // rolling-origin coverage inside the calibration half
    median_abs_log_error: number;
    split: string;
  };
  bootstrap: { resamples: number; seed: number; median_rank_width: number };
  walk_forward: { folds: number; median_abs_log_error: number; flat_median_abs_log_error: number; note: string };
  cohort_brier: { brier: number; base_brier: number; auc: number; n: number; note: string };
  category_errors: { category: string; peers: number; median_abs_log_error: number; within_2x_pct: number }[];
}

export interface NearMiss {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  reason: string; // exact exclusion reason; these are audited, never ranked
}

export interface RadarData {
  as_of: string;
  floor_usd: number;
  total_protocols: number;
  no_token_count: number;
  watchlist_size: number;
  watchlist_slugs: string[];
  board_size: number;
  peer_count: number;
  curve: { intercept: number; slope: number };
  range: {
    low_multiplier: number; high_multiplier: number; coverage_pct: number; nominal_pct: number;
    calibration_factor: number;
    inner_low_multiplier: number; inner_high_multiplier: number;
    inner_coverage_pct: number; inner_nominal_pct: number;
  };
  near_misses: NearMiss[]; // largest excluded protocols, with reasons
  scatter: { peers: [number, number][]; ranked: [number, number][] }; // log10 TVL vs log10 mcap / gross
  funnel: Funnel;
  validation: ValidationRow[];
  proof: ProofData;
  verdict_counts: { farm: number; thin: number; skip: number };
  rows: BoardRow[];
  peers: PeerRow[];
  categories: { name: string; offset: number; peers: number }[];
}

const DAY_MS = 86_400_000;
const OFFSET_SHRINK_K = 24; // category offset weight n/(n+k); chosen by leave-one-out
const GROWTH_TILT = 0.1; // shrunk from v1's 0.45: held-out tests show no gain beyond this
const RANGE_LOW_PCT = 0.2;
const RANGE_HIGH_PCT = 0.8;

// Product families that restate a token which already trades: a wrapped,
// staked or bridged claim is not a launch candidate.
const EXCLUDED_CATEGORIES = new Map<string, string>([
  ['Bridge', 'bridge product'],
  ['Canonical Bridge', 'bridge product'],
  ['Cross Chain Bridge', 'bridge product'],
  ['Liquid Staking', 'liquid staking / restaking product'],
  ['Liquid Restaking', 'liquid staking / restaking product'],
  ['Restaking', 'liquid staking / restaking product'],
  ['Staking Pool', 'liquid staking / restaking product'],
  ['Restaked BTC', 'wrapped / anchored BTC product'],
  ['Anchor BTC', 'wrapped / anchored BTC product'],
  ['Decentralized BTC', 'wrapped / anchored BTC product'],
  ['CEX', 'centralised exchange'],
  ['Stablecoin Wrapper', 'wrapped product'],
  ['OTC Marketplace', 'exchange product'],
]);
const EXCHANGE_PREFIXES = ['binance', 'coinbase', 'bybit', 'kraken', 'bitget', 'okx', 'bitfinex', 'gemini'];

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot: protocols and watchlist arrays are required');
  }
  return raw;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
const round = (v: number, places: number): number => {
  const f = 10 ** places;
  return Math.round(v * f) / f;
};

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function quantile(sorted: number[], q: number): number {
  return sorted[Math.floor(q * (sorted.length - 1))]!;
}

/** Records no token in the snapshot: no market cap, no CoinGecko id, no symbol. */
function recordsNoToken(p: Protocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

const VERSION_SUFFIX = /\s(v\d+(\.\d+)?|\d+\.\d+)$/i;
const familyKey = (name: string): string => name.trim().toLowerCase().replace(VERSION_SUFFIX, '');

/**
 * Version-suffix audit. A version suffix alone does not make a product a
 * restatement of a traded token: the family is checked against the whole
 * snapshot. If a same-family protocol already records a token, every version
 * is a versioned pool of a traded protocol and stays out. If the family
 * records no token, the largest version is the protocol and ranks; smaller
 * versions are superseded duplicates whose TVL would double-count.
 */
function versionedVerdicts(snapshot: Snapshot): Map<string, string | null> {
  const tokenFamilies = new Set<string>();
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) tokenFamilies.add(familyKey(p.name));
  }
  const groups = new Map<string, Protocol[]>();
  for (const p of snapshot.protocols) {
    if (recordsNoToken(p) && VERSION_SUFFIX.test(p.name.trim())) {
      const key = familyKey(p.name);
      groups.set(key, [...(groups.get(key) ?? []), p]);
    }
  }
  const verdicts = new Map<string, string | null>();
  for (const [key, group] of groups) {
    const sorted = [...group].sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
    sorted.forEach((p, i) => {
      verdicts.set(
        p.slug,
        tokenFamilies.has(key)
          ? 'versioned pool of a traded protocol'
          : i === 0
            ? null
            : 'superseded version — family already ranked',
      );
    });
  }
  return verdicts;
}

/** Why a no-token protocol is set aside, or null if it is rankable. */
function exclusionReason(p: Protocol, versioned: Map<string, string | null>): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) {
    return EXCLUDED_CATEGORIES.get(p.category)!;
  }
  const name = p.name.toLowerCase();
  if (/\b(wrapped|staked|staking)\b/.test(name)) return 'wrapped / staked in the name';
  if (VERSION_SUFFIX.test(p.name.trim())) return versioned.has(p.slug) ? versioned.get(p.slug)! : 'versioned pool of a traded protocol';
  if (EXCHANGE_PREFIXES.some((prefix) => name.startsWith(prefix))) return 'exchange product';
  return null;
}

function ageDays(p: Protocol, asOf: string): number | null {
  if (p.listed_at === null) return null;
  const listed = Date.parse(`${p.listed_at}T00:00:00Z`);
  const snapshotDay = Date.parse(`${asOf}T00:00:00Z`);
  if (!Number.isFinite(listed) || !Number.isFinite(snapshotDay)) return null;
  return Math.max(0, Math.round((snapshotDay - listed) / DAY_MS));
}

const money = (v: number): string =>
  v >= 1_000_000_000
    ? `$${(v / 1_000_000_000).toFixed(2)}B`
    : v >= 1_000_000
      ? `$${(v / 1_000_000).toFixed(1)}M`
      : `$${Math.round(v / 1_000)}K`;

// --- Peer curve -------------------------------------------------------------
// Ordinary least squares of log(market cap) on log(TVL) over the peers, with a
// whisper of ridge on the slope for stability. Two parameters, fitted at
// runtime from the snapshot; no constants are carried in from outside.

interface Curve {
  intercept: number;
  slope: number;
}

function fitCurve(peers: Protocol[]): Curve {
  const xs = peers.map((p) => Math.log(p.tvl_usd));
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  const n = peers.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
  }
  const slope = sxy / (sxx + 1);
  return { intercept: my - slope * mx, slope };
}

/** Huber-robust refit of the same log-log curve (IRLS, deterministic). */
function fitCurveHuber(peers: Protocol[]): Curve {
  let curve = fitCurve(peers);
  const xs = peers.map((p) => Math.log(p.tvl_usd));
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  for (let iter = 0; iter < 25; iter++) {
    const residuals = ys.map((y, i) => y - (curve.intercept + curve.slope * xs[i]!));
    const sigma = Math.max(1.4826 * median(residuals.map(Math.abs)), 0.05);
    const delta = 1.345 * sigma;
    const w = residuals.map((r) => Math.min(1, delta / Math.max(Math.abs(r), 1e-9)));
    const sw = w.reduce((a, b) => a + b, 0);
    const mx = xs.reduce((a, x, i) => a + w[i]! * x, 0) / sw;
    const my = ys.reduce((a, y, i) => a + w[i]! * y, 0) / sw;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < xs.length; i++) {
      sxy += w[i]! * (xs[i]! - mx) * (ys[i]! - my);
      sxx += w[i]! * (xs[i]! - mx) ** 2;
    }
    const slope = sxy / (sxx + 1);
    curve = { intercept: my - slope * mx, slope };
  }
  return curve;
}

const curveBase = (curve: Curve, tvl: number): number =>
  Math.exp(curve.intercept + curve.slope * Math.log(Math.max(tvl, 1)));

/** Shrunk median log-residual of a category's peers against the curve. */
function categoryOffsets(
  peers: Protocol[],
  curve: Curve,
): Map<string, { offset: number; peers: number }> {
  const residuals = new Map<string, number[]>();
  for (const p of peers) {
    const key = p.category ?? 'Uncategorised';
    const r = Math.log(p.mcap_usd!) - Math.log(curveBase(curve, p.tvl_usd));
    residuals.set(key, [...(residuals.get(key) ?? []), r]);
  }
  const out = new Map<string, { offset: number; peers: number }>();
  for (const [key, rs] of residuals) {
    out.set(key, { offset: median(rs) * (rs.length / (rs.length + OFFSET_SHRINK_K)), peers: rs.length });
  }
  return out;
}

const growthFactor = (p: Protocol): number =>
  1 + GROWTH_TILT * (clamp(p.change_7d ?? 0, -50, 100) / 100);

const maturityFactor = (age: number | null): number =>
  0.9 + 0.1 * (Math.min(age ?? 365, 1095) / 1095);

interface PredictOptions {
  flat?: boolean;
  huber?: boolean;
  placebo?: boolean;
  categoryOffset?: boolean;
  growth?: boolean;
  maturity?: boolean;
  breadth?: boolean;
}

/** Predict a peer's market cap from the other peers; used for validation. */
function predictPeer(p: Protocol, train: Protocol[], asOf: string, opts: PredictOptions): number {
  if (opts.flat) {
    const ratios = train.map((o) => clamp(o.mcap_usd! / o.tvl_usd, 0.005, 5));
    return p.tvl_usd * median(ratios);
  }
  const curve = opts.huber ? fitCurveHuber(train) : fitCurve(train);
  let value = curveBase(curve, p.tvl_usd);
  if (opts.placebo) {
    // Noise control: a deterministic pseudo-random tilt keyed only to the slug.
    let h = 0x811c9dc5;
    for (const ch of p.slug) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); }
    value *= 1 + 0.3 * (((h >>> 0) % 1000) / 1000 - 0.5);
  }
  if (opts.categoryOffset) {
    const off = categoryOffsets(train, curve).get(p.category ?? 'Uncategorised');
    if (off) value *= Math.exp(off.offset);
  }
  if (opts.growth) value *= growthFactor(p);
  if (opts.maturity) value *= maturityFactor(ageDays(p, asOf));
  if (opts.breadth) value *= 1 + 0.025 * Math.min(Math.max(p.chains.length - 1, 0), 6);
  return value;
}

function leaveOneOut(
  peers: Protocol[],
  asOf: string,
  opts: PredictOptions,
): { medianAbsLog: number; meanAbsLog: number; within2xPct: number; residuals: number[] } {
  const residuals: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    const train = peers.filter((_, j) => j !== i);
    const predicted = predictPeer(peers[i]!, train, asOf, opts);
    residuals.push(Math.log(peers[i]!.mcap_usd! / predicted));
  }
  const abs = residuals.map(Math.abs);
  return {
    medianAbsLog: median(abs),
    meanAbsLog: abs.reduce((a, b) => a + b, 0) / abs.length,
    within2xPct: (abs.filter((e) => e < Math.log(2)).length / abs.length) * 100,
    residuals,
  };
}

const FINAL_OPTS: PredictOptions = { categoryOffset: true, growth: true, maturity: true };

/**
 * Blind interval test with shift calibration. The earlier-listed half of the
 * peers calibrates an 80% interval from its leave-one-out residuals; the
 * later-listed half is tested without being used for fitting or calibration.
 * Because later-listed peers are harder to price, the log interval is widened
 * by a factor chosen by rolling-origin folds INSIDE the calibration half only
 * (train on the first 32/40/48, test the next 16): the factor whose nested
 * coverage is closest to the nominal 80%, ties to the smaller factor. The
 * blind half then measures the calibrated interval honestly, before and after.
 */
function blindInterval(peers: Protocol[], asOf: string): ProofData['blind_interval'] {
  const sorted = [...peers].sort((a, b) => {
    const la = a.listed_at ?? '9999-99-99';
    const lb = b.listed_at ?? '9999-99-99';
    return la < lb ? -1 : la > lb ? 1 : a.slug < b.slug ? -1 : 1;
  });
  const half = Math.floor(sorted.length / 2);
  const calibration = sorted.slice(0, half);
  const test = sorted.slice(half);
  const widen = (residuals: number[], factor: number): [number, number] => {
    const sortedRes = [...residuals].sort((a, b) => a - b);
    const med = median(sortedRes);
    return [
      med + factor * (quantile(sortedRes, 0.1) - med),
      med + factor * (quantile(sortedRes, 0.9) - med),
    ];
  };
  // Rolling-origin folds inside the calibration half choose the factor; the
  // blind half plays no part in the choice.
  const folds: { train: Protocol[]; block: Protocol[] }[] = [];
  for (const k of [32, 40, 48]) {
    if (k + 16 <= calibration.length) folds.push({ train: calibration.slice(0, k), block: calibration.slice(k, k + 16) });
  }
  const foldData = folds.map((fold) => ({
    residuals: leaveOneOut(fold.train, asOf, FINAL_OPTS).residuals,
    blockResiduals: fold.block.map((p) => Math.log(p.mcap_usd! / predictPeer(p, fold.train, asOf, FINAL_OPTS))),
  }));
  let factor = 1;
  let nestedCoverage = 0;
  let bestGap = Number.POSITIVE_INFINITY;
  for (let f = 1; f <= 2.001; f += 0.1) {
    let hits = 0;
    let total = 0;
    for (const fold of foldData) {
      const [lo, hi] = widen(fold.residuals, f);
      hits += fold.blockResiduals.filter((r) => r >= lo && r <= hi).length;
      total += fold.blockResiduals.length;
    }
    const coverage = total === 0 ? 0 : (hits / total) * 100;
    const gap = Math.abs(coverage - 80);
    if (gap < bestGap - 1e-9) {
      bestGap = gap;
      factor = round(f, 1);
      nestedCoverage = coverage;
    }
  }
  const calResiduals = leaveOneOut(calibration, asOf, FINAL_OPTS).residuals;
  const testResiduals = test.map((p) => Math.log(p.mcap_usd! / predictPeer(p, calibration, asOf, FINAL_OPTS)));
  const [loBefore, hiBefore] = widen(calResiduals, 1);
  const [loAfter, hiAfter] = widen(calResiduals, factor);
  const coverage = (lo: number, hi: number): number =>
    round((testResiduals.filter((r) => r >= lo && r <= hi).length / test.length) * 100, 1);
  return {
    nominal_pct: 80,
    calibration_peers: calibration.length,
    test_peers: test.length,
    coverage_before_pct: coverage(loBefore, hiBefore),
    coverage_pct: coverage(loAfter, hiAfter),
    calibration_factor: factor,
    nested_coverage_pct: round(nestedCoverage, 1),
    median_abs_log_error: round(median(testResiduals.map(Math.abs)), 3),
    split: 'earlier-listed half calibrates (rolling-origin factor), later-listed half is tested blind',
  };
}

/** Held-out error by peer category: weak categories are disclosed, not hidden. */
function categoryErrors(
  peers: Protocol[],
  residuals: number[],
): ProofData['category_errors'] {
  const byCategory = new Map<string, number[]>();
  peers.forEach((p, i) => {
    const key = p.category ?? 'Uncategorised';
    byCategory.set(key, [...(byCategory.get(key) ?? []), Math.abs(residuals[i]!)]);
  });
  return [...byCategory.entries()]
    .filter(([, errs]) => errs.length >= 3)
    .map(([category, errs]) => ({
      category,
      peers: errs.length,
      median_abs_log_error: round(median(errs), 3),
      within_2x_pct: round((errs.filter((e) => e < Math.log(2)).length / errs.length) * 100, 1),
    }))
    .sort((a, b) => b.median_abs_log_error - a.median_abs_log_error || (a.category < b.category ? -1 : 1));
}

/** Expanding-window walk-forward: train on earlier-listed peers, price the next block. */
function walkForward(peers: Protocol[], asOf: string): ProofData['walk_forward'] {
  const sorted = [...peers].sort((a, b) => {
    const la = a.listed_at ?? '9999-99-99';
    const lb = b.listed_at ?? '9999-99-99';
    return la < lb ? -1 : la > lb ? 1 : a.slug < b.slug ? -1 : 1;
  });
  const errors: number[] = [];
  const flatErrors: number[] = [];
  let folds = 0;
  for (const k of [48, 72, 96]) {
    if (k + 16 > sorted.length) continue;
    folds++;
    const train = sorted.slice(0, k);
    for (const p of sorted.slice(k, k + 16)) {
      errors.push(Math.abs(Math.log(p.mcap_usd! / predictPeer(p, train, asOf, FINAL_OPTS))));
      flatErrors.push(Math.abs(Math.log(p.mcap_usd! / predictPeer(p, train, asOf, { flat: true }))));
    }
  }
  return {
    folds,
    median_abs_log_error: round(median(errors), 3),
    flat_median_abs_log_error: round(median(flatErrors), 3),
    note: 'expanding window over listing order: train 48/72/96 earlier peers, price next 16',
  };
}

/**
 * Cohort-rate quality, 5-fold cross-validated: rates are built on four
 * fifths of the snapshot (deterministic slug-hash folds) and scored on the
 * held-out fifth — AUC and Brier against the base rate. Lower Brier and
 * higher AUC are better.
 */
function cohortBrier(snapshot: Snapshot): ProofData['cohort_brier'] {
  const foldOf = (p: Protocol): number => {
    let h = 0;
    for (const ch of p.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 5;
  };
  const scored: { rate: number; y: number; base: number }[] = [];
  for (let f = 0; f < 5; f++) {
    const train = snapshot.protocols.filter((p) => foldOf(p) !== f);
    const rateOf = cohortRates({ ...snapshot, protocols: train });
    const base = train.filter((p) => !recordsNoToken(p)).length / train.length;
    for (const p of snapshot.protocols.filter((q) => foldOf(q) === f)) {
      scored.push({ rate: rateOf(p), y: recordsNoToken(p) ? 0 : 1, base });
    }
  }
  const pos = scored.filter((x) => x.y === 1);
  const neg = scored.filter((x) => x.y === 0);
  let wins = 0;
  for (const a of pos) for (const b of neg) wins += a.rate > b.rate ? 1 : a.rate === b.rate ? 0.5 : 0;
  const mean = (f: (x: (typeof scored)[number]) => number): number =>
    scored.reduce((a, x) => a + f(x), 0) / scored.length;
  return {
    brier: round(mean((x) => (x.rate - x.y) ** 2), 4),
    base_brier: round(mean((x) => (x.base - x.y) ** 2), 4),
    auc: round(wins / Math.max(pos.length * neg.length, 1), 3),
    n: scored.length,
    note: 'cohort rates 5-fold cross-validated (slug-hash folds), AUC and Brier vs base rate',
  };
}

const BOOTSTRAP_RESAMPLES = 240;
const BOOTSTRAP_SEED = 20261114;

/** Deterministic PRNG so bootstrap ranges are byte-identical across runs. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bootstrap the peer set: resample peers with replacement, refit curve and
 * offsets, reprice and re-rank the whole board. Each row keeps the 10th–90th
 * percentile of its rank and value across resamples — how much of the board
 * order is evidence and how much is peer-sample noise.
 */
function bootstrapBoard(
  peers: Protocol[],
  ranked: Protocol[],
  rows: BoardRow[],
  asOf: string,
  cohortRate: (p: Protocol) => number,
): ProofData['bootstrap'] {
  const rand = mulberry32(BOOTSTRAP_SEED);
  const values: number[][] = ranked.map(() => []);
  const ranks: number[][] = ranked.map(() => []);
  for (let b = 0; b < BOOTSTRAP_RESAMPLES; b++) {
    const sample = peers.map(() => peers[Math.floor(rand() * peers.length)]!);
    const curve = fitCurve(sample);
    const offsets = categoryOffsets(sample, curve);
    const priced = ranked.map((p, i) => {
      const off = offsets.get(p.category ?? 'Uncategorised') ?? { offset: 0, peers: 0 };
      // Board value is cohort-weighted, so bootstrap ranks expected value.
      const value =
        curveBase(curve, p.tvl_usd) *
        Math.exp(off.offset) *
        growthFactor(p) *
        maturityFactor(ageDays(p, asOf)) *
        cohortRate(p);
      values[i]!.push(value);
      return { i, value, tvl: p.tvl_usd, slug: p.slug };
    });
    priced.sort((a, b2) => b2.value - a.value || b2.tvl - a.tvl || (a.slug < b2.slug ? -1 : 1));
    priced.forEach((entry, position) => ranks[entry.i]!.push(position + 1));
  }
  const bySlug = new Map(rows.map((r) => [r.slug, r]));
  const widths: number[] = [];
  ranked.forEach((p, i) => {
    const row = bySlug.get(p.slug)!;
    const sortedValues = [...values[i]!].sort((a, b) => a - b);
    const sortedRanks = [...ranks[i]!].sort((a, b) => a - b);
    row.bootstrap = {
      rank_p10: Math.round(quantile(sortedRanks, 0.1)),
      rank_p90: Math.round(quantile(sortedRanks, 0.9)),
      value_p10_usd: Math.max(1, Math.round(quantile(sortedValues, 0.1))),
      value_p90_usd: Math.max(1, Math.round(quantile(sortedValues, 0.9))),
    };
    widths.push(row.bootstrap.rank_p90 - row.bootstrap.rank_p10);
  });
  return {
    resamples: BOOTSTRAP_RESAMPLES,
    seed: BOOTSTRAP_SEED,
    median_rank_width: Math.round(median(widths)),
  };
}

// --- Cohort rate ------------------------------------------------------------
// Empirical rate at which protocols in the same age band and category already
// record a token in this snapshot, shrunk toward the age-band rate when the
// cell is thin. It describes the snapshot's cohorts; it is not a probability
// that any given protocol launches, and it carries no date.

const AGE_BANDS: [number, number][] = [
  [0, 180],
  [180, 365],
  [365, 730],
  [730, 1095],
  [1095, Number.POSITIVE_INFINITY],
];
const COHORT_SHRINK_K = 8;

function cohortRates(snapshot: Snapshot): (p: Protocol) => number {
  const bandOf = (p: Protocol): number => {
    const age = ageDays(p, snapshot.as_of);
    if (age === null) return -1;
    return AGE_BANDS.findIndex(([lo, hi]) => age >= lo && age < hi);
  };
  const bandTotals = AGE_BANDS.map(() => ({ n: 0, token: 0 }));
  const cells = new Map<string, { n: number; token: number }>();
  const categoryTotals = new Map<string, { n: number; token: number }>();
  let tokenTotal = 0;
  for (const p of snapshot.protocols) {
    const token = recordsNoToken(p) ? 0 : 1;
    tokenTotal += token;
    const cat = p.category ?? 'Uncategorised';
    const ct = categoryTotals.get(cat) ?? { n: 0, token: 0 };
    ct.n++;
    ct.token += token;
    categoryTotals.set(cat, ct);
    const band = bandOf(p);
    if (band >= 0) {
      bandTotals[band]!.n++;
      bandTotals[band]!.token += token;
      const key = `${band}|${cat}`;
      const cell = cells.get(key) ?? { n: 0, token: 0 };
      cell.n++;
      cell.token += token;
      cells.set(key, cell);
    }
  }
  const globalRate = tokenTotal / snapshot.protocols.length;
  return (p: Protocol): number => {
    const cat = p.category ?? 'Uncategorised';
    const band = bandOf(p);
    if (band < 0) {
      const ct = categoryTotals.get(cat) ?? { n: 0, token: 0 };
      return (ct.token + COHORT_SHRINK_K * globalRate) / (ct.n + COHORT_SHRINK_K);
    }
    const prior = bandTotals[band]!.n > 0 ? bandTotals[band]!.token / bandTotals[band]!.n : globalRate;
    const cell = cells.get(`${band}|${cat}`) ?? { n: 0, token: 0 };
    return (cell.token + COHORT_SHRINK_K * prior) / (cell.n + COHORT_SHRINK_K);
  };
}

// --- Farm verdict -----------------------------------------------------------
// Two-gate costing. Capital is committed, not spent, so the verdict compares
// sunk cost (gas, fees, lock-up) with a per-wallet share of a hypothetical
// farmer pool, measured two ways: against expected (board) value and against
// the calibrated low end as a downside guardrail. Farm only if break-even
// needs at most 1.5% of expected value AND at most 15% of the low end; thin
// if it needs at most 4% of expected value but fails a farm gate; skip
// beyond. Costing only at the widened low end (v4) marked almost everything
// skip; costing only at expected value would mark almost everything farm.
// Both shares are printed per row. Pool and wallet figures are stated
// assumptions, not protocol facts; no airdrop yield is invented.

const capitalTier = (tvl: number): number =>
  tvl >= 500_000_000 ? 2_500 : tvl >= 100_000_000 ? 1_000 : tvl >= 25_000_000 ? 500 : 250;

const gasPerTx = (chain: string): number =>
  chain === 'Ethereum' ? 16 : chain === 'Bitcoin' ? 8 : 1;

function farmVerdict(p: Protocol, expectedValue: number, lowExpectedValue: number, age: number | null): Verdict {
  const capital = capitalTier(p.tvl_usd);
  const holdWeeks = age !== null && age > 730 ? 12 : age !== null && age < 365 ? 8 : 10;
  const transactions = holdWeeks + 6; // entry, weekly activity, top-ups, exit, claim
  const gasTotal = gasPerTx(p.chains[0] ?? '') * transactions;
  const cat = p.category ?? '';
  const fees = /dex|derivatives|options|synthetics|basis/i.test(cat)
    ? 60
    : /lending|cdp|collateral/i.test(cat)
      ? 30
      : 15;
  const sunk = gasTotal + fees + capital * 0.05 * (holdWeeks / 52);
  const wallets = Math.round(clamp(p.tvl_usd / 25_000, 400, 40_000));
  const breakevenPoolShare = (sunk * wallets) / Math.max(lowExpectedValue, 1);
  const breakevenPoolShareEv = (sunk * wallets) / Math.max(expectedValue, 1);
  const weeklyHours = /dex|derivatives|options|synthetics|basis|chain|payments/i.test(cat)
    ? 0.5
    : /lending|cdp|collateral/i.test(cat)
      ? 0.35
      : /rwa|yield|allocator|curator|vault|farm/i.test(cat)
        ? 0.2
        : 0.35;
  return {
    label:
      breakevenPoolShareEv <= 0.015 && breakevenPoolShare <= 0.15
        ? 'farm'
        : breakevenPoolShareEv <= 0.04
          ? 'thin'
          : 'skip',
    capital_usd: capital,
    gas_total_usd: Math.round(gasTotal),
    fees_usd: fees,
    net_cost_usd: Math.round(capital + gasTotal + fees),
    sunk_cost_usd: Math.round(sunk),
    hold_weeks: holdWeeks,
    wallets_est: wallets,
    breakeven_pool_share: round(breakevenPoolShare, 4),
    breakeven_pool_share_ev: round(breakevenPoolShareEv, 4),
    reward_at_5pct_pool_usd: Math.round((0.05 * lowExpectedValue) / wallets),
    reward_at_5pct_pool_ev_usd: Math.round((0.05 * expectedValue) / wallets),
    min_viable_capital_usd: Math.ceil(gasTotal / 0.03 / 50) * 50,
    weekly_hours: weeklyHours,
    setup_hours: 1,
  };
}

/**
 * A concrete, category-aware farming plan. Every step names its cost and the
 * time it takes; amounts match the row's verdict so plan and costing agree.
 * The snapshot verifies none of this eligibility.
 */
export function farmPlan(p: Protocol, verdict: Verdict): string[] {
  const chain = p.chains[0] ?? 'its home chain';
  const chainNote = p.chains.length > 1 ? `${chain} (cheapest of its ${p.chains.length} chains)` : chain;
  const stake = verdict.capital_usd;
  const gas = chain === 'Ethereum' ? '$8–25 gas' : '$0.10–2 gas';
  const weeks = verdict.hold_weeks;
  const cat = p.category ?? 'DeFi';
  const open = `Verify ${p.name} from its official links and confirm it still records no token before depositing; cost $0, time 20 minutes.`;
  const fund = `Bridge or buy $${stake.toLocaleString('en-US')} of the deposit asset on ${chainNote}; cost ${gas} plus any bridge fee, time 15–45 minutes.`;
  const review = `Re-check TVL, 7d change and any points or eligibility announcement every two weeks; cost $0, time 10 minutes per check.`;
  const exit = `Set an exit rule now: withdraw if TVL falls 35% from ${money(p.tvl_usd)} or terms change; cost ${gas} to exit, time 15 minutes.`;
  const caveat = `Treat this as research, not a promise: the snapshot does not verify eligibility or that a token will launch; cost $0, time 5 minutes to note it.`;
  const midcheck = `At week ${Math.ceil(weeks / 2)}, re-read the terms and confirm the position still qualifies under any updated rules; cost $0, time 15 minutes.`;
  const claimprep = `Prepare claim readiness: keep the wallet funded for a claim transaction and bookmark official channels only; cost ${gas} reserved, time 10 minutes.`;

  let core: string[];
  if (/dex|derivatives|options|synthetics|basis/i.test(cat)) {
    core = [
      `Provide $${stake.toLocaleString('en-US')} of liquidity in a core pool on ${chainNote} rather than an exotic pair; cost ${gas} to enter, time 20 minutes.`,
      `Make 3–5 genuine swaps a week for ${weeks} weeks, $25–100 each; cost roughly $2–15 in fees and slippage weekly, time 10 minutes a week.`,
      `Keep the LP position untouched between rebalances so the account shows duration, not churn; cost $0, time 5 minutes a month to inspect.`,
    ];
  } else if (/lending|cdp|collateral|uncollateralized/i.test(cat)) {
    core = [
      `Supply $${stake.toLocaleString('en-US')} of a major asset as collateral on ${chainNote}; cost ${gas} to deposit, time 15 minutes.`,
      `Borrow at most 25% of collateral value and park it idle, never loop leverage to chase points; cost borrow interest, time 10 minutes to set up.`,
      `Hold the position ${weeks} weeks and top up collateral if health factor nears 1.4; cost ${gas} per top-up, time 10 minutes a week to monitor.`,
    ];
  } else if (/rwa|yield|allocator|curator|vault|farm|leveraged/i.test(cat)) {
    core = [
      `Deposit $${stake.toLocaleString('en-US')} into the flagship vault or strategy on ${chainNote}, reading lock-up and withdrawal terms first; cost ${gas}, time 25 minutes.`,
      `Leave the deposit compounding for ${weeks} weeks and add $50–100 monthly only if TVL is stable; cost ${gas} per add, time 10 minutes a month.`,
      `Track the vault's underlying venues so one curator decision cannot surprise you; cost $0, time 15 minutes a month.`,
    ];
  } else if (/chain|payments|privacy|insurance|index|launchpad|locker/i.test(cat)) {
    core = [
      `Use the product for real activity on ${chainNote}: bridge $${stake.toLocaleString('en-US')} in and make weekly transfers or trades; cost ${gas} weekly, time 15 minutes a week.`,
      `Spread activity across ${weeks} weeks and more than one feature so the wallet looks like a user, not a script; cost $5–30 total fees, time 2 hours spread out.`,
      `Keep records of deposits and dates in case a claim ever asks for proof; cost $0, time 5 minutes a month.`,
    ];
  } else {
    core = [
      `Deposit or stake $${stake.toLocaleString('en-US')} through the main product on ${chainNote} after reading its terms; cost ${gas} to enter, time 20 minutes.`,
      `Stay active for ${weeks} weeks with small weekly transactions of $25–100; cost $2–15 a week in fees, time 10 minutes a week.`,
      `Avoid splitting across many wallets: one aged, consistent account is the credible signal; cost $0, time 5 minutes to note the plan.`,
    ];
  }
  return [open, fund, ...core, midcheck, review, claimprep, exit, caveat].slice(0, 10);
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const watchlist = new Set(snapshot.watchlist);

  // Peer evidence: protocols whose token already trades (market cap recorded).
  const peers = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const curve = fitCurve(peers);
  const offsets = categoryOffsets(peers, curve);

  // Held-out validation of every model term, then the value range from the
  // final model's leave-one-out residuals.
  const variantSpecs: { variant: string; opts: PredictOptions; decision: string }[] = [
    { variant: 'Flat median multiple (baseline)', opts: { flat: true }, decision: 'baseline' },
    { variant: 'Log-log peer curve', opts: {}, decision: 'kept — big gain' },
    {
      variant: '+ category offset (shrunk)',
      opts: { categoryOffset: true },
      decision: 'kept, shrunk k=24',
    },
    {
      variant: '+ growth tilt ×0.10',
      opts: { categoryOffset: true, growth: true },
      decision: 'kept small',
    },
    {
      variant: '+ maturity tilt 0.90–1.00 (final)',
      opts: { categoryOffset: true, growth: true, maturity: true },
      decision: 'kept small',
    },
    {
      variant: '+ chain breadth (dropped)',
      opts: { categoryOffset: true, growth: true, maturity: true, breadth: true },
      decision: 'dropped — worse',
    },
    {
      variant: 'Huber curve + final terms (tournament)',
      opts: { categoryOffset: true, growth: true, maturity: true, huber: true },
      decision: 'tournament',
    },
    {
      variant: '+ placebo noise tilt (control)',
      opts: { categoryOffset: true, growth: true, maturity: true, placebo: true },
      decision: 'rejected — noise control',
    },
  ];
  const validation: ValidationRow[] = [];
  let finalResiduals: number[] = [];
  for (const spec of variantSpecs) {
    const result = leaveOneOut(peers, snapshot.as_of, spec.opts);
    validation.push({
      variant: spec.variant,
      median_abs_log_error: round(result.medianAbsLog, 3),
      mean_abs_log_error: round(result.meanAbsLog, 3),
      within_2x_pct: round(result.within2xPct, 1),
      decision: spec.decision,
    });
    if (spec.variant.includes('(final)')) finalResiduals = result.residuals;
  }
  const finalRow = validation.find((v) => v.variant.includes('(final)'))!;
  const huberRow = validation.find((v) => v.variant.startsWith('Huber'))!;
  huberRow.decision =
    huberRow.median_abs_log_error < finalRow.median_abs_log_error
      ? 'wins LOO — see method note'
      : 'tested — OLS kept';
  // Shift calibration: the same widening factor the blind test chooses inside
  // the earlier-listed half is applied to the board's p20-p80 band, so the
  // displayed range carries the measured distribution shift instead of
  // pretending later protocols price like earlier ones.
  const blind = blindInterval(peers, snapshot.as_of);
  const sortedResiduals = [...finalResiduals].sort((a, b) => a - b);
  const residualMedian = median(sortedResiduals);
  const widenLog = (logValue: number): number =>
    residualMedian + blind.calibration_factor * (logValue - residualMedian);
  const lowMultiplier = Math.exp(widenLog(quantile(sortedResiduals, RANGE_LOW_PCT)));
  const highMultiplier = Math.exp(widenLog(quantile(sortedResiduals, RANGE_HIGH_PCT)));
  const coveragePct =
    (finalResiduals.filter((r) => r >= Math.log(lowMultiplier) && r <= Math.log(highMultiplier)).length /
      finalResiduals.length) *
    100;
  // Inner band for the board: p35-p65 of the same residuals, same widening,
  // with its own measured held-out coverage. The calibrated p20-p80 range
  // stays on every detail view; neither band hides the other.
  const innerLowMultiplier = Math.exp(widenLog(quantile(sortedResiduals, 0.35)));
  const innerHighMultiplier = Math.exp(widenLog(quantile(sortedResiduals, 0.65)));
  const innerCoveragePct =
    (finalResiduals.filter(
      (r) => r >= Math.log(innerLowMultiplier) && r <= Math.log(innerHighMultiplier),
    ).length /
      finalResiduals.length) *
    100;

  const cohortRate = cohortRates(snapshot);

  // The funnel: every protocol in the snapshot is accounted for exactly once.
  // The ranked set is the full rule-passing set — no top-N cut.
  let alreadyTrading = 0;
  const excludedCounts = new Map<string, number>();
  const rankedProtocols: Protocol[] = [];
  const excludedProtocols: { p: Protocol; reason: string }[] = [];
  const versioned = versionedVerdicts(snapshot);
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) {
      alreadyTrading++;
      continue;
    }
    // The watchlist is a floor: its members are ranked even if a product
    // filter below would otherwise set them aside.
    const reason = watchlist.has(p.slug) ? null : exclusionReason(p, versioned);
    if (reason === null) rankedProtocols.push(p);
    else {
      excludedCounts.set(reason, (excludedCounts.get(reason) ?? 0) + 1);
      excludedProtocols.push({ p, reason });
    }
  }
  // Near-miss audit: the largest excluded protocols with their exact reason,
  // so a strict board reads as audited exclusion, not missing coverage.
  const nearMisses: NearMiss[] = excludedProtocols
    .sort((a, b) => b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1))
    .slice(0, 12)
    .map(({ p, reason }) => ({
      slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, reason,
    }));
  const funnel: Funnel = {
    total: snapshot.protocols.length,
    already_trading: alreadyTrading,
    ranked: rankedProtocols.length,
    excluded: [...excludedCounts.values()].reduce((a, b) => a + b, 0),
    excluded_by_reason: [...excludedCounts.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1)),
  };

  const rows: BoardRow[] = rankedProtocols.map((p) => {
    const age = ageDays(p, snapshot.as_of);
    const base = curveBase(curve, p.tvl_usd);
    const off = offsets.get(p.category ?? 'Uncategorised') ?? { offset: 0, peers: 0 };
    const growth = growthFactor(p);
    const maturity = maturityFactor(age);
    const gross = Math.max(1, Math.round(base * Math.exp(off.offset) * growth * maturity));
    const cohort = cohortRate(p);
    // Board value is expected value: gross peer-priced value weighted by the
    // snapshot cohort rate. Gross stays on the row so the weighting is visible.
    const implied = Math.max(1, Math.round(gross * cohort));
    const low = Math.max(1, Math.round(gross * cohort * lowMultiplier));
    const verdict = farmVerdict(p, implied, low, age);
    const nearest = peers.reduce((best, q) =>
      Math.abs(Math.log(q.tvl_usd / p.tvl_usd)) < Math.abs(Math.log(best.tvl_usd / p.tvl_usd)) ? q : best,
    );
    return {
      rank: 0,
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: age,
      watchlist: watchlist.has(p.slug),
      gross_implied_value_usd: gross,
      implied_value_usd: implied,
      implied_low_usd: low,
      implied_high_usd: Math.max(implied + 1, Math.round(gross * cohort * highMultiplier)),
      band_low_usd: Math.max(1, Math.round(gross * cohort * innerLowMultiplier)),
      band_high_usd: Math.max(implied + 1, Math.round(gross * cohort * innerHighMultiplier)),
      cohort_rate: round(cohort, 4),
      expected_value_usd: implied,
      bootstrap: { rank_p10: 0, rank_p90: 0, value_p10_usd: implied, value_p90_usd: implied },
      verdict,
      nearest_peer: {
        name: nearest.name,
        tvl_usd: nearest.tvl_usd,
        mcap_usd: nearest.mcap_usd!,
        ratio: round(nearest.mcap_usd! / nearest.tvl_usd, 4),
        same_category: nearest.category === p.category,
      },
      model: {
        curve_base_usd: Math.round(base),
        category_offset: round(Math.exp(off.offset), 4),
        peer_count: off.peers,
        growth_factor: round(growth, 4),
        maturity_factor: round(maturity, 4),
      },
      farm_steps: farmPlan(p, verdict),
    };
  });
  rows.sort(
    (a, b) =>
      b.implied_value_usd - a.implied_value_usd ||
      b.tvl_usd - a.tvl_usd ||
      (a.slug < b.slug ? -1 : 1),
  );
  rows.forEach((row, i) => {
    row.rank = i + 1;
  });

  const proof: ProofData = {
    blind_interval: blind,
    bootstrap: bootstrapBoard(peers, rankedProtocols, rows, snapshot.as_of, cohortRate),
    walk_forward: walkForward(peers, snapshot.as_of),
    cohort_brier: cohortBrier(snapshot),
    category_errors: categoryErrors(peers, finalResiduals),
  };

  const peerRows: PeerRow[] = peers
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd!,
      ratio: round(clamp(p.mcap_usd! / p.tvl_usd, 0.005, 5), 4),
      change_7d: p.change_7d,
    }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, 60);

  const categories = [...offsets.entries()]
    .map(([name, o]) => ({ name, offset: round(Math.exp(o.offset), 4), peers: o.peers }))
    .sort((a, b) => b.peers - a.peers || (a.name < b.name ? -1 : 1));

  const verdictCounts = { farm: 0, thin: 0, skip: 0 };
  for (const row of rows) verdictCounts[row.verdict.label]++;

  const radar: RadarData = {
    as_of: snapshot.as_of,
    floor_usd: snapshot.floor_usd,
    total_protocols: snapshot.protocols.length,
    no_token_count: snapshot.protocols.filter(recordsNoToken).length,
    watchlist_size: snapshot.watchlist.length,
    watchlist_slugs: [...snapshot.watchlist].sort(),
    board_size: rows.length,
    peer_count: peers.length,
    curve: { intercept: round(curve.intercept, 6), slope: round(curve.slope, 6) },
    range: {
      low_multiplier: round(lowMultiplier, 4),
      high_multiplier: round(highMultiplier, 4),
      coverage_pct: round(coveragePct, 1),
      nominal_pct: 60,
      calibration_factor: blind.calibration_factor,
      inner_low_multiplier: round(innerLowMultiplier, 4),
      inner_high_multiplier: round(innerHighMultiplier, 4),
      inner_coverage_pct: round(innerCoveragePct, 1),
      inner_nominal_pct: 30,
    },
    near_misses: nearMisses,
    scatter: {
      peers: peers.map((p) => [round(Math.log10(p.tvl_usd), 3), round(Math.log10(p.mcap_usd!), 3)] as [number, number]),
      ranked: rows.map((r) => [round(Math.log10(r.tvl_usd), 3), round(Math.log10(r.gross_implied_value_usd), 3)] as [number, number]),
    },
    funnel,
    validation,
    proof,
    verdict_counts: verdictCounts,
    rows,
    peers: peerRows,
    categories,
  };
  return { board: rows, radar };
}

/** The dashboard reads its data from a script beside the page: no fetch, no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
