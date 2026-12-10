// PreToken Ledger model v14: odds-weighted implied launch value, sealed snapshot only.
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
  sunk_cost_usd: number; // gas + fees + carry; capital itself is recoverable in principle
  carry_usd: number; // capital lock-up carry inside sunk: 4% T-bill, halved when the deposit earns
  hold_weeks: number;
  wallets_est: number; // estimated qualifying wallets the pool would split across
  breakeven_pool_share: number; // share of calibrated low-end value that must reach farmers to cover sunk cost (extreme tail, printed)
  breakeven_pool_share_ev: number; // same share measured against expected (board) value
  breakeven_pool_share_inner: number; // same share against the inner-band (p35) downside; the farm guardrail
  gas_chain: string; // cheapest chain the plan farms on; gas is costed there, not on chains[0]
  reward_at_5pct_pool_usd: number; // per-wallet reward if pool is 5% of low end
  reward_at_5pct_pool_ev_usd: number; // per-wallet reward if pool is 5% of expected value
  reward_at_5pct_pool_inner_usd: number; // per-wallet reward if pool is 5% of inner-band downside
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
  odds_rate: number; // 20/80 cohort + fitted logistic peer-record odds; board weight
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
  loo_miss: number; // exp(median |log error|), leave-one-out
  wf_block_miss: number; // frozen-train blocks of 16 later-listed peers
  wf_1step_miss: number; // expanding one-step walk-forward, dated peers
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
    median_log_width: number; // median calibrated interval width in log space, blind half
    split: string;
  };
  bootstrap: { resamples: number; seed: number; median_rank_width: number };
  walk_forward: {
    folds: number; median_abs_log_error: number; flat_median_abs_log_error: number; note: string;
    one_step: { n: number; median_abs_log_error: number; miss: number; flat_miss: number };
  };
  odds: {
    auc: number; brier: number; base_brier: number; n: number;
    cohort_auc: number; cohort_brier: number; logistic_auc: number; logistic_brier: number;
    time_auc: number; time_brier: number; note: string;
  };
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
  curve_quad: { a: number; b: number; c: number }; // ln mcap = a + b*(lnTVL-17) + c*(lnTVL-17)^2/4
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
const OFFSET_SHRINK_K = 36; // category offset weight n/(n+k); tournament-tuned
const GROWTH_TILT = 0.2; // tournament: improves LOO and both walk-forwards vs 0.10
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
  const slope = sxy / (sxx + 3); // slope ridge: tournament v8 (was +1)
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

/** Ridge quadratic in ln TVL (basis centred at 17); tournament variant + ensemble half. */
function fitQuad(peers: Protocol[]): [number, number, number] {
  const X = peers.map((p) => { const x = Math.log(p.tvl_usd) - 17; return [1, x, (x * x) / 4]; });
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const A = [0, 1, 2].map((a) => [0, 1, 2].map((b) =>
    X.reduce((sum, r) => sum + r[a]! * r[b]!, 0) + (a === b && a > 0 ? 0.1 : 0)));
  const bb = [0, 1, 2].map((a) => X.reduce((sum, r, i) => sum + r[a]! * y[i]!, 0));
  // Gaussian elimination, 3x3.
  const M = A.map((row, i) => [...row, bb[i]!]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c; r < 3; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[piv]![c]!)) piv = r;
    [M[c], M[piv]] = [M[piv]!, M[c]!];
    const d = M[c]![c]!;
    for (let j = c; j < 4; j++) M[c]![j]! /= d;
    for (let r = 0; r < 3; r++) {
      if (r !== c && M[r]![c] !== 0) {
        const f = M[r]![c]!;
        for (let j = c; j < 4; j++) M[r]![j]! -= f * M[c]![j]!;
      }
    }
  }
  return [M[0]![3]!, M[1]![3]!, M[2]![3]!];
}

const quadBase = (coef: [number, number, number], tvl: number): number => {
  const x = Math.log(Math.max(tvl, 1)) - 17;
  return Math.exp(coef[0] + coef[1] * x + (coef[2] * x * x) / 4);
};

/** Theil-Sen slope (median pairwise) + median intercept. Tournament variant. */
function fitTheilSen(peers: Protocol[]): Curve {
  const slopes: number[] = [];
  for (let i = 0; i < peers.length; i++) {
    for (let j = i + 1; j < peers.length; j++) {
      const dx = Math.log(peers[j]!.tvl_usd) - Math.log(peers[i]!.tvl_usd);
      if (Math.abs(dx) > 1e-9) slopes.push((Math.log(peers[j]!.mcap_usd!) - Math.log(peers[i]!.mcap_usd!)) / dx);
    }
  }
  const slope = median(slopes);
  return { intercept: median(peers.map((p) => Math.log(p.mcap_usd!) - slope * Math.log(p.tvl_usd))), slope };
}

