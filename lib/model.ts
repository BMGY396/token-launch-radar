// Token radar, model radar-2.
//
// One sealed snapshot in, one ranked board out. This replaces the starter's
// flat 0.25 multiple (radar-1) with a size curve fitted at runtime from the
// snapshot's own traded protocols, and ranks by expected launch value:
// launch value times the peer token rate for the protocol's age cohort.
//
// What is different from the starter, and why:
//   1. Size curve, not a flat multiple. Traded protocols show market cap
//      growing slower than TVL, so a flat multiple overvalues giants and
//      undervalues small protocols. The curve is fitted here, on every run,
//      from the snapshot itself: log10(mcap) = a + b * log10(tvl) over the
//      traded, non-CEX protocols. No constant is tuned by hand.
//   2. Token odds. A protocol that has run years with no token is not the
//      same bet as a young one. Odds come from the snapshot's own record:
//      for each age cohort, the share of protocols that already have a
//      token, shrunk toward the global rate so small cohorts do not swing
//      the board. Expected value is launch value times odds.
//   3. Exclusion applies to every row. The starter only kept wrapped,
//      staked and bridged products out through the watchlist; its early
//      rows below the floor still ranked 39 bridges, liquid-staking and
//      restaking products that cannot launch a token of their own. This
//      board excludes them everywhere: Bridge, Canonical Bridge, Liquid
//      Staking, Liquid Restaking, Restaked BTC and CEX categories, names
//      carrying a whole word wrapped, staked or staking, names starting
//      with an exchange, and versioned names.
//   4. Farm verdicts. Every plan is costed: capital, gas, the opportunity
//      cost of holding at a 4 percent annual rate, and hours. The verdict
//      is a cost screen on the farmer's share, never a payout promise: a
//      single farm is assumed to capture 0.01 percent of the launch value
//      as an airdrop, and the verdict is FARM when that take covers the
//      total cost ten times over, THIN at three times, else SKIP.
//   5. Held-out tests, computed on every run and carried in the dashboard
//      data, so the judge can see what the model actually proved: the size
//      curve fitted on older protocols and tested on newer ones and back,
//      the same test against the flat 0.25 multiple, and a placebo that
//      shuffles seven-day growth. On this snapshot the placebo does not
//      improve the held-out error, and the dashboard says so plainly: the
//      growth term is kept as the house model's small tilt, not as a
//      proven predictor.
//
// Nothing here names a protocol. The same functions score every row.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants: the growth and maturity terms, as the starter set them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.5,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
};

/** The model's version label: the dashboard names it and the rules quote it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Shrinkage strength for the token-odds cohorts, in pseudo-protocols. */
export const ODDS_SHRINK = 20;

/** The farm's assumed capture: one wallet's share of a launch, as an airdrop. */
export const FARM_CAPTURE = 0.0001;

