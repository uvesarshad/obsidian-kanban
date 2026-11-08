// Benchmark body, bundled by run.mjs and run once per fresh Node process.
// argv: <lanes> <cardsPerLane> <notes 0|1> <reps> [mem]
// Variants (run alternately in each rep, so machine load hits them alike):
//   mono  - the old one-pass parse
//   lane  - chunked, cut at lane headings only (step 1 of the fix alone)
//   chunk - chunked with the default piece size, empty cache (opening a board)
//   hit   - chunked, same text again with a warm cache (vault change, refresh)
//   edit  - chunked, one card's text changed since the last parse, warm cache
// Each run parses and builds the board (parse + astToUnhydratedBoard +
// hydrateBoard), like ListFormat.mdToBoard with no previous state. Wall-clock.
// With `mem` it instead prints the heap one board's piece cache keeps alive
// (run with node --expose-gc).
// test/parse/globals.ts is injected ahead of everything by run.mjs.
import { BoardPieceCache, parseBoardAstChunked } from 'src/parsers/chunkedParse';
import { astToUnhydratedBoard } from 'src/parsers/formats/list';
import { hydrateBoard } from 'src/parsers/helpers/hydrateBoard';
import { parseMarkdown, parseMarkdownMonolithic } from 'src/parsers/parseMarkdown';

import { makeBoard, makeStateManager } from '../boards';

const [lanesArg, perArg, notesArg, repsArg, memArg] = process.argv.slice(2);
const lanes = Number(lanesArg);
const per = Number(perArg);
const notes = notesArg === '1';
const reps = Number(repsArg || 5);

const sm: any = makeStateManager();
const md = makeBoard(lanes, per, notes);
const mdEdited = md.replace(`Card ${Math.floor((lanes * per) / 2)} with`, 'Card edited with');

function mono(text: string) {
  const { ast, settings, frontmatter } = parseMarkdownMonolithic(sm, text);
  return hydrateBoard(sm, astToUnhydratedBoard(sm, settings, frontmatter, ast, text));
}

function chunked(text: string, cache: BoardPieceCache) {
  const { ast, settings, frontmatter } = parseMarkdown(sm, text, cache);
  return hydrateBoard(sm, astToUnhydratedBoard(sm, settings, frontmatter, ast, text));
}

function laneOnly(text: string) {
  // parseMarkdown has no piece-size option; settings come from the frontmatter
  // and footer only, so take them from a copy without the lanes.
  const head = text.slice(0, text.indexOf('## '));
  const tail = text.slice(text.lastIndexOf('\n%% kanban:settings'));
  const { settings, frontmatter } = parseMarkdownMonolithic(sm, head + tail);
  const ast = parseBoardAstChunked(sm, text, new BoardPieceCache(), Infinity);
  return hydrateBoard(sm, astToUnhydratedBoard(sm, settings, frontmatter, ast, text));
}

if (memArg === 'mem') {
  const gc = (globalThis as any).gc as () => void;
  const memCache = new BoardPieceCache();
  gc();
  const before = process.memoryUsage().heapUsed;
  chunked(md, memCache);
  gc();
  const after = process.memoryUsage().heapUsed;
  process.stdout.write(
    JSON.stringify({ cacheMB: (after - before) / 1048576, kb: Math.round(md.length / 1024) })
  );
  process.exit(0);
}

const hitCache = new BoardPieceCache();
const editCache = new BoardPieceCache();
chunked(md, hitCache);
chunked(md, editCache);
let toggle = false;

const variants: Record<string, () => unknown> = {
  mono: () => mono(md),
  lane: () => laneOnly(md),
  chunk: () => chunked(md, new BoardPieceCache()),
  hit: () => chunked(md, hitCache),
  edit: () => {
    toggle = !toggle;
    return chunked(toggle ? mdEdited : md, editCache);
  },
};

const times: Record<string, number[]> = {};
for (const name of Object.keys(variants)) times[name] = [];

for (let i = 0; i < reps + 2; i++) {
  for (const [name, fn] of Object.entries(variants)) {
    const t = process.hrtime.bigint();
    fn();
    const ms = Number(process.hrtime.bigint() - t) / 1e6;
    if (i >= 2) times[name].push(ms); // the first two rounds warm the JIT
  }
}

process.stdout.write(JSON.stringify({ times, kb: Math.round(md.length / 1024) }));