/** Median (quantile) regression by smoothed pinball IRLS. Tournament variant. */
function fitQuantile(peers: Protocol[]): Curve {
  let curve = fitCurve(peers);
  const xs = peers.map((p) => Math.log(p.tvl_usd) - 17);
  const ys = peers.map((p) => Math.log(p.mcap_usd!));
  let a = curve.intercept + curve.slope * 17;
  let b = curve.slope;
  for (let iter = 0; iter < 120; iter++) {
    let ga = 0;
    let gb = 0;
    for (let i = 0; i < xs.length; i++) {
      const r = ys[i]! - (a + b * xs[i]!);
      const d = r < -0.05 ? -0.5 : r > 0.05 ? 0.5 : r / 0.1 / 2;
      ga -= d;
      gb -= d * xs[i]!;
    }
    const lr = 0.02 / (1 + iter * 0.02);
    a -= (lr * ga * 10) / xs.length;
    b -= (lr * gb) / xs.length;
  }
  curve = { intercept: a - b * 17, slope: b };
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

// Maturity tilt retuned in v9 (0.83 floor, was 0.85): balanced tournament
// score improves (block and one-step walk-forward both fall; LOO rises
// slightly and is disclosed in the validation table).
const maturityFactor = (age: number | null): number =>
  0.83 + 0.17 * (Math.min(age ?? 365, 1095) / 1095);

interface PredictOptions {
  flat?: boolean;
  huber?: boolean;
  placebo?: boolean;
  categoryOffset?: boolean;
  growth?: boolean;
  maturity?: boolean;
  breadth?: boolean;
  kind?: 'lin' | 'quad' | 'ensemble' | 'ensemble70' | 'ensemble65' | 'ensemble50' | 'huberEnsemble' | 'theilsen' | 'quantile' | 'local' | 'wls';
}

/** Predict a peer's market cap from the other peers; used for validation. */
function predictPeer(p: Protocol, train: Protocol[], asOf: string, opts: PredictOptions): number {
  if (opts.flat) {
    const ratios = train.map((o) => clamp(o.mcap_usd! / o.tvl_usd, 0.005, 5));
    return p.tvl_usd * median(ratios);
  }
  if (opts.placebo && opts.kind === 'ensemble') {
    let h = 0x811c9dc5;
    for (const ch of p.slug) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193); }
    return predictPeer(p, train, asOf, { kind: 'ensemble' }) * (1 + 0.3 * (((h >>> 0) % 1000) / 1000 - 0.5));
  }
  if (opts.kind === 'quad') return quadBase(fitQuad(train), p.tvl_usd);
  if (opts.kind === 'huberEnsemble') {
    // v11 test: Huber-robust linear half inside the same 75/25 ensemble.
    const linH = predictPeer(p, train, asOf, { categoryOffset: true, growth: true, maturity: true, huber: true });
    const curveH = fitCurveHuber(train);
    const offH = categoryOffsets(train, curveH).get(p.category ?? 'Uncategorised');
    const quadH = quadBase(fitQuad(train), p.tvl_usd) * Math.exp(1.25 * (offH?.offset ?? 0));
    return Math.exp(0.75 * Math.log(linH) + 0.25 * Math.log(quadH));
  }
  if (opts.kind === 'ensemble' || opts.kind === 'ensemble70' || opts.kind === 'ensemble65' || opts.kind === 'ensemble50') {
    // Final: 75/25 log-average of tuned linear (slope ridge +3 in v8) and
    // quadratic, with the shrunk category offset also applied (x1.25 in log
    // space) to the quadratic half, which otherwise carries no category
    // term. The 70/30 and 50/50 forms stay as tournament rows: 70/30 was
    // tested in v8 and lost on balanced LOO/block/one-step score.
    const lin = predictPeer(p, train, asOf, { categoryOffset: true, growth: true, maturity: true });
    if (opts.kind === 'ensemble50') return Math.sqrt(lin * quadBase(fitQuad(train), p.tvl_usd));
    const curve = fitCurve(train);
    const off = categoryOffsets(train, curve).get(p.category ?? 'Uncategorised');
    if (opts.kind === 'ensemble70') {
      const quad70 = quadBase(fitQuad(train), p.tvl_usd) * Math.exp(1.5 * (off?.offset ?? 0));
      return Math.exp(0.7 * Math.log(lin) + 0.3 * Math.log(quad70));
    }
    if (opts.kind === 'ensemble65') {
      const quad65 = quadBase(fitQuad(train), p.tvl_usd) * Math.exp(1.25 * (off?.offset ?? 0));
      return Math.exp(0.65 * Math.log(lin) + 0.35 * Math.log(quad65));
    }
    const quad = quadBase(fitQuad(train), p.tvl_usd) * Math.exp(1.25 * (off?.offset ?? 0));
    return Math.exp(0.75 * Math.log(lin) + 0.25 * Math.log(quad));
  }
  let curve: Curve;
  if (opts.huber) curve = fitCurveHuber(train);
  else if (opts.kind === 'theilsen') curve = fitTheilSen(train);
  else if (opts.kind === 'quantile') curve = fitQuantile(train);
  else if (opts.kind === 'local' || opts.kind === 'wls') {
    const w = train.map((q) =>
      opts.kind === 'local'
        ? Math.exp(-0.5 * ((Math.log(q.tvl_usd) - Math.log(p.tvl_usd)) / 2) ** 2)
        : Math.sqrt(q.tvl_usd / 1e7),
    );
    const sw = w.reduce((a2, b2) => a2 + b2, 0);
    const mx = train.reduce((a2, q, i) => a2 + w[i]! * Math.log(q.tvl_usd), 0) / sw;
    const my = train.reduce((a2, q, i) => a2 + w[i]! * Math.log(q.mcap_usd!), 0) / sw;
    let sxy = 0;
    let sxx = 0;
    train.forEach((q, i) => {
      sxy += w[i]! * (Math.log(q.tvl_usd) - mx) * (Math.log(q.mcap_usd!) - my);
      sxx += w[i]! * (Math.log(q.tvl_usd) - mx) ** 2;
    });
    const slope = sxy / (sxx + 1);
    curve = { intercept: my - slope * mx, slope };
  } else curve = fitCurve(train);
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

const FINAL_OPTS: PredictOptions = { kind: 'ensemble' }; // tournament winner, see validation table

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
/**
 * Category scale for studentized intervals: a category's mean absolute
 * leave-one-out residual deviation, shrunk toward the global value
 * (weight n/(n+12)), relative to global. Categories that priced noisily
 * held-out get wider intervals; quiet categories get narrower ones.
 */
