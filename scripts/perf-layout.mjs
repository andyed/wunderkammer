#!/usr/bin/env node
/**
 * How long each 3D arrangement takes to lay out, by collection size.
 *
 * The page lays a collection out again on every arrangement change, and an
 * ordered arrangement on every scope change, so this is time a person waits
 * on. It runs `arrange()` alone, in Node, with no browser: the number is the
 * layout's own cost, not the frame's.
 *
 *   node scripts/perf-layout.mjs [--sizes 300,2000,10000,50000] [--runs 7] [--json]
 *
 * Synthetic items: a title, a capture day spread over three years, a palette
 * colour, and one three-valued facet. Deterministic, so two runs lay out the
 * same thing. The median of --runs is reported, after one unmeasured run.
 */
import { arrange, ARRANGEMENTS } from '../wall/float-space.mjs';

const args = process.argv.slice(2), arg = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const SIZES = arg('--sizes', '300,2000,10000,50000').split(',').map(Number), RUNS = Math.max(1, Number(arg('--runs', 7))), JSON_OUT = args.includes('--json');
// A small fixed generator: the same items every run.
const rand = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const hex = n => n.toString(16).padStart(2, '0');
export function corpus(n) {
  const r = rand(20261210), day0 = Date.UTC(2023, 0, 1);
  return Array.from({ length: n }, (_, i) => ({
    title: `Item ${String(i).padStart(6, '0')}`, captured: new Date(day0 + Math.floor(r() * 1095) * 864e5).toISOString().slice(0, 10),
    palette: [`#${hex(Math.floor(r() * 256))}${hex(Math.floor(r() * 256))}${hex(Math.floor(r() * 256))}`],
    props: { medium: ['print', 'slide', 'negative'][i % 3], dims: i % 4 ? '1600x900' : '800x1000' },
  }));
}
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const options = { axes: undefined, spiral: { wedge: 'medium' } }, rows = [];
for (const n of SIZES) {
  const clips = corpus(n), row = { items: n };
  for (const name of ARRANGEMENTS) {
    arrange(clips, name, options);
    const times = []; for (let k = 0; k < RUNS; k++) { const t0 = performance.now(); arrange(clips, name, options); times.push(performance.now() - t0); }
    row[name] = Math.round(median(times) * 10) / 10;
  }
  rows.push(row);
}
if (JSON_OUT) console.log(JSON.stringify({ node: process.version, runs: RUNS, rows }, null, 2));
else {
  console.log(`arrange() median of ${RUNS} runs, ms · Node ${process.version}`);
  console.log(['items', ...ARRANGEMENTS].map(h => h.padStart(9)).join(''));
  for (const row of rows) console.log([row.items, ...ARRANGEMENTS.map(a => row[a].toFixed(1))].map(v => String(v).padStart(9)).join(''));
}