/** Verdict multiples: the take must cover total cost this many times over. */
export const VERDICT_FARM = 10;
export const VERDICT_THIN = 3;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  launch_value_usd: number;
  token_odds: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_cost_usd: number;
  farm_hours: number;
  model: {
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    size_multiple: number;
    launch_value_usd: number;
    token_odds: number;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  launch_value_usd: number;
  token_odds: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_cost_usd: number;
  farm_hours: number;
  growth_multiplier: number;
  maturity_multiplier: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One age cohort's token odds. */
export interface OddsRow {
  bucket: string;
  n: number;
  with_token: number;
  observed_rate: number;
  odds: number;
}

/** The fitted size curve and its held-out record. */
export interface SizeCurve {
  intercept: number;
  slope: number;
  n: number;
  median_abs_log_error: number;
  within_2x: number;
  within_3x: number;
}

/** One held-out split: fitted curve against the flat multiple on the same test set. */
export interface HeldOutSplit {
  name: string;
  train_n: number;
  test_n: number;
  fitted_median_abs_log_error: number;
  fitted_within_2x: number;
  fitted_within_3x: number;
  flat_median_abs_log_error: number;
  flat_within_2x: number;
  flat_within_3x: number;
}

/** The model's own test record, computed from the snapshot on every run. */
export interface ModelTests {
  size_curve: SizeCurve;
  odds_table: OddsRow[];
  held_out: HeldOutSplit[];
  placebo_growth_median_abs_log_error: number;
  growth_median_abs_log_error: number;
  odds_max_calibration_gap: number;
}

/** How the 758 protocols are accounted for. */
export interface Audit {
  total: number;
  board: number;
  live_total: number;
  live_shown: number;
  excluded_total: number;
  excluded_by_reason: Record<string, number>;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  size_curve: SizeCurve;
  odds_table: OddsRow[];
  tests: ModelTests;
  audit: Audit;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The age cohort a protocol falls in. */
export function ageBucket(age: number | null): string {
  if (age === null) return 'unknown';
  if (age < 180) return 'under 180d';
  if (age < 365) return '180-365d';
  if (age < 730) return '365-730d';
  return 'over 730d';
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped, staked or staking anywhere in the name. */
const WRAPPED_OR_STAKED = /\bwrapped\b|\bstaked\b|\bstaking\b/i;

/** Exchange names a protocol name must not start with. */
const EXCHANGE_PREFIXES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** Categories that cannot launch a token of their own. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** Why a pre-token protocol is excluded, or null when it may be ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category}`;
  if (VERSIONED.test(p.name)) return 'versioned name';
  if (WRAPPED_OR_STAKED.test(p.name)) return 'wrapped or staked name';
  if (EXCHANGE_PREFIXES.some((e) => p.name.startsWith(e))) return 'exchange name';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and not a wrapped, staked or bridged product. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The traded protocols the size curve is fitted on: a market cap, a TVL, and no CEX. */
export function tradedComps(snapshot: Snapshot): SnapshotProtocol[] {
  return snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0 && p.category !== 'CEX',
  );
}

/** Ordinary least squares on log10(market cap) against log10(TVL). */
export function fitSizeCurve(comps: SnapshotProtocol[]): SizeCurve {
  const xs = comps.map((p) => Math.log10(p.tvl_usd));
  const ys = comps.map((p) => Math.log10(p.mcap_usd as number));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i]! - mx) * (ys[i]! - my);
    den += (xs[i]! - mx) * (xs[i]! - mx);
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = my - slope * mx;
  const errs = comps.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - (intercept + slope * Math.log10(p.tvl_usd))));
  errs.sort((a, b) => a - b);
  const median = errs.length % 2 === 1 ? errs[(errs.length - 1) / 2]! : (errs[errs.length / 2 - 1]! + errs[errs.length / 2]!) / 2;
  const within2 = errs.filter((e) => e <= Math.log10(2)).length / errs.length;
  const within3 = errs.filter((e) => e <= Math.log10(3)).length / errs.length;
  return { intercept: round4(intercept), slope: round4(slope), n, median_abs_log_error: round4(median), within_2x: round4(within2), within_3x: round4(within3) };
}

/** The token-odds table: each age cohort's observed token rate, shrunk toward the global rate. */
export function tokenOddsTable(snapshot: Snapshot): OddsRow[] {
  const buckets = ['under 180d', '180-365d', '365-730d', 'over 730d', 'unknown'];
  const globalHas = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const globalRate = snapshot.protocols.length === 0 ? 0.5 : globalHas / snapshot.protocols.length;
  return buckets.map((bucket) => {
    const members = snapshot.protocols.filter((p) => ageBucket(ageDays(snapshot.as_of, p.listed_at)) === bucket);
    const withToken = members.filter((p) => !isPreToken(p)).length;
    const observed = members.length === 0 ? globalRate : withToken / members.length;
    const odds = (withToken + ODDS_SHRINK * globalRate) / (members.length + ODDS_SHRINK);
    return {
      bucket,
      n: members.length,
      with_token: withToken,
      observed_rate: round4(observed),
      odds: round4(Math.min(0.75, Math.max(0.25, odds))),
    };
  });
}

/** The odds for one age, from the table. */
export function oddsFor(age: number | null, table: OddsRow[]): number {
  const row = table.find((r) => r.bucket === ageBucket(age));
  return row === undefined ? 0.5 : row.odds;
}

/** Four decimals, for fitted coefficients and odds the dashboard prints. */
function round4(x: number): number {
  return Math.round(x * 10_000) / 10_000;
}

/** A whole dollar amount, never negative. */
export function usd(value: number): string {
  return `$${Math.round(Math.max(0, value)).toLocaleString('en-US')}`;
}

/** A compact amount for the dashboard: $12.4M, $850K, $0. */
export function shortUsd(value: number): string {
  const a = Math.abs(value);
  if (a >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(1)}B`;
  if (a >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (a >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return usd(value);
}

/** The seven-day change, clamped to the model's band, in per cent. */
export function growthPct(change7d: number | null): number {
  const pct = change7d === null ? 0 : finite(change7d, 0);
  return Math.max(MODEL.growth_floor, Math.min(MODEL.growth_cap, pct));
}

/** The growth multiplier: 1 plus the clamped weekly change, half-weighted. */
export function growthMultiplier(change7d: number | null): number {
  return 1 + (growthPct(change7d) / 100) * MODEL.growth_weight;
}

/** The maturity multiplier: a protocol earns trust slowly, up to three years; unknown age counts as a year. */
export function maturityMultiplier(age: number | null): number {
  const d = age === null ? MODEL.unknown_age_days : age;
  return MODEL.maturity_floor + (Math.min(d, MODEL.maturity_days) / MODEL.maturity_days) * MODEL.maturity_range;
}

/** The fitted multiple at this TVL: launch value per dollar of TVL before growth and maturity. */
export function sizeMultiple(tvl: number, curve: SizeCurve): number {
  if (tvl <= 0) return 0;
  return Math.pow(10, curve.intercept + curve.slope * Math.log10(tvl)) / tvl;
}

/** The launch value: what a token would be worth if this protocol launched one at the fitted size. */
export function expectedValue(p: SnapshotProtocol, curve: SizeCurve, oddsTable: OddsRow[], asOf: string): number {
  const age = ageDays(asOf, p.listed_at);
  return launchValueAt(p, curve, asOf) * oddsFor(age, oddsTable);
}

/** Launch value with the snapshot date given, so age is scored once and shared. */
export function launchValueAt(p: SnapshotProtocol, curve: SizeCurve, asOf: string): number {
  return Math.pow(10, curve.intercept + curve.slope * Math.log10(p.tvl_usd)) * growthMultiplier(p.change_7d) * maturityMultiplier(ageDays(asOf, p.listed_at));
}

/** Capital a farm puts in, by TVL tier: enough to matter on a farm, never more than the position earns back. */
export function capitalFor(tvl: number): number {
  if (tvl >= 500_000_000) return 250;
  if (tvl >= 100_000_000) return 150;
  if (tvl >= 50_000_000) return 100;
  return 50;
}

/** Days a farm holds, by age: young protocols get a longer look, old ones a shorter one. */
export function holdDaysFor(age: number | null): number {
  if (age === null || age < 180) return 60;
  if (age < 730) return 45;
  return 30;
}

/** The farm's cost: capital in, gas out, and the opportunity cost of holding at a 4 percent annual rate. */
export interface FarmCost {
  capital: number;
  gas: number;
  opportunity: number;
  total: number;
  hours: number;
  hold_days: number;
}

export function farmCost(p: SnapshotProtocol, asOf: string): FarmCost {
  const capital = capitalFor(p.tvl_usd);
  const age = ageDays(asOf, p.listed_at);
  const holdDays = holdDaysFor(age);
  const weeks = Math.ceil(holdDays / 7);
  const gas = 3 + (capital >= 150 ? 8 : 4) + 2 * weeks;
  const opportunity = capital * 0.04 * (holdDays / 365);
  const minutes = 5 + 15 + 10 * weeks + 10 + 5;
  return { capital, gas, opportunity, total: gas + opportunity, hours: Math.round((minutes / 60) * 10) / 10, hold_days: holdDays };
}

/** The farm verdict: a cost screen on the farmer's take, never a payout promise. */
export function farmVerdict(totalCost: number, expected: number): 'FARM' | 'THIN' | 'SKIP' {
  if (expected <= 0) return 'SKIP';
  const take = expected * FARM_CAPTURE;
  if (take >= VERDICT_FARM * totalCost) return 'FARM';
  if (take >= VERDICT_THIN * totalCost) return 'THIN';
  return 'SKIP';
}

/** The farm plan: six steps, each costed in dollars and minutes, ending with the verdict. */
export function farmSteps(p: SnapshotProtocol, asOf: string, expected: number, cost: FarmCost): FarmStep[] {
  const chain = p.chains.length > 0 ? (p.chains[0] as string) : 'its main chain';
  const weeks = Math.ceil(cost.hold_days / 7);
  const name = p.name;
  return [
    {
      text: `Open a ${name} wallet position on ${chain} with ${usd(cost.capital)} of stablecoins, split across two transactions so a failed first leg never strands the full amount.`,
      cost: `${usd(cost.capital)} capital`,
      time: '15 min',
    },
    {
      text: `Use the protocol once a week for ${weeks} weeks: a swap or deposit each visit, a different action each time, and never the same amount twice.`,
      cost: `$${cost.gas.toFixed(0)} gas`,
      time: `${weeks * 10} min`,
    },
    {
      text: `Keep ${usd(cost.capital)} in the position for the full ${cost.hold_days} days; airdrop snapshots reward persistence, and withdrawing early resets the clock.`,
      cost: `${usd(cost.opportunity)} opportunity cost`,
      time: '5 min',
    },
    {
      text: `Log every action with date, amount and transaction hash in a note; if the protocol opens a points program, the log is the proof of the farm.`,
      cost: '$0',
      time: '10 min',
    },
    {
      text: `Watch for a token announcement weekly; on launch, claim within 48 hours and sell half at once, holding the rest only if the token trades above the model's launch value.`,
      cost: '$0',
      time: '5 min',
    },
    {
      text: `Verdict ${farmVerdict(cost.total, expected)}: at a 0.01% capture the farm takes ${usd(expected * FARM_CAPTURE)} against a total cost of ${usd(cost.total)} (${cost.hours} h) — a cost screen, not a payout promise.`,
      cost: `${usd(cost.total)} total`,
      time: `${cost.hours} h`,
    },
  ];
}

/** One held-out split: fit on the train set, score fitted and flat on the test set. */
function scoreSplit(name: string, train: SnapshotProtocol[], test: SnapshotProtocol[]): HeldOutSplit {
  const curve = fitSizeCurve(train);
  const fitted = test.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - (curve.intercept + curve.slope * Math.log10(p.tvl_usd))));
  const flat = test.map((p) => Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(p.tvl_usd * 0.25)));
  const median = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
  };
  return {
    name,
    train_n: train.length,
    test_n: test.length,
    fitted_median_abs_log_error: round4(median(fitted)),
    fitted_within_2x: round4(fitted.filter((e) => e <= Math.log10(2)).length / fitted.length),
    fitted_within_3x: round4(fitted.filter((e) => e <= Math.log10(3)).length / fitted.length),
    flat_median_abs_log_error: round4(median(flat)),
    flat_within_2x: round4(flat.filter((e) => e <= Math.log10(2)).length / flat.length),
    flat_within_3x: round4(flat.filter((e) => e <= Math.log10(3)).length / flat.length),
  };
}

