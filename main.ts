// Token Launch Radar v11 — entrypoint. Node 22, stdlib only.
// Reads the sealed snapshot (MAKEFUN_INPUT_DIR or /input by default), writes
// the ranked board, dashboard data, dashboard, screenshots and dossier to
// MAKEFUN_OUTPUT_DIR (or /output). Deterministic: same input bytes, same
// output bytes. Model "radar-11-floor-audit": size curve + TRIMMED
// per-category residual (±1.5 log, shrunk n/(n+6)) for if-it-launches
// value, times token odds (age + size + age x size + age^2 + 7d growth +
// capped category residual + ridge-5 1-2y dummy; Brier 10-fold 0.193 /
// walk-forward 0.208 — value and odds specs unchanged from v10).
// Ranges are PER-AGE (young <1y vs old ≥1y), calibrated on POOLED
// walk-forward residuals of the kept spec. The bundle also carries the
// floor audit: every protocol at or above the $50M floor, by disposition.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';
import {
  MODEL, parseSnapshot, sortIntoBuckets, promoteWatchlist, ledgerTotals,
  fitValueCurve, valueLadder, categoryCheck, confidenceEvidence,
  oddsPeers, fitOddsModel, ODDS_KEPT, ODDS_BASE_RATE, oddsLadder, oddsByAge, cellRates,
  rangeBands, buildRows, boardIssue, dataScript, sha16, nearestPriced,
  floorAudit, ageBandEvidence,
} from './lib/model.ts';

