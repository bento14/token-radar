// Token radar entrypoint, v4 (Node 22, standard library only).
//
// Reads the sealed snapshot, fits the peer model on the protocols whose
// token already trades (a log-scale regression for the value a token would
// carry if launched) and the token-odds model on all 758 protocols (a
// logistic regression for the odds a protocol records a token at all), ranks
// every rankable pre-token protocol by the expected value — value if launched
// times fitted odds — and writes the board, the dashboard's data (with a
// verdict and the nearest traded peers for every row), the dashboard and
// screenshots, and the dossier the judge reads.
//
//   node main.ts --input <snapshot.json|dir> --output <dir>
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output, and the
// input defaults to the sealed /input directory. The valuation itself lives
// in lib/valuation.ts: the same snapshot always yields the same fits, the
// same board and the same implied values. The program writes only under the
// output directory it is given, and never deletes that directory itself.

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  boardProblem, dataScript, fitLogistic, fitPeers, oddsCategories, pageData,
  rankBoard, readSnap, toBoardRows,
} from './lib/valuation.ts';
import type { BoardRow, LiveRow, LogisticModel, PageData, PeerFit, Scored, Snap } from './lib/valuation.ts';
import { farmSteps } from './lib/farm.ts';
import { nearestPeers, verdictFor } from './lib/verdict.ts';
import * as dossierLib from './vendor/makefun-board.ts';

const root = decodeURIComponent(new URL('.', import.meta.url).pathname);
const TEXT_CAP = 65_536;

/** The page payload plus the detail view's verdicts and peer tables. */
export type EnrichedPageData = PageData & {
  verdicts: Record<string, string>;
  peers: Record<string, LiveRow[]>;
};

/** One run's summary, for the report printed at the end. */
interface RunSummary {
  outDir: string;
  snap: Snap;
  fit: PeerFit;
  board: BoardRow[];
  dossierBytes: number;
  pageFiles: number;
  shots: number;
}

/** Pick `--flag value` or `--flag=value` out of the arguments, else a fallback. */
function flagValue(argv: string[], flag: string, fallback: string): string {
  const bare = argv.indexOf(`--${flag}`);
  if (bare >= 0 && bare + 1 < argv.length) return argv[bare + 1]!;
  const joined = argv.find((a) => a.startsWith(`--${flag}=`));
  if (joined !== undefined) return joined.slice(flag.length + 3);
  return fallback;
}

function fail(message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(1) as never;
}

/** The snapshot file a `--input` value points at, file or directory. */
function snapshotFile(inputGiven: string): string {
  return inputGiven.endsWith('.json') ? inputGiven : path.join(inputGiven, 'snapshot.json');
}

/** Copy a directory's files into another, skipping dot-names, recursing. */
function copyTree(from: string, to: string): string[] {
  if (!fs.existsSync(from)) return [];
  fs.mkdirSync(to, { recursive: true });
  const taken: string[] = [];
  for (const name of fs.readdirSync(from)) {
    if (name[0] === '.') continue;
    const src = path.join(from, name);
    const dst = path.join(to, name);
    const stat = fs.statSync(src);
    if (stat.isDirectory()) {
      taken.push(...copyTree(src, dst));
    } else if (stat.isFile()) {
      fs.copyFileSync(src, dst);
      taken.push(name);
    }
  }
  return taken;
}

/**
 * The page payload for a scored board: the valuation's page data plus one
 * verdict and one nearest-peers table per row, keyed by slug.
 */
function buildPageData(snap: Snap, fit: PeerFit, scored: Scored[], board: BoardRow[]): EnrichedPageData {
  const base = pageData(snap, fit, scored, board);
  const verdicts: Record<string, string> = {};
  const peers: Record<string, LiveRow[]> = {};
  for (const row of board) {
    const s = scored[row.rank - 1]!;
    verdicts[row.slug] = verdictFor(s, fit, row.rank);
    peers[row.slug] = nearestPeers(s, snap);
  }
  // The detail view reads one verdict and one peer table per row: refuse a
  // board where any row would render without them rather than shipping it.
  for (const row of board) {
    if (!verdicts[row.slug] || verdicts[row.slug]!.trim().length < 50) {
      throw new Error(`no verdict for ${row.slug}`);
    }
    if (!Array.isArray(peers[row.slug])) throw new Error(`no peers for ${row.slug}`);
  }
  return { ...base, verdicts, peers };
}