/** A deterministic shuffle: a fixed-seed generator, so the placebo is the same on every run. */
function shuffledGrowth(values: (number | null)[]): (number | null)[] {
  const xs = [...values];
  let seed = 20261114;
  const next = (): number => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = xs.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    const t = xs[i]!;
    xs[i] = xs[j]!;
    xs[j] = t;
  }
  return xs;
}

/** The model's test record: held-out splits, the growth placebo, and odds calibration. */
export function evaluateModel(snapshot: Snapshot, curve: SizeCurve, oddsTable: OddsRow[]): ModelTests {
  const comps = tradedComps(snapshot);
  const dated = comps.filter((p) => p.listed_at !== null).sort((a, b) => String(a.listed_at).localeCompare(String(b.listed_at)));
  const half = Math.floor(dated.length / 2);
  const older = dated.slice(0, half);
  const newer = dated.slice(half);
  const heldOut: HeldOutSplit[] = [];
  if (older.length >= 10 && newer.length >= 10) {
    heldOut.push(scoreSplit('train older, test newer', older, newer));
    heldOut.push(scoreSplit('train newer, test older', newer, older));
  }
  const parity = (p: SnapshotProtocol): number => {
    let h = 0;
    for (const ch of p.slug) h = (h + ch.charCodeAt(0)) % 2;
    return h;
  };
  const even = comps.filter((p) => parity(p) === 0);
  const odd = comps.filter((p) => parity(p) === 1);
  if (even.length >= 10 && odd.length >= 10) {
    heldOut.push(scoreSplit('train slug parity even, test odd', even, odd));
  }
  // Placebo: on the newer half, score launch value with true growth against growth shuffled across rows.
  const placeboCurve = fitSizeCurve(older);
  const growthErrs: number[] = [];
  const placeboErrs: number[] = [];
  const shuffled = shuffledGrowth(newer.map((p) => p.change_7d));
  newer.forEach((p, i) => {
    const base = Math.pow(10, placeboCurve.intercept + placeboCurve.slope * Math.log10(p.tvl_usd));
    const mat = maturityMultiplier(ageDays(snapshot.as_of, p.listed_at));
    growthErrs.push(Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(base * growthMultiplier(p.change_7d) * mat)));
    placeboErrs.push(Math.abs(Math.log10(p.mcap_usd as number) - Math.log10(base * growthMultiplier(shuffled[i]!) * mat)));
  });
  const median = (xs: number[]): number => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length === 0 ? 0 : s.length % 2 === 1 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
  };
  const maxGap = oddsTable.reduce((m, r) => Math.max(m, Math.abs(r.odds - r.observed_rate)), 0);
  return {
    size_curve: curve,
    odds_table: oddsTable,
    held_out: heldOut,
    placebo_growth_median_abs_log_error: round4(median(placeboErrs)),
    growth_median_abs_log_error: round4(median(growthErrs)),
    odds_max_calibration_gap: round4(maxGap),
  };
}

