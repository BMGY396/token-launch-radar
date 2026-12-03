// Local gate checks for the token radar entry. Run from entry/:
//   node tests/check.mjs [out-dir]
// Exits non-zero on any failure and prints the numbers the README quotes.
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const out = process.argv[2] ?? 'out';
const snap = JSON.parse(readFileSync('../kit/token-radar-01-kit/input/snapshot.json', 'utf8'));
const board = JSON.parse(readFileSync(join(out, 'board.json'), 'utf8'));
const dataJs = readFileSync(join(out, 'data.js'), 'utf8');
const radar = JSON.parse(dataJs.replace(/^window\.RADAR=/, '').replace(/;\s*$/, ''));
const rows = board.rows;

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

check('board has 198 rows', rows.length === 198, `${rows.length} rows`);
check('ranks are 1..N', rows.every((r, i) => r.rank === i + 1));
check('sorted non-increasing by implied value', rows.every((r, i) => i === 0 || r.implied_value_usd <= rows[i - 1].implied_value_usd));
const distinct = new Set(rows.map((r) => r.implied_value_usd)).size;
check('implied values are not all equal', distinct > 1, `${distinct} distinct values`);
const watch = new Set(snap.watchlist);
check('watchlist fully covered', snap.watchlist.every((s) => rows.some((r) => r.slug === s)), `${rows.filter((r) => watch.has(r.slug)).length}/40`);
check('every row is pre-token', rows.every((r) => r.token_status === 'pre-token'));
check('every row has 6 farm steps', rows.every((r) => r.farm_steps.length === 6));
check('farm steps are 20-600 chars', rows.every((r) => r.farm_steps.every((s) => s.length >= 20 && s.length <= 600)));
check('implied values are positive safe integers', rows.every((r) => Number.isSafeInteger(r.implied_value_usd) && r.implied_value_usd > 0));
check('every row carries launch value, odds, verdict, cost, hours',
  rows.every((r) => r.launch_value_usd > 0 && r.token_odds >= 0.25 && r.token_odds <= 0.75 && ['FARM', 'THIN', 'SKIP'].includes(r.farm_verdict) && r.farm_cost_usd > 0 && r.farm_hours > 0));
check('verdicts are not all the same', new Set(rows.map((r) => r.farm_verdict)).size >= 2, ['FARM', 'THIN', 'SKIP'].map((v) => `${v} ${rows.filter((r) => r.farm_verdict === v).length}`).join(', '));

// No wrapped / staked / bridged / CEX product on the board.
const badCat = rows.filter((r) => ['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX'].includes(r.category));
check('no bridge / liquid-staking / restaking / CEX category on the board', badCat.length === 0, badCat.map((r) => r.slug).join(', '));
const badName = rows.filter((r) => /\bwrapped\b|\bstaked\b|\bstaking\b/i.test(r.name));
check('no wrapped / staked / staking name on the board', badName.length === 0, badName.map((r) => r.slug).join(', '));

// The audit adds up.
const a = radar.audit;
check('audit adds up to 758', a.board + a.live_total + a.excluded_total === 758, `${a.board} + ${a.live_total} + ${a.excluded_total} = ${a.board + a.live_total + a.excluded_total}`);
check('audit total is 758', a.total === 758);
check('live set aside is 416', a.live_total === 416);
check('excluded pre-token is 144', a.excluded_total === 144);

// The dashboard's data agrees with the board.
check('data.js rows match board.json', radar.rows.length === rows.length && radar.rows.every((r, i) => r.slug === rows[i].slug && r.implied_value_usd === rows[i].implied_value_usd));
check('data.js model version is radar-2', radar.model_version === 'radar-2');

// The page's recompute matches the board (same arithmetic as dashboard/app.js impliedOf).
const m = radar.model;
const c = radar.size_curve;
const recompute = (r) => {
  const growth = Math.min(m.growth_cap, Math.max(m.growth_floor, r.change_7d ?? 0));
  const growthMult = 1 + (growth / 100) * m.growth_weight;
  const age = r.age_days ?? m.unknown_age_days;
  const maturity = m.maturity_floor + (Math.min(Math.max(age, 0), m.maturity_days) / m.maturity_days) * m.maturity_range;
  const launch = Math.pow(10, c.intercept + c.slope * Math.log10(r.tvl_usd)) * growthMult * maturity;
  return Math.max(1, Math.round(launch * r.token_odds));
};
const mismatch = rows.filter((r) => recompute(r) !== r.implied_value_usd);
check('page recompute matches every board value', mismatch.length === 0, mismatch.slice(0, 5).map((r) => r.slug).join(', '));

// Size caps.
check('board.json under 8 MiB', statSync(join(out, 'board.json')).size <= 8 * 1024 * 1024, `${statSync(join(out, 'board.json')).size} bytes`);
const dashBytes = ['index.html', 'app.css', 'app.js'].reduce((n, f) => n + statSync(join('dashboard', f)).size, 0);
check('dashboard source under 64 KiB', dashBytes <= 65536, `${dashBytes} bytes`);

// The numbers the dashboard prints.
console.log('\n— model —');
console.log(`size curve: log10(mcap) = ${c.intercept} + ${c.slope} * log10(tvl), n=${c.n}, median |log error| ${c.median_abs_log_error}, within 2x ${(c.within_2x * 100).toFixed(1)}%, within 3x ${(c.within_3x * 100).toFixed(1)}%`);
console.log('odds table:', JSON.stringify(radar.odds_table));
console.log('held-out:', JSON.stringify(radar.tests.held_out, null, 1));
console.log(`placebo: growth median log error ${radar.tests.growth_median_abs_log_error}, shuffled ${radar.tests.placebo_growth_median_abs_log_error}`);
console.log(`odds max calibration gap: ${radar.tests.odds_max_calibration_gap}`);
console.log('verdicts:', ['FARM', 'THIN', 'SKIP'].map((v) => `${v} ${rows.filter((r) => r.farm_verdict === v).length}`).join(', '));
console.log('\n— top 10 —');
rows.slice(0, 10).forEach((r) => console.log(`#${r.rank} ${r.name} (${r.slug}) TVL $${Math.round(r.tvl_usd / 1e6)}M, launch $${Math.round(r.launch_value_usd / 1e6)}M, odds ${Math.round(r.token_odds * 100)}%, expected $${r.implied_value_usd.toLocaleString('en-US')}, ${r.farm_verdict}`));

if (failures > 0) {
  console.log(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nall checks passed');