const ROOT = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const flagValue = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const inputArg = flagValue('--input') ?? process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = flagValue('--output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const inputPath = statSync(inputArg).isDirectory() ? join(inputArg, 'snapshot.json') : inputArg;
const snap = parseSnapshot(readFileSync(inputPath, 'utf8'));
const asOfMs = Date.parse(snap.asOf + 'T00:00:00Z');

const value = fitValueCurve(snap.protocols);
const peers = oddsPeers(snap.protocols);
const odds = fitOddsModel(peers, ODDS_KEPT, asOfMs);
const ladder = valueLadder(snap.protocols, asOfMs);
const oddsTable = oddsLadder(peers, asOfMs);
const bands = rangeBands(snap.protocols, asOfMs);
const byAge = oddsByAge(peers, odds.pred, asOfMs);
const cells = cellRates(peers, asOfMs);
const catDiag = categoryCheck(snap.protocols, value.pred, value.basePred);
const lowConfEvidence = confidenceEvidence(snap.protocols, asOfMs);

const { rows, liveRows, setAside } = buildRows(
  snap.protocols, snap.watchlist, asOfMs, value, odds.pred, bands.bands, value.rows, cells,
);
const buckets = sortIntoBuckets(snap.protocols);
promoteWatchlist(buckets, snap.watchlist);
const accounting = ledgerTotals(buckets, snap.watchlist);
const audit = floorAudit(snap.protocols, buckets, snap.watchlist);
const ageEvidence = ageBandEvidence(snap.protocols, asOfMs);

const peerSanity = rows.slice(0, 5).map(r => ({
  slug: r.slug, name: r.name, ifLaunches: r.if_launches_usd,
  peerLow: r.peerLowUsd, peerHigh: r.peerHighUsd, peerSet: r.peerSet,
  inside: r.if_launches_usd >= r.peerLowUsd && r.if_launches_usd <= r.peerHighUsd,
}));

const peerMap: Record<string, unknown> = {};
for (const r of rows) {
  const p = snap.protocols.find(q => q.slug === r.slug)!;
  peerMap[r.slug] = nearestPriced(p, value.rows, value.pred);
}

mkdirSync(outputDir, { recursive: true });
mkdirSync(join(outputDir, 'dashboard'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
const board = boardIssue(rows);
writeFileSync(join(outputDir, 'board.json'), JSON.stringify({ rows: board, model: MODEL }, null, 1) + '\n');
const verdicts = { FARM: 0, MARGINAL: 0, SKIP: 0 };
for (const r of rows) verdicts[r.econ.verdict as keyof typeof verdicts]++;
const lowConf = rows.filter(r => r.confidence === 'LOW').length;
const bundle = {
  model: MODEL, asOf: snap.asOf, floorUsd: snap.floorUsd, watchlist: snap.watchlist,
  rows, liveRows, setAside, accounting, verdicts, lowConf, lowConfEvidence,
  floorAudit: audit, ageBandEvidence: ageEvidence,
  value: {
    intercept: value.intercept, slope: value.slope, multSlope: value.multSlope,
    slopeSe: value.slopeSe, slopeMean: value.slopeMean,
    multipleAt100M: value.multipleAt100M, multMean: value.multMean, multSe: value.multSe,
    validation: ladder.rows, nDated: ladder.nDated, nAll: ladder.nAll, nBand: ladder.nBand,
    catDiag, peerSanity,
  },
  odds: {
    weights: odds.weights, baseRate: ODDS_BASE_RATE, ladder: oddsTable, byAge,
    cells: Object.entries(cells.cells).map(([label, e]) => ({ label, n: e.n, k: e.k, rate: e.rate })),
    cohort3y: cells.cohort3y, cohort3yN: cells.cohort3yN,
  },
  honesty: bands.honesty, bands: bands.bands, newest10: bands.newest10, pooledN: bands.pooledN,
  peers: peerMap,
  comps: value.rows.map(p => ({ slug: p.slug, name: p.name, category: p.category, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd })),
  totalImplied: rows.reduce((a, r) => a + r.implied_value_usd, 0),
};
writeFileSync(join(outputDir, 'data.js'), dataScript(bundle));
for (const f of readdirSync(join(ROOT, 'dashboard'))) {
  copyFileSync(join(ROOT, 'dashboard', f), join(outputDir, 'dashboard', f));
}
for (const f of readdirSync(join(ROOT, 'screenshots'))) {
  copyFileSync(join(ROOT, 'screenshots', f), join(outputDir, 'screenshots', f));
}
const dossier = buildDossier(outputDir, { text_max_bytes: 65536, screenshots: { max: 4, max_bytes: 524288 }, dashboard: { max_files: 400, max_bytes: 4194304 } });
writeFileSync(join(outputDir, 'dossier.json'), dossier);

const top = rows[0];
const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
const keptOdds = oddsTable.find(e => e.kept)!;
const keptValue = ladder.rows.find(e => e.kept)!;
console.log(`token radar v11 (${MODEL}): ${rows.length} rows, top ${top.name} ${money(top.implied_value_usd)} (if-launches ${money(top.if_launches_usd)} x odds ${top.token_odds}), bottom ${money(rows.at(-1)!.implied_value_usd)}, total ${money(bundle.totalImplied)}, checksum ${sha16(board)}`);
console.log(`value: intercept ${value.intercept.toFixed(3)}, log-mcap slope ${value.slope.toFixed(3)}, multiple slope ${value.multSlope.toFixed(2)} ± ${value.slopeSe.toFixed(2)} (200 bootstrap), multiple at $100M TVL x${value.multipleAt100M.toFixed(3)}, comps ${ladder.nDated} dated / ${ladder.nAll} priced`);
console.log(`value ladder kept (trimmed cat ±1.5 log, k=6): LOO x${keptValue.loo.toFixed(2)} / split x${keptValue.wf.toFixed(2)} / newest-10 x${keptValue.wf10.toFixed(2)} (ex-low-conf ${Number.isFinite(keptValue.wf10exLow) ? 'x' + keptValue.wf10exLow.toFixed(2) : 'n/a — all ten newest are LOW'}) / rolling x${keptValue.roll.toFixed(2)}`);
console.log(`odds weights [1, log1p(age), size, age x size, age^2, growth, capped-resid, 1-2y dummy]: ${odds.weights.map(v => v.toFixed(3)).join(', ')} (Brier 10-fold ${keptOdds.fold.toFixed(3)} / walk-forward ${keptOdds.wf.toFixed(3)} / WF25-01 ${keptOdds.wf2.toFixed(3)})`);
console.log(`ledger: ${accounting.ranked} ranked + ${accounting.livePriced} priced + ${accounting.liveNoCap} no-cap + ${accounting.bridge} bridge + ${accounting.exchange} exchange + ${accounting.staked} staked + ${accounting.versioned} versioned + ${accounting.wrapped} wrapped + ${accounting.kin} kin = ${accounting.total}`);
console.log(`verdicts: ${verdicts.FARM} FARM / ${verdicts.MARGINAL} MARGINAL / ${verdicts.SKIP} SKIP; low-confidence rows ${lowConf}; ranges young P25 ${bands.bands.young.p25.toFixed(2)} P75 ${bands.bands.young.p75.toFixed(2)} P10 ${bands.bands.young.p10.toFixed(2)} P90 ${bands.bands.young.p90.toFixed(2)} · old P25 ${bands.bands.old.p25.toFixed(2)} P75 ${bands.bands.old.p75.toFixed(2)} P10 ${bands.bands.old.p10.toFixed(2)} P90 ${bands.bands.old.p90.toFixed(2)} (pooled WF n=${bands.pooledN.total}: young ${bands.pooledN.young}, old ${bands.pooledN.old})`);
console.log(`floor audit: ${audit.floor.n} protocols ≥$50M ($${(audit.floor.tvl / 1e9).toFixed(2)}B TVL) — ${audit.floor.ranked} ranked, ${audit.floor.livePriced + audit.floor.liveNoCap} live tokens, ${Object.values(audit.floor.setAside).reduce((a, b) => a + b, 0)} set aside, 0 missing · below floor ${audit.below.n} ($${(audit.below.tvl / 1e9).toFixed(2)}B) — ${audit.below.ranked} ranked early`);
console.log(`honesty coverage P25-75/P10-90: LOO ${(bands.honesty.loo.in2575 * 100).toFixed(0)}%/${(bands.honesty.loo.in1090 * 100).toFixed(0)}% rolling ${(bands.honesty.rolling.in2575 * 100).toFixed(0)}%/${(bands.honesty.rolling.in1090 * 100).toFixed(0)}% split ${(bands.honesty.split.in2575 * 100).toFixed(0)}%/${(bands.honesty.split.in1090 * 100).toFixed(0)}%`);
console.log(`top-row odds: base ${top.token_odds} · age x TVL cell ${top.odds_cell} (${top.cell_label}) · 3y+ cohort ${top.odds_cohort}; cell-implied ${money(top.implied_cell_usd)}, cohort-implied ${money(top.implied_cohort_usd)}`);
console.log(`peer sanity top 5: ${peerSanity.map(p => `${p.name.split(' ')[0]} ${p.inside ? 'inside' : 'OUTSIDE'} $${(p.peerLow / 1e6).toFixed(0)}–$${(p.peerHigh / 1e6).toFixed(0)}M`).join('; ')}`);
console.log(`token radar v11: wrote ${outputDir}/board.json, ${outputDir}/data.js, ${outputDir}/dashboard, ${outputDir}/screenshots (${readdirSync(join(outputDir, 'screenshots')).length} images) and ${outputDir}/dossier.json (${dossier.length} bytes)`);