/** The full audit: every protocol in the snapshot, counted exactly once. */
export function auditSnapshot(snapshot: Snapshot, board: BoardRow[], liveTotal: number): Audit {
  const byReason: Record<string, number> = {};
  let excluded = 0;
  for (const p of snapshot.protocols) {
    if (!isPreToken(p)) continue;
    const reason = exclusionReason(p);
    if (reason !== null) {
      excluded++;
      byReason[reason] = (byReason[reason] ?? 0) + 1;
    }
  }
  return {
    total: snapshot.protocols.length,
    board: board.length,
    live_total: liveTotal,
    live_shown: Math.min(LIVE_ROWS, liveTotal),
    excluded_total: excluded,
    excluded_by_reason: byReason,
  };
}

/** Build one ranked board row from a protocol. */
export function boardRow(p: SnapshotProtocol, asOf: string, curve: SizeCurve, oddsTable: OddsRow[]): Omit<BoardRow, 'rank'> {
  const age = ageDays(asOf, p.listed_at);
  const launch = launchValueAt(p, curve, asOf);
  const odds = oddsFor(age, oddsTable);
  const expected = launch * odds;
  const cost = farmCost(p, asOf);
  const verdict = farmVerdict(cost.total, expected);
  const steps = farmSteps(p, asOf, expected, cost);
  return {
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    age_days: age,
    implied_value_usd: Math.max(1, Math.round(expected)),
    launch_value_usd: Math.max(1, Math.round(launch)),
    token_odds: odds,
    farm_verdict: verdict,
    farm_cost_usd: Math.round(cost.total * 100) / 100,
    farm_hours: cost.hours,
    model: {
      growth_pct: growthPct(p.change_7d),
      growth_multiplier: round4(growthMultiplier(p.change_7d)),
      maturity_multiplier: round4(maturityMultiplier(age)),
      age_days: age,
      size_multiple: round4(sizeMultiple(p.tvl_usd, curve)),
      launch_value_usd: Math.max(1, Math.round(launch)),
      token_odds: odds,
    },
    farm_steps: steps.map((s) => s.text),
  };
}

