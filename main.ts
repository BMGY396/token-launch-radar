// Token launch radar: the program that scores the sealed snapshot and writes
// the entry's outputs.
//
// It reads /input/snapshot.json (or the file or directory --input names),
// scores every pre-token protocol with the radar-2 model in lib/model.ts, and
// writes the ranked board to board.json, the dashboard's data to data.js,
// copies dashboard/ and screenshots/ beside them, and finishes with the
// dossier the judge reads, built by the vendored make.fun library.
//
// The dashboard itself is static and makes no network calls: its page reads
// data.js, which is written here from the very board it displays.
//
// Run it outside the grader like this, with MAKEFUN_OUTPUT_DIR standing in
// for the grader's /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath as pathFromFileUrl } from 'node:url';
import {
  boardIssue as boardProblem,
  buildRadar as scoreProtocols,
  dataScript as dashboardData,
  parseSnapshot as loadSnapshot,
} from './lib/model.ts';
import { buildDossier as makeDossier } from './vendor/makefun-board.ts';

/** This file's directory, so dashboard/ and screenshots/ are found beside it. */
const here = pathFromFileUrl(new URL('.', import.meta.url));

/** Caps the scorer enforces: the dossier's text budget and the screenshot limits. */
const DOSSIER_TEXT_CAP = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** Write `message` to stderr and stop with `code`. */
function fail(message: string, code: number): never {
  process.stderr.write(message);
  process.exit(code);
}

/** The value after `--name`, or in `--name=value` form, or `fallback` when absent. */
function flagValue(name: string, fallback: string): string {
  const argv = process.argv;
  const bare = argv.indexOf(`--${name}`);
  if (bare >= 0 && bare + 1 < argv.length) return argv[bare + 1]!;
  const joined = argv.find((a) => a.startsWith(`--${name}=`));
  return joined === undefined ? fallback : joined.slice(name.length + 3);
}

const inputArg = flagValue('input', '/input');
const snapshotPath = inputArg.endsWith('.json') ? inputArg : path.join(inputArg, 'snapshot.json');
if (!fs.existsSync(snapshotPath)) {
  fail(`token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`, 2);
}

const outDir = flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = loadSnapshot(fs.readFileSync(snapshotPath, 'utf8'));
const { board, radar } = scoreProtocols(snapshot);
const problem = boardProblem(board, snapshot);
if (problem !== null) {
  fail(`token radar: the model wrote a board the gate refuses: ${problem}\n`, 1);
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
fs.writeFileSync(path.join(outDir, 'data.js'), dashboardData(radar));

/** Copy a directory's plain files into `to`, skipping dot-names; returns the names copied. */
function mirrorDir(from: string, to: string): string[] {
  if (!fs.existsSync(from)) return [];
  fs.mkdirSync(to, { recursive: true });
  const names: string[] = [];
  for (const name of fs.readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const source = path.join(from, name);
    if (!fs.statSync(source).isFile()) continue;
    fs.copyFileSync(source, path.join(to, name));
    names.push(name);
  }
  return names;
}

mirrorDir(path.join(here, 'dashboard'), path.join(outDir, 'dashboard'));
const shots = mirrorDir(path.join(here, 'screenshots'), path.join(outDir, 'screenshots'));
if (shots.length < 3) {
  fail(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`, 1);
}
for (const name of shots) {
  if (!SHOT_NAME.test(name)) {
    fail(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`, 1);
  }
}

// The dossier goes last: the scorer rebuilds it from this output and compares bytes.
fs.writeFileSync(
  path.join(outDir, 'dossier.json'),
  makeDossier(outDir, { text_max_bytes: DOSSIER_TEXT_CAP, screenshots: SHOT_LIMITS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (${radar.early_size} early, ${radar.live_size} live set aside)\n` +
    `token radar: wrote ${path.join(outDir, 'board.json')}, ${path.join(outDir, 'data.js')}, ${path.join(outDir, 'dashboard')} (3 files), ${path.join(outDir, 'screenshots')} (${shots.length} images) and ${path.join(outDir, 'dossier.json')}\n`,
);