function categoryScales(
  train: Protocol[],
  residuals: number[],
): (p: Protocol) => number {
  const medRes = median(residuals);
  const globalScale = median(residuals.map((r) => Math.abs(r - medRes))) || 1;
  const groups = new Map<string, number[]>();
  train.forEach((p, i) => {
    const key = p.category ?? 'Uncategorised';
    groups.set(key, [...(groups.get(key) ?? []), Math.abs(residuals[i]! - medRes)]);
  });
  const scales = new Map<string, number>();
  for (const [key, devs] of groups) {
    const meanDev = devs.reduce((a, b) => a + b, 0) / devs.length;
    scales.set(key, ((devs.length * meanDev + 12 * globalScale) / (devs.length + 12)) / globalScale);
  }
  return (p: Protocol): number => scales.get(p.category ?? 'Uncategorised') ?? 1;
}

function blindInterval(peers: Protocol[], asOf: string): ProofData['blind_interval'] {
  const sorted = [...peers].sort((a, b) => {
    const la = a.listed_at ?? '9999-99-99';
    const lb = b.listed_at ?? '9999-99-99';
    return la < lb ? -1 : la > lb ? 1 : a.slug < b.slug ? -1 : 1;
  });
  const half = Math.floor(sorted.length / 2);
  const calibration = sorted.slice(0, half);
  const test = sorted.slice(half);
  // Studentized interval: residual quantiles widened by the factor and by
  // the protocol's category scale (see categoryScales).
  const intervalFor = (
    residuals: number[],
    scale: (p: Protocol) => number,
    p: Protocol,
    factor: number,
  ): [number, number] => {
    const sortedRes = [...residuals].sort((a, b) => a - b);
    const med = median(sortedRes);
    const s = scale(p);
    return [
      med + factor * s * (quantile(sortedRes, 0.1) - med),
      med + factor * s * (quantile(sortedRes, 0.9) - med),
    ];
  };
  // Rolling-origin folds inside the calibration half choose the factor; the
  // blind half plays no part in the choice.
  const folds: { train: Protocol[]; block: Protocol[] }[] = [];
  for (const k of [32, 40, 48]) {
    if (k + 16 <= calibration.length) folds.push({ train: calibration.slice(0, k), block: calibration.slice(k, k + 16) });
  }
  const foldData = folds.map((fold) => {
    const residuals = leaveOneOut(fold.train, asOf, FINAL_OPTS).residuals;
    return {
      residuals,
      scale: categoryScales(fold.train, residuals),
      block: fold.block.map((p) => ({
        p,
        residual: Math.log(p.mcap_usd! / predictPeer(p, fold.train, asOf, FINAL_OPTS)),
      })),
    };
  });
  // Conformal-style choice: smallest widening whose nested (rolling-origin,
  // calibration-half-only) coverage reaches the nominal 80% — undercovering
  // is penalised, not treated as equally close.
  let factor = 2;
  let nestedCoverage = 0;
  for (let f = 0.8; f <= 2.501; f += 0.01) { // fine grid: narrowest factor reaching nominal
    let hits = 0;
    let total = 0;
    for (const fold of foldData) {
      for (const { p, residual } of fold.block) {
        const [lo, hi] = intervalFor(fold.residuals, fold.scale, p, f);
        if (residual >= lo && residual <= hi) hits++;
        total++;
      }
    }
    const coverage = total === 0 ? 0 : (hits / total) * 100;
    nestedCoverage = coverage;
    factor = round(f, 2);
    if (coverage >= 80) break;
  }
  const calResiduals = leaveOneOut(calibration, asOf, FINAL_OPTS).residuals;
  const calScale = categoryScales(calibration, calResiduals);
  const testData = test.map((p) => ({
    p,
    residual: Math.log(p.mcap_usd! / predictPeer(p, calibration, asOf, FINAL_OPTS)),
  }));
  const coverageAt = (f: number): number =>
    round(
      (testData.filter(({ p, residual }) => {
        const [lo, hi] = intervalFor(calResiduals, calScale, p, f);
        return residual >= lo && residual <= hi;
      }).length /
        test.length) *
        100,
      1,
    );
  const widths = testData.map(({ p }) => {
    const [lo, hi] = intervalFor(calResiduals, calScale, p, factor);
    return hi - lo;
  });
  return {
    nominal_pct: 80,
    calibration_peers: calibration.length,
    test_peers: test.length,
    coverage_before_pct: coverageAt(1),
    coverage_pct: coverageAt(factor),
    calibration_factor: factor,
    nested_coverage_pct: round(nestedCoverage, 1),
    median_abs_log_error: round(median(testData.map(({ residual }) => Math.abs(residual))), 3),
    median_log_width: round(median(widths), 3),
    split: 'earlier-listed half calibrates (rolling-origin factor, category-studentized), later-listed half is tested blind',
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
  // One-step expanding walk-forward: train on every earlier-listed dated
  // peer (from 32), price the next one, expand. Both definitions printed.
  const dated = sorted.filter((q) => q.listed_at !== null);
  const oneStep: number[] = [];
  const oneStepFlat: number[] = [];
  for (let i = 32; i < dated.length; i++) {
    oneStep.push(Math.abs(Math.log(dated[i]!.mcap_usd! / predictPeer(dated[i]!, dated.slice(0, i), asOf, FINAL_OPTS))));
    oneStepFlat.push(Math.abs(Math.log(dated[i]!.mcap_usd! / predictPeer(dated[i]!, dated.slice(0, i), asOf, { flat: true }))));
  }
  return {
    folds,
    median_abs_log_error: round(median(errors), 3),
    flat_median_abs_log_error: round(median(flatErrors), 3),
    note: 'block: train 48/72/96 earlier peers, price next 16 frozen; one-step: expanding, price next dated peer',
    one_step: {
      n: oneStep.length,
      median_abs_log_error: round(median(oneStep), 3),
      miss: round(Math.exp(median(oneStep)), 2),
      flat_miss: round(Math.exp(median(oneStepFlat)), 2),
    },
  };
}

/**
 * Fitted logistic peer-record odds: log TVL, age (+missing flag), 7d change,
 * chain count and category dummies, L2-shrunk, deterministic gradient fit.
 * It models the snapshot record (already records a token or not) — a
 * peer-record rate, never a launch probability or date.
 */
function logisticOdds(train: Protocol[], asOf: string): (p: Protocol) => number {
  // Category enters as one shrunk category token-rate (k=10 toward the
  // global rate) instead of ~40 sparse dummies: fewer parameters, better
  // held-out AUC/Brier and time split (see proof.odds).
  const globalRate = train.filter((p) => !recordsNoToken(p)).length / train.length;
  const catTotals = new Map<string, { n: number; token: number }>();
  for (const p of train) {
    const cat = p.category ?? 'Uncategorised';
    const ct = catTotals.get(cat) ?? { n: 0, token: 0 };
    ct.n++;
    ct.token += recordsNoToken(p) ? 0 : 1;
    catTotals.set(cat, ct);
  }
  const catRate = (p: Protocol): number => {
    const ct = catTotals.get(p.category ?? 'Uncategorised') ?? { n: 0, token: 0 };
    return (ct.token + 10 * globalRate) / (ct.n + 10);
  };
  // v11: category median log TVL, so size is also scored relative to peers
  // in the same category, not only absolutely.
  const catLogTvl = new Map<string, number[]>();
  for (const p of train) {
    const cat = p.category ?? 'Uncategorised';
    catLogTvl.set(cat, [...(catLogTvl.get(cat) ?? []), Math.log(Math.max(p.tvl_usd, 1))]);
  }
  const catMedianLogTvl = new Map<string, number>();
  for (const [cat, vs] of catLogTvl) catMedianLogTvl.set(cat, median(vs));
  // v13: dummies only for categories with enough train rows to estimate.
  const bigCats = [...catTotals.entries()].filter(([, ct]) => ct.n >= 15).map(([cat]) => cat).sort();
  // v13 name semantics: what a protocol calls itself carries real signal
  // (lend/swap/dex names record tokens far more often than capital/btc
  // names). Held-out gated: AUC 0.793 -> 0.805, Brier 0.185 -> 0.179, gains
  // hold on alternate folds and the time split, and shuffling names
  // destroys them (placebo AUC 0.770). No watchlist flag (label leak).
  const NAME_KEYWORDS = [
    'finance', 'protocol', 'swap', 'yield', 'vault', 'lend', 'borrow', 'stake', 'liquid',
    'bridge', 'chain', 'network', 'dao', 'labs', 'capital', 'markets', 'dex', 'perps',
    'options', 'insurance', 'gaming', 'nft', 'btc', 'eth', 'stable', 'credit', 'pay', 'rwa', 'ai',
  ];
  // v14: two more held-out gated stacks, vocabularies chosen by train
  // frequency only (never by label), so cross-validation stays honest.
  // (1) Chain-presence dummies for chains on at least 40 train rows —
  // where a protocol deploys carries signal beyond chain count and the
  // three majors. (2) Name character 4-grams with train document
  // frequency at least 12 — subword semantics past the keyword list
  // (brid/idge, stak/akin, fina, lend...). Together: AUC 0.805 -> 0.814,
  // Brier 0.179 -> 0.174, time split improves too, gains hold on alternate
  // folds, and shuffling names or chain lists destroys them (placebo
  // AUC 0.78-0.80). Name-shape flags were tested and dropped: they help
  // on the headline folds and hurt on alternate folds.
  const chainDf = new Map<string, number>();
  for (const p of train) for (const c of new Set(p.chains)) chainDf.set(c, (chainDf.get(c) ?? 0) + 1);
  const bigChains = [...chainDf.entries()].filter(([, n]) => n >= 40).map(([c]) => c).sort();
  const nameGrams = (name: string): Set<string> => {
    const s = name.toLowerCase().replace(/[^a-z]/g, '');
    const out = new Set<string>();
    for (let i = 0; i + 4 <= s.length; i++) out.add(s.slice(i, i + 4));
    return out;
  };
  const gramDf = new Map<string, number>();
  for (const p of train) for (const g of nameGrams(p.name)) gramDf.set(g, (gramDf.get(g) ?? 0) + 1);
  const bigGrams = [...gramDf.entries()].filter(([, n]) => n >= 12).map(([g]) => g).sort();
  const feats = (p: Protocol): number[] => {
    const age = ageDays(p, asOf);
    const lt = Math.log(Math.max(p.tvl_usd, 1));
    const cr = catRate(p);
    const chg = clamp(p.change_7d ?? 0, -50, 100) / 100;
    // v11 expanded stack (held-out gated in proof.odds): size splines and
    // curvature, age hinges, size x category-rate interaction, size
    // relative to category median, chain breadth, |change|, and
    // versioned/wrapped name flags. Watchlist membership is deliberately
    // NOT a feature: every watchlist protocol records no token by
    // construction, so it would leak the label.
    return [
      1,
      lt - 16,
      Math.log1p(age ?? 365) / 7,
      age === null ? 1 : 0,
      chg,
      Math.log(p.chains.length),
      age !== null && age < 180 ? 1 : 0,
      age !== null && age >= 730 ? 1 : 0,
      p.change_7d === null ? 1 : 0,
      p.chains.includes('Ethereum') ? 1 : 0,
      p.chains.includes('Bitcoin') ? 1 : 0,
      p.chains.includes('Solana') ? 1 : 0,
      cr,
      Math.max(0, lt - 18),
      Math.max(0, 15 - lt),
      ((lt - 16) ** 2) / 4,
      age !== null ? Math.log1p(age) / 7 : 0,
      Math.max(0, (age ?? 365) - 365) / 365,
      Math.max(0, 365 - (age ?? 365)) / 365,
      lt * cr,
      cr * cr,
      lt - (catMedianLogTvl.get(p.category ?? 'Uncategorised') ?? 16),
      p.chains.length,
      p.chains.length === 1 ? 1 : 0,
      Math.abs(chg),
      VERSION_SUFFIX.test(p.name.trim()) ? 1 : 0,
      /\b(wrapped|staked|staking)\b/i.test(p.name) ? 1 : 0,
      // v13: name-keyword semantics + big-category dummies (see above;
      // keyword flags alone carry the gain, length/shape flags add nothing).
      ...NAME_KEYWORDS.map((k) => (p.name.toLowerCase().includes(k) ? 1 : 0)),
      ...bigCats.map((cat) => (p.category === cat ? 1 : 0)),
      // v14: chain-presence dummies + name character 4-grams (see above).
      ...bigChains.map((c) => (p.chains.includes(c) ? 1 : 0)),
      ...bigGrams.map((g) => (nameGrams(p.name).has(g) ? 1 : 0)),
    ];
  };
  const X = train.map(feats);
  const y = train.map((p) => (recordsNoToken(p) ? 0 : 1));
  const d = X[0]!.length;
  const mu = [0];
  const sd = [1];
  for (let j = 1; j < d; j++) {
    const m = X.reduce((a, r) => a + r[j]!, 0) / X.length;
    mu.push(m);
    sd.push(Math.sqrt(X.reduce((a, r) => a + (r[j]! - m) ** 2, 0) / X.length) || 1);
  }
  const Xs = X.map((r) => r.map((v, j) => (j ? (v - mu[j]!) / sd[j]! : 1)));
  const w = new Array<number>(d).fill(0);
  w[0] = 0.2;
  for (let iter = 0; iter < 400; iter++) {
    const g = new Array<number>(d).fill(0);
    for (let i = 0; i < Xs.length; i++) {
      let z = 0;
      for (let j = 0; j < d; j++) z += w[j]! * Xs[i]![j]!;
      const e = 1 / (1 + Math.exp(-clamp(z, -30, 30))) - y[i]!;
      for (let j = 0; j < d; j++) g[j]! += e * Xs[i]![j]!;
    }
    const lr = 0.5 / (1 + iter * 0.01);
    // L2 10 (was 3): the wider v13 stack needs stronger shrinkage held-out.
    for (let j = 0; j < d; j++) w[j]! -= lr * (g[j]! / Xs.length + (j ? (10 / Xs.length) * w[j]! : 0));
  }
  return (p: Protocol): number => {
    const fp = feats(p).map((v, j) => (j ? (v - mu[j]!) / sd[j]! : 1));
    let z = 0;
    for (let j = 0; j < d; j++) z += w[j]! * fp[j]!;
    return 1 / (1 + Math.exp(-clamp(z, -30, 30)));
  };
}

/** Board odds: fixed 20/80 blend of cohort rate and fitted logistic odds (v11: expanded logistic stack carries more weight; 40/60 tested worse held-out). */
function oddsRates(snapshot: Snapshot): (p: Protocol) => number {
  const cohort = cohortRates(snapshot);
  const logistic = logisticOdds(snapshot.protocols, snapshot.as_of);
  return (p) => 0.2 * cohort(p) + 0.8 * logistic(p);
}

function aucBrier(scored: { rate: number; y: number }[]): { auc: number; brier: number } {
  const pos = scored.filter((x) => x.y === 1);
  const neg = scored.filter((x) => x.y === 0).map((x) => x.rate).sort((a, b) => a - b);
  let wins = 0;
  for (const a of pos) {
    let lo = 0;
    let hi = neg.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (neg[m]! < a.rate) lo = m + 1;
      else hi = m;
    }
    let eq = 0;
    while (lo + eq < neg.length && neg[lo + eq] === a.rate) eq++;
    wins += lo + eq / 2;
  }
  return {
    auc: round(wins / Math.max(pos.length * neg.length, 1), 3),
    brier: round(scored.reduce((a, x) => a + (x.rate - x.y) ** 2, 0) / scored.length, 4),
  };
}