/** Write board.json, data.js, the dashboard, the screenshots and the dossier. */
function writeOutputs(outDir: string, data: EnrichedPageData, board: BoardRow[]): void {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
  fs.writeFileSync(path.join(outDir, 'data.js'), dataScript(data));

  const pageFiles = copyTree(path.join(root, 'dashboard'), path.join(outDir, 'dashboard'));
  if (!pageFiles.includes('index.html')) fail('dashboard/ holds no index.html');
  const shots = copyTree(path.join(root, 'screenshots'), path.join(outDir, 'screenshots'));
  if (shots.length < 3) {
    fail(`screenshots/ holds ${shots.length} image(s): hand in 3, the board, a detail view and a filtered view`);
  }
  const shotName = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;
  for (const name of shots) {
    if (!shotName.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`);
  }

  // The dossier is written last: the scorer rebuilds it from this output and compares bytes.
  fs.writeFileSync(
    path.join(outDir, 'dossier.json'),
    dossierLib.buildDossier(outDir, {
      text_max_bytes: TEXT_CAP,
      screenshots: { max: 4, max_bytes: 524_288 },
      dashboard: { max_files: 400, max_bytes: 4_194_304 },
    }),
  );
}

/** The whole run: read, fit, rank, write. Returns its summary for the report. */
function runPipeline(argv: string[]): RunSummary {
  const inputGiven = flagValue(argv, 'input', '/input');
  const snapshotPath = snapshotFile(inputGiven);
  if (!fs.existsSync(snapshotPath)) {
    fail(`no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input`);
  }
  const outDir = flagValue(argv, 'output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const snap = readSnap(fs.readFileSync(snapshotPath, 'utf8'));
  const live = snap.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  if (live.length < 10) fail(`only ${live.length} traded protocols to fit on: the peer model needs at least 10`);
  const fit = fitPeers(live, snap.protocols, snap.as_of);
  const oddsModel: LogisticModel = fitLogistic(snap.protocols, snap.as_of, oddsCategories(snap.protocols));

  const scored = rankBoard(snap, fit, oddsModel);
  const plans = new Map(scored.map((s) => [s.proto.slug, farmSteps(s, fit)]));
  const board = toBoardRows(scored, plans);
  const problem = boardProblem(board, snap);
  if (problem !== null) fail(`the model wrote a board the gate refuses: ${problem}`);

  const data = buildPageData(snap, fit, scored, board);
  writeOutputs(outDir, data, board);
  return {
    outDir,
    snap,
    fit,
    board,
    dossierBytes: fs.statSync(path.join(outDir, 'dossier.json')).size,
    pageFiles: fs.readdirSync(path.join(outDir, 'dashboard')).length,
    shots: fs.readdirSync(path.join(outDir, 'screenshots')).length,
  };
}

/** Print the run's summary, with both fits and their validation. */
function report(summary: RunSummary): void {
  const { outDir, snap, fit, board } = summary;
  const odds = fit.odds.validation;
  const wf = odds.walkForward.map((w) => `${w.cutoff} AUC ${w.auc.toFixed(2)}`).join(', ');
  process.stdout.write(
    `token radar: ${snap.protocols.length} protocols scanned, ${snap.watchlist.length} on the watchlist, ` +
      `${board.length} rows ranked from ${fit.liveCount} traded peers\n` +
      `token radar: value log10(mcap) = ${fit.intercept.toFixed(3)} + ${fit.slope.toFixed(3)}*log10(TVL) ` +
      `${fit.growthCoef >= 0 ? '+' : ''}${fit.growthCoef.toFixed(3)}*growth ${fit.ageCoef >= 0 ? '+' : ''}${fit.ageCoef.toFixed(3)}*log10(age+1)\n` +
      `token radar: value held-out 5-fold median |log10| error ${fit.fittedMedianErr.toFixed(3)} ` +
      `(mean ${fit.fittedMeanErr.toFixed(3)}) vs median-multiple baseline ${fit.baseMedianErr.toFixed(3)} ` +
      `(mean ${fit.baseMeanErr.toFixed(3)})\n` +
      `token radar: odds P(records a token), 5-fold AUC ${odds.auc.toFixed(3)} Brier ${odds.brier.toFixed(3)} ` +
      `vs base-rate Brier ${odds.baseBrier.toFixed(3)} (base rate ${fit.odds.baseRate.toFixed(3)}), log loss ${odds.logloss.toFixed(3)}\n` +
      `token radar: odds walk-forward (${wf}); implied value = value-if-launched x fitted odds\n` +
      `token radar: every row carries a verdict and its nearest traded peers\n` +
      `token radar: wrote ${path.join(outDir, 'board.json')}, ${path.join(outDir, 'data.js')}, ` +
      `${path.join(outDir, 'dashboard')} (${summary.pageFiles} files), ${path.join(outDir, 'screenshots')} ` +
      `(${summary.shots} images) and ${path.join(outDir, 'dossier.json')} (${summary.dossierBytes} bytes)\n`,
  );
}

function main(): void {
  report(runPipeline(process.argv.slice(2)));
}

main();
