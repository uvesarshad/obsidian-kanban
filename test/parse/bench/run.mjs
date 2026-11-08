// A3 parse benchmark: bundles entry.ts with esbuild into a temp dir, then runs
// each board in several fresh Node processes. Every process runs all variants
// alternately (see entry.ts). Prints, per variant, the minimum and the median
// over all runs, in ms; the minimum is the better estimate on a busy machine.
//
//   node test/parse/bench/run.mjs          # 5 processes x 5 runs per board
//   PROCS=9 REPS=7 node test/parse/bench/run.mjs
//   MEM=1 node test/parse/bench/run.mjs    # heap kept by one board's piece cache
import { execFileSync } from 'child_process';
import esbuild from 'esbuild';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kanban-a3-bench-'));
const outfile = path.join(outDir, 'bundle.cjs');
const emptyShim = path.join(outDir, 'empty.cjs');
fs.writeFileSync(emptyShim, 'module.exports = function Empty() {};');

await esbuild.build({
  absWorkingDir: root,
  entryPoints: [path.join(here, 'entry.ts')],
  // Obsidian's globals must exist before any src module loads.
  inject: [path.join(here, '../globals.ts')],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'es2020',
  outfile,
  logLevel: 'error',
  loader: { '.less': 'empty', '.css': 'empty' },
  tsconfig: path.join(root, 'tsconfig.json'),
  alias: {
    obsidian: path.join(here, 'obsidianShim.ts'),
    'obsidian-dataview': path.join(root, 'test/stubs/dataview.ts'),
    'obsidian-daily-notes-interface': emptyShim,
    'choices.js': emptyShim,
    src: path.join(root, 'src'),
  },
  external: ['electron'],
});

const procs = Number(process.env.PROCS || 5);
const reps = Number(process.env.REPS || 5);
const boards = [
  [1, 1000, 0],
  [10, 200, 0],
  [1, 1000, 1],
  [5, 200, 1],
  [10, 200, 1],
];

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

const node = process.execPath;
console.log(
  `node ${process.version}, ${os.cpus()[0].model}, load ${os.loadavg()[0].toFixed(0)}, ` +
    `${procs} fresh processes x ${reps} runs, wall-clock ms as min / median`
);

for (const [lanes, per, notes] of boards) {
  const label = `${lanes} lane(s) x ${per}${notes ? ', notes' : ', plain'}`.padEnd(24);

  if (process.env.MEM) {
    const out = JSON.parse(
      execFileSync(node, ['--expose-gc', outfile, lanes, per, notes, 1, 'mem'].map(String), {
        encoding: 'utf8',
      })
    );
    console.log(`${label} ${out.kb} KB markdown, cache holds ${out.cacheMB.toFixed(1)} MB`);
    continue;
  }

  const all = {};
  for (let p = 0; p < procs; p++) {
    const out = JSON.parse(
      execFileSync(node, [outfile, lanes, per, notes, reps].map(String), { encoding: 'utf8' })
    );
    for (const [name, ts] of Object.entries(out.times)) (all[name] ??= []).push(...ts);
  }

  const row = [label];
  for (const [name, ts] of Object.entries(all)) {
    row.push(`${name} ${Math.min(...ts).toFixed(0)} / ${median(ts).toFixed(0)}`);
  }
  console.log(row.join('  '));
}

fs.rmSync(outDir, { recursive: true, force: true });