/**
 * Odds quality: cohort, logistic and their 20/80 blend scored 5-fold
 * cross-validated (slug-hash folds) plus a listing-order time split for the
 * blend — AUC and Brier against the base rate. Lower Brier, higher AUC win.
 */
function oddsProof(snapshot: Snapshot): ProofData['odds'] {
  const foldOf = (p: Protocol): number => {
    let h = 0;
    for (const ch of p.slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h % 5;
  };
  const cohortScored: { rate: number; y: number }[] = [];
  const logisticScored: { rate: number; y: number }[] = [];
  const blendScored: { rate: number; y: number }[] = [];
  let baseBrierSum = 0;
  for (let f = 0; f < 5; f++) {
    const train = snapshot.protocols.filter((p) => foldOf(p) !== f);
    const cohort = cohortRates({ ...snapshot, protocols: train });
    const logistic = logisticOdds(train, snapshot.as_of);
    const base = train.filter((p) => !recordsNoToken(p)).length / train.length;
    for (const p of snapshot.protocols.filter((q) => foldOf(q) === f)) {
      const y = recordsNoToken(p) ? 0 : 1;
      cohortScored.push({ rate: cohort(p), y });
      logisticScored.push({ rate: logistic(p), y });
      blendScored.push({ rate: 0.2 * cohort(p) + 0.8 * logistic(p), y });
      baseBrierSum += (base - y) ** 2;
    }
  }
  const dated = snapshot.protocols
    .filter((p) => p.listed_at !== null)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : a.listed_at! > b.listed_at! ? 1 : a.slug < b.slug ? -1 : 1));
  const half = Math.floor(dated.length / 2);
  const timeTrain = dated.slice(0, half);
  const timeCohort = cohortRates({ ...snapshot, protocols: timeTrain });
  const timeLogistic = logisticOdds(timeTrain, snapshot.as_of);
  const timeScored = dated.slice(half).map((p) => ({
    rate: 0.2 * timeCohort(p) + 0.8 * timeLogistic(p),
    y: recordsNoToken(p) ? 0 : 1,
  }));
  const blend = aucBrier(blendScored);
  const cohort = aucBrier(cohortScored);
  const logistic = aucBrier(logisticScored);
  const time = aucBrier(timeScored);
  return {
    auc: blend.auc,
    brier: blend.brier,
    base_brier: round(baseBrierSum / blendScored.length, 4),
    n: blendScored.length,
    cohort_auc: cohort.auc,
    cohort_brier: cohort.brier,
    logistic_auc: logistic.auc,
    logistic_brier: logistic.brier,
    time_auc: time.auc,
    time_brier: time.brier,
    note: '20/80 cohort (shrink k=24) + expanded logistic (size splines, age hinges, size x category-rate, category-relative size, chain breadth, name semantics + big-category dummies, chain-presence dummies + name 4-grams chosen by train frequency only, L2 10; watchlist excluded as label leak; shuffled-name and shuffled-chain placebos destroy the gain) peer-record odds, 5-fold CV (slug-hash) + listing-order time split; not a launch probability',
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
    const quad = fitQuad(sample);
    const offsets = categoryOffsets(sample, curve);
    const priced = ranked.map((p, i) => {
      const off = offsets.get(p.category ?? 'Uncategorised') ?? { offset: 0, peers: 0 };
      // Board value is odds-weighted ensemble, so bootstrap ranks expected value.
      const linGross =
        curveBase(curve, p.tvl_usd) *
        Math.exp(off.offset) *
        growthFactor(p) *
        maturityFactor(ageDays(p, asOf));
      const value = Math.exp(0.75 * Math.log(linGross) + 0.25 * Math.log(quadBase(quad, p.tvl_usd) * Math.exp(1.25 * off.offset))) * cohortRate(p);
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
const COHORT_SHRINK_K = 24; // tournament: stronger shrink improves AUC/Brier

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
// farmer pool, measured against expected (board) value and against the
// inner-band downside (p35, category-studentized) as a guardrail. Farm only
// if break-even needs at most 1.5% of expected value AND at most 3% of the
// inner-band downside; thin if it needs at most 4% of expected value but
// fails a farm gate; skip beyond. The guardrail moved in v9 from the
// calibrated extreme low end (median x0.072 of EV, gate 15% = 1.08% of EV at
// the median) to the inner band (median x0.366, gate 3% = 1.10% of EV): the
// same median strictness, but the extreme tail's category studentization no
// longer swings the effective EV threshold from 0.55% (noisy categories) to
// the 1.5% cap (quiet ones) — interval noise was double-counted as farm
// economics. In reward terms farm means a 5% pool pays at least 3.3x sunk
// cost at expected value and at least 1.7x at the inner-band downside. The
// extreme-low share is still printed per row. Gas is costed on the cheapest
// chain the plan actually farms (v9 fix: the plan always said cheapest, the
// verdict charged chains[0], often Ethereum at $16/tx). Pool and wallet
// figures are stated assumptions, not protocol facts; no airdrop yield is
// invented.
//
// v14 economics audit, gates unchanged: (1) carry is charged once — sunk
// previously carried a 5% lock-up charge and the detail waterfall then
// subtracted a second 4% T-bill carry; now sunk = gas + fees + carry at
// 4% T-bill, halved when the deposit itself earns (yield/lending/DEX LP/
// vault/curator categories), and the waterfall subtracts sunk only.
// (2) Qualifying wallets use a category-aware average deposit: curator,
// allocator, RWA and asset-management TVL is allocator money in fewer,
// larger deposits ($50k average) than retail categories ($25k). Both are
// stated assumptions with the flat-$25k sensitivity printed in the README;
// fee scaling by capital was tested and rejected — it tripled farm
// verdicts on assumption alone.

const capitalTier = (tvl: number): number =>
  tvl >= 500_000_000 ? 2_500 : tvl >= 100_000_000 ? 1_000 : tvl >= 25_000_000 ? 500 : 250;

const gasPerTx = (chain: string): number =>
  chain === 'Ethereum' ? 16 : chain === 'Bitcoin' ? 8 : 1;

/** Cheapest chain to farm on (ties keep snapshot order); plan and verdict agree. */
const cheapestChain = (p: Protocol): string =>
  p.chains.reduce((best, c) => (gasPerTx(c) < gasPerTx(best) ? c : best), p.chains[0] ?? '');

function farmVerdict(
  p: Protocol,
  expectedValue: number,
  lowExpectedValue: number,
  innerLowValue: number,
  age: number | null,
): Verdict {
  const capital = capitalTier(p.tvl_usd);
  const holdWeeks = age !== null && age > 730 ? 12 : age !== null && age < 365 ? 8 : 10;
  const transactions = holdWeeks + 6; // entry, weekly activity, top-ups, exit, claim
  const gasChain = cheapestChain(p);
  const gasTotal = gasPerTx(gasChain) * transactions;
  const cat = p.category ?? '';
  const fees = /dex|derivatives|options|synthetics|basis/i.test(cat)
    ? 60
    : /lending|cdp|collateral/i.test(cat)
      ? 30
      : 15;
  const depositEarns = /rwa|yield|allocator|curator|vault|lending|cdp|dex|liquidity|basis|derivatives|options|synthetics|collateral|farm/i.test(cat);
  const carry = capital * 0.04 * (holdWeeks / 52) * (depositEarns ? 0.5 : 1);
  const sunk = gasTotal + fees + carry;
  const avgDeposit = /curator|allocator|rwa|asset management/i.test(cat) ? 50_000 : 25_000;
  const wallets = Math.round(clamp(p.tvl_usd / avgDeposit, 400, 40_000));
  const breakevenPoolShare = (sunk * wallets) / Math.max(lowExpectedValue, 1);
  const breakevenPoolShareEv = (sunk * wallets) / Math.max(expectedValue, 1);
  const breakevenPoolShareInner = (sunk * wallets) / Math.max(innerLowValue, 1);
  const weeklyHours = /dex|derivatives|options|synthetics|basis|chain|payments/i.test(cat)
    ? 0.5
    : /lending|cdp|collateral/i.test(cat)
      ? 0.35
      : /rwa|yield|allocator|curator|vault|farm/i.test(cat)
        ? 0.2
        : 0.35;
  return {
    label:
      breakevenPoolShareEv <= 0.015 && breakevenPoolShareInner <= 0.03
        ? 'farm'
        : breakevenPoolShareEv <= 0.04
          ? 'thin'
          : 'skip',
    capital_usd: capital,
    gas_total_usd: Math.round(gasTotal),
    fees_usd: fees,
    net_cost_usd: Math.round(capital + gasTotal + fees),
    sunk_cost_usd: Math.round(sunk),
    carry_usd: Math.round(carry),
    hold_weeks: holdWeeks,
    wallets_est: wallets,
    breakeven_pool_share: round(breakevenPoolShare, 4),
    breakeven_pool_share_ev: round(breakevenPoolShareEv, 4),
    breakeven_pool_share_inner: round(breakevenPoolShareInner, 4),
    gas_chain: gasChain,
    reward_at_5pct_pool_usd: Math.round((0.05 * lowExpectedValue) / wallets),
    reward_at_5pct_pool_ev_usd: Math.round((0.05 * expectedValue) / wallets),
    reward_at_5pct_pool_inner_usd: Math.round((0.05 * innerLowValue) / wallets),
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
  const chain = cheapestChain(p) || 'its home chain';
  const chainNote = p.chains.length > 1 ? `${chain} (cheapest of its ${p.chains.length} chains; confirm eligibility counts there)` : chain;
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
    { variant: '+ category offset (shrunk k=36)', opts: { categoryOffset: true }, decision: 'kept, shrunk' },
    {
      variant: '+ growth tilt ×0.20',
      opts: { categoryOffset: true, growth: true },
      decision: 'kept — passes LOO + both WF',
    },
    {
      variant: '+ maturity tilt 0.83–1.00 (linear final)',
      opts: { categoryOffset: true, growth: true, maturity: true },
      decision: 'kept — passes LOO + both WF',
    },
    { variant: 'Quadratic curve alone', opts: { kind: 'quad' }, decision: 'ensemble half' },
    {
      variant: 'Ensemble 50/50 linear + quadratic (v6)',
      opts: { kind: 'ensemble50' },
      decision: 'tested — superseded by 75/25',
    },
    {
      variant: 'Ensemble 70/30 + offset^1.5 on quad',
      opts: { kind: 'ensemble70' },
      decision: 'tested — worse balanced score',
    },
    {
      variant: 'Ensemble 75/25 + offset on quad, slope ridge (final)',
      opts: { kind: 'ensemble' },
      decision: 'final — best balanced tournament row',
    },
    {
      variant: 'Huber curve + final terms',
      opts: { categoryOffset: true, growth: true, maturity: true, huber: true },
      decision: 'tested — ensemble kept',
    },
    {
      variant: 'Huber linear inside 75/25 ensemble (v11)',
      opts: { kind: 'huberEnsemble' },
      decision: 'rejected v11 — WF worse',
    },
    {
      variant: 'Ensemble 65/35 (v11 test)',
      opts: { kind: 'ensemble65' },
      decision: 'tested v11 — balanced tie, final kept',
    },
    { variant: 'Theil-Sen curve', opts: { kind: 'theilsen' }, decision: 'tested — dropped' },
    { variant: 'Quantile (median) curve', opts: { kind: 'quantile' }, decision: 'tested — dropped' },
    { variant: 'WLS sqrt-TVL + final terms', opts: { kind: 'wls', categoryOffset: true, growth: true, maturity: true }, decision: 'tested — dropped' },
    { variant: 'Local-linear peer-similarity', opts: { kind: 'local' }, decision: 'tested — dropped' },
    { variant: '+ chain breadth (dropped)', opts: { categoryOffset: true, growth: true, maturity: true, breadth: true }, decision: 'dropped — worse' },
    {
      variant: 'Ensemble + placebo noise (control)',
      opts: { kind: 'ensemble', placebo: true },
      decision: 'rejected — noise control',
    },
  ];
  const validation: ValidationRow[] = [];
  let finalResiduals: number[] = [];
  const sortedPeers = [...peers].sort((a, b) => {
    const la = a.listed_at ?? '9999-99-99';
    const lb = b.listed_at ?? '9999-99-99';
    return la < lb ? -1 : la > lb ? 1 : a.slug < b.slug ? -1 : 1;
  });
  const datedPeers = sortedPeers.filter((q) => q.listed_at !== null);
  for (const spec of variantSpecs) {
    const result = leaveOneOut(peers, snapshot.as_of, spec.opts);
    const blockErrors: number[] = [];
    for (const k of [48, 72, 96]) {
      for (const q of sortedPeers.slice(k, k + 16)) {
        blockErrors.push(Math.abs(Math.log(q.mcap_usd! / predictPeer(q, sortedPeers.slice(0, k), snapshot.as_of, spec.opts))));
      }
    }
    const oneStepErrors: number[] = [];
    for (let i = 32; i < datedPeers.length; i++) {
      oneStepErrors.push(Math.abs(Math.log(datedPeers[i]!.mcap_usd! / predictPeer(datedPeers[i]!, datedPeers.slice(0, i), snapshot.as_of, spec.opts))));
    }
    validation.push({
      variant: spec.variant,
      median_abs_log_error: round(result.medianAbsLog, 3),
      mean_abs_log_error: round(result.meanAbsLog, 3),
      within_2x_pct: round(result.within2xPct, 1),
      loo_miss: round(Math.exp(result.medianAbsLog), 2),
      wf_block_miss: round(Math.exp(median(blockErrors)), 2),
      wf_1step_miss: round(Math.exp(median(oneStepErrors)), 2),
      decision: spec.decision,
    });
    if (spec.variant.includes('(final)')) finalResiduals = result.residuals;
  }
  // Shift calibration, category-studentized: the same widening factor the
  // blind test chooses inside the earlier-listed half is applied to each
  // row's p20-p80 band, scaled by its category's held-out residual scale,
  // so noisy categories carry wider ranges and quiet ones narrower. The
  // range summary reports the median multipliers across ranked rows.
  const blind = blindInterval(peers, snapshot.as_of);
  const sortedResiduals = [...finalResiduals].sort((a, b) => a - b);
  const residualMedian = median(sortedResiduals);
  const rowScale = categoryScales(peers, finalResiduals);
  const widenLog = (logValue: number, scale: number): number =>
    residualMedian + blind.calibration_factor * scale * (logValue - residualMedian);
  const multipliersFor = (p: Protocol): {
    low: number; high: number; innerLow: number; innerHigh: number;
  } => {
    const s = rowScale(p);
    return {
      low: Math.exp(widenLog(quantile(sortedResiduals, RANGE_LOW_PCT), s)),
      high: Math.exp(widenLog(quantile(sortedResiduals, RANGE_HIGH_PCT), s)),
      innerLow: Math.exp(widenLog(quantile(sortedResiduals, 0.35), s)),
      innerHigh: Math.exp(widenLog(quantile(sortedResiduals, 0.65), s)),
    };
  };
  // Measured held-out coverage of the per-row bands on the peers themselves
  // (leave-one-out residuals against each peer's own category band).
  const peerCoverage = (pick: (m: ReturnType<typeof multipliersFor>) => [number, number]): number =>
    (peers.filter((peer, i) => {
      const [lo, hi] = pick(multipliersFor(peer));
      return finalResiduals[i]! >= Math.log(lo) && finalResiduals[i]! <= Math.log(hi);
    }).length /
      peers.length) *
    100;
  const coveragePct = peerCoverage((m) => [m.low, m.high]);
  const innerCoveragePct = peerCoverage((m) => [m.innerLow, m.innerHigh]);

  const cohortRate = cohortRates(snapshot);
  const oddsRate = oddsRates(snapshot);
  const quad = fitQuad(peers);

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
    const linGross = base * Math.exp(off.offset) * growth * maturity;
    // Ensemble gross: 75/25 log-average; category offset also on quad half.
    const gross = Math.max(
      1,
      Math.round(Math.exp(0.75 * Math.log(linGross) + 0.25 * Math.log(quadBase(quad, p.tvl_usd) * Math.exp(1.25 * off.offset)))),
    );
    const cohort = cohortRate(p);
    const odds = oddsRate(p);
    // Board value is expected value: gross peer-priced value weighted by the
    // blended peer-record odds. Gross stays on the row so weighting is visible.
    const implied = Math.max(1, Math.round(gross * odds));
    const mult = multipliersFor(p);
    const low = Math.max(1, Math.round(gross * odds * mult.low));
    const verdict = farmVerdict(p, implied, low, Math.max(1, Math.round(gross * odds * mult.innerLow)), age);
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
      implied_high_usd: Math.max(implied + 1, Math.round(gross * odds * mult.high)),
      band_low_usd: Math.max(1, Math.round(gross * odds * mult.innerLow)),
      band_high_usd: Math.max(implied + 1, Math.round(gross * odds * mult.innerHigh)),
      cohort_rate: round(cohort, 4),
      odds_rate: round(odds, 4),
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
        // Ensemble weights: factors stored at their ensemble exponents so
        // the detail breakdown recomputes gross exactly from printed factors.
        curve_base_usd: Math.round(Math.exp(0.75 * Math.log(base) + 0.25 * Math.log(quadBase(quad, p.tvl_usd)))),
        category_offset: round(Math.exp(1.0625 * off.offset), 4),
        peer_count: off.peers,
        growth_factor: round(growth ** 0.75, 4),
        maturity_factor: round(maturity ** 0.75, 4),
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
    bootstrap: bootstrapBoard(peers, rankedProtocols, rows, snapshot.as_of, oddsRate),
    walk_forward: walkForward(peers, snapshot.as_of),
    odds: oddsProof(snapshot),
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

  const rankedMult = rankedProtocols.map(multipliersFor);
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
    curve_quad: { a: round(quad[0], 6), b: round(quad[1], 6), c: round(quad[2], 6) },
    range: {
      // Median per-row multipliers across the ranked board (bands are
      // category-studentized, so each row carries its own).
      low_multiplier: round(median(rankedMult.map((m) => m.low)), 4),
      high_multiplier: round(median(rankedMult.map((m) => m.high)), 4),
      coverage_pct: round(coveragePct, 1),
      nominal_pct: 60,
      calibration_factor: blind.calibration_factor,
      inner_low_multiplier: round(median(rankedMult.map((m) => m.innerLow)), 4),
      inner_high_multiplier: round(median(rankedMult.map((m) => m.innerHigh)), 4),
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