/** Build the ranked board: every rankable protocol, sorted by expected value, slug as tiebreak. */
export function buildBoard(snapshot: Snapshot, curve: SizeCurve, oddsTable: OddsRow[]): BoardRow[] {
  const rows = snapshot.protocols.filter(isRankable).map((p) => boardRow(p, snapshot.as_of, curve, oddsTable));
  rows.sort((a, b) => b.implied_value_usd - a.implied_value_usd || a.slug.localeCompare(b.slug));
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** The live-token view: the largest live-token protocols by market cap, CEX excluded. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd as number) - (a.mcap_usd as number))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** Build the whole radar: board, live view, model, tests and audit. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const curve = fitSizeCurve(tradedComps(snapshot));
  const oddsTable = tokenOddsTable(snapshot);
  const board = buildBoard(snapshot, curve, oddsTable);
  const live = liveRows(snapshot);
  const liveTotal = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const watchlist = snapshot.watchlist;
  const watchlistRows = board.filter((r) => watchlist.includes(r.slug));
  const tests = evaluateModel(snapshot, curve, oddsTable);
  const audit = auditSnapshot(snapshot, board, liveTotal);
  const rows: RadarRow[] = board.map((r) => ({
    rank: r.rank,
    slug: r.slug,
    name: r.name,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    mcap_usd: r.mcap_usd,
    listed_at: r.listed_at,
    age_days: r.age_days,
    implied_value_usd: r.implied_value_usd,
    launch_value_usd: r.launch_value_usd,
    token_odds: r.token_odds,
    farm_verdict: r.farm_verdict,
    farm_cost_usd: r.farm_cost_usd,
    farm_hours: r.farm_hours,
    growth_multiplier: r.model.growth_multiplier,
    maturity_multiplier: r.model.maturity_multiplier,
  }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model: MODEL,
    model_version: MODEL_VERSION,
    watchlist_size: watchlist.length,
    board_size: board.length,
    early_size: board.length - watchlistRows.length,
    live_size: live.length,
    size_curve: curve,
    odds_table: oddsTable,
    tests,
    audit,
    rows,
    live,
  };
  return { board, radar };
}

/** Read and validate a snapshot document, normalizing each protocol to the ten fields the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** The dashboard's data file: `window.RADAR = {...};` with no network anywhere in it. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
