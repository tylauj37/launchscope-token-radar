// PreToken Ledger — token launch radar entry (Node 22, standard library only).
//
// Reads the sealed snapshot (--input <file|dir>, default /input/snapshot.json),
// ranks the protocols that record no token with the peer-priced model in
// lib/model.ts, and writes into MAKEFUN_OUTPUT_DIR (default /output):
// board.json, data.js for the dashboard, copies of dashboard/ and
// screenshots/, and dossier.json via the vendored make.fun library, last.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`pretoken-ledger: no snapshot at ${inputFile}; pass --input <snapshot.json|directory>\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);

const covered = new Set(board.map((r) => r.slug));
const missing = snapshot.watchlist.filter((slug) => !covered.has(slug));
const funnelSum = radar.funnel.ranked + radar.funnel.already_trading + radar.funnel.excluded;
if (missing.length > 0 || board.length < 100 || funnelSum !== radar.funnel.total) {
  process.stderr.write(
    `pretoken-ledger: board of ${board.length} rows misses watchlist ${missing.join(', ')}; funnel sums to ${funnelSum} of ${radar.funnel.total}\n`,
  );
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(
  join(out, 'board.json'),
  `${JSON.stringify({
    rows: board,
    funnel: radar.funnel,
    model: {
      formula:
        'gross implied = exp(0.75*ln(linear curve (slope ridge +3) x category offset x growth tilt x maturity tilt) + 0.25*ln(quadratic curve x category offset^1.25)); board implied_value_usd = gross implied x peer-record odds (20/80 cohort k=24 + expanded logistic blend, expected value), ranked by it; ranges category-studentized',
      curve: radar.curve,
      curve_quad: radar.curve_quad,
      peer_count: radar.peer_count,
      range: radar.range,
      validation_leave_one_out: radar.validation,
      proof: radar.proof,
      planner:
        'dashboard planner selects farm/thin rows greedily by board implied (expected) value per dollar-hour under a capital budget and weekly-hours cap; what-if calculator uses explicit user assumptions only',
      odds_rate:
        'fixed 20/80 blend of cohort rate (same age-band/category share already recording a token) and expanded fitted logistic peer-record odds (size splines, age hinges, size x category-rate, category-relative size, chain breadth, name-keyword semantics + big-category dummies, chain-presence dummies + name character 4-grams chosen by train frequency only, L2 10; watchlist excluded as label leak; shuffled-name/chain placebos destroy the gain); scored 5-fold CV in proof.odds; not a launch probability',
      verdict_counts: radar.verdict_counts,
      verdict_rule:
        'farm if break-even pool share <=1.5% of expected value and <=3% of inner-band (p35) downside (median inner multiplier x0.366, so guardrail ~=1.1% of EV, same median strictness as the former 15% of extreme low end x0.073 without category-noise swing); thin if <=4% of expected value; skip beyond; EV/inner/extreme-low shares printed per row; gas costed on cheapest chain (verdict.gas_chain); sunk = gas + fees + carry (4% T-bill, halved when deposit earns, charged once); qualifying wallets at $25k average deposit, $50k for curator/allocator/RWA/asset-management categories',
      near_misses: radar.near_misses,
      coverage_audit:
        'version-suffix families checked against the whole snapshot: ranked if the family records no token (largest version only), excluded if a same-family protocol records a token or the version is a superseded duplicate',
    },
    snapshot_as_of: radar.as_of,
    watchlist_covered: `${snapshot.watchlist.length}/${snapshot.watchlist.length}`,
  })}\n`,
);
writeFileSync(join(out, 'data.js'), dataScript(radar));

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dash = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`pretoken-ledger: screenshots/ holds ${shots.length}; hand in 3 (board, detail, filtered)\n`);
  process.exit(1);
}

// Dossier last: the scorer rebuilds it from /output and compares bytes.
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 65_536,
    screenshots: { max: 4, max_bytes: 524_288 },
    dashboard: { max_files: 400, max_bytes: 4_194_304 },
  }),
);

process.stdout.write(
  `pretoken-ledger: ${snapshot.protocols.length} protocols, ${radar.no_token_count} record no token, ` +
    `${board.length} ranked, watchlist ${snapshot.watchlist.length}/${snapshot.watchlist.length} covered\n` +
    `pretoken-ledger: wrote board.json, data.js, dashboard/ (${dash.length} files), screenshots/ (${shots.length}) and dossier.json to ${out}\n`,
);
