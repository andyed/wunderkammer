#!/usr/bin/env node
/**
 * Does a session in the spiral keep what it should have let go?
 *
 * Runs the whole spiral journey several times over in one page (arrange, walk
 * an arm, open an item and close it, scrub and click the dial, hover it, Fit)
 * and reads Chrome's own counters after a forced garbage collection each
 * round. The first round builds things that stay (the detail pane, the dial);
 * growth after it is retention. Exits 1 when the last round holds more than
 * the first by more than the limits below.
 *
 *   node scripts/perf-retain.mjs --url http://127.0.0.1:4175 [--rounds 4] [--chrome] [--json]
 *        [--max-nodes 50] [--max-listeners 10] [--max-heap-mb 2]
 *
 * The collection needs a time (capture days, years or decades), or the spiral
 * has no rings to walk and the run says so and exits 2.
 */
import { chromium } from 'playwright';

const args = process.argv.slice(2), arg = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const URL_ = arg('--url', 'http://127.0.0.1:4175'), ROUNDS = Math.max(2, Number(arg('--rounds', 4))), JSON_OUT = args.includes('--json');
const LIMIT = { nodes: Number(arg('--max-nodes', 50)), listeners: Number(arg('--max-listeners', 10)), heapMB: Number(arg('--max-heap-mb', 2)) };

const browser = await chromium.launch({ headless: true, channel: args.includes('--chrome') ? 'chrome' : undefined });
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable'); await cdp.send('HeapProfiler.enable');
  const held = async () => {
    for (let k = 0; k < 2; k++) { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(200); }
    const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    return { nodes: m.Nodes, listeners: m.JSEventListeners, heapMB: Math.round(m.JSHeapUsedSize / 1048576 * 10) / 10 };
  };
  const still = () => page.waitForFunction(() => { const v = window.__cwFloat; return v?.built && !v.tween && !v.field.moving; }, null, { timeout: 60000 });
  await page.goto(URL_); await page.waitForSelector('body[data-view-ready="true"]', { timeout: 60000 });
  await page.click('#view-3d'); await page.waitForFunction(() => window.__cwFloat?.built, null, { timeout: 60000 }); await still();
  if (!await page.locator('.float-arrange input[value=spiral]').count()) throw Object.assign(new Error('this build has no Spiral arrangement'), { usage: true });
  const rounds = [];
  for (let round = 1; round <= ROUNDS; round++) {
    await page.locator('.float-arrange input[value=oklab]').check(); await still();
    await page.locator('.float-arrange input[value=spiral]').check(); await still();
    const rings = await page.evaluate(() => window.__cwFloat.layout?.spiral?.rings.length || 0);
    if (rings < 2) throw Object.assign(new Error('the collection carries no time, so the spiral has no rings to walk'), { usage: true });
    await page.locator('.float-canvas').focus(); await page.keyboard.press('ArrowUp'); await still();
    for (let i = 0; i < 7; i++) { await page.keyboard.press('PageUp'); await still(); }
    await page.keyboard.press('Enter'); await still(); await page.waitForTimeout(300); await page.keyboard.press('Escape'); await still();
    const box = await page.locator('.spiral-dial-canvas').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height / 2, rim = box.width / 2 - 8;
    await page.mouse.move(cx + rim * 0.95, cy); await page.mouse.down();
    for (let i = 1; i <= 40; i++) { const a = i / 40 * Math.PI, r = rim * (0.95 - 0.7 * i / 40); await page.mouse.move(cx + r * Math.cos(a), cy - r * Math.sin(a)); await page.waitForTimeout(16); }
    await page.mouse.up(); await still();
    const dot = await page.evaluate(() => { const v = window.__cwFloat, s = v.layout.spiral; return v.dial.clientPoint(s.members[Math.floor(s.rings.length / 2)].flat()[0]); });
    await page.mouse.click(dot[0], dot[1]); await still();
    for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2; await page.mouse.move(cx + rim * 0.6 * Math.cos(a), cy - rim * 0.6 * Math.sin(a)); await page.waitForTimeout(16); }
    await page.locator('.float-canvas').focus(); await page.keyboard.press('Home'); await still();
    rounds.push(await held());
    if (!JSON_OUT) console.log(`round ${round}: ${rounds.at(-1).nodes} nodes · ${rounds.at(-1).listeners} listeners · heap ${rounds.at(-1).heapMB} MB`);
  }
  const first = rounds[0], last = rounds.at(-1), growth = { nodes: last.nodes - first.nodes, listeners: last.listeners - first.listeners, heapMB: Math.round((last.heapMB - first.heapMB) * 10) / 10 };
  const over = Object.keys(LIMIT).filter(k => growth[k] > LIMIT[k]);
  if (JSON_OUT) console.log(JSON.stringify({ url: URL_, rounds, growth, limits: LIMIT, ok: !over.length }, null, 2));
  else console.log(`${over.length ? 'FAIL' : 'PASS'}: rounds 1 → ${ROUNDS} grew ${growth.nodes} nodes (≤ ${LIMIT.nodes}), ${growth.listeners} listeners (≤ ${LIMIT.listeners}), ${growth.heapMB} MB (≤ ${LIMIT.heapMB})`);
  code = over.length ? 1 : 0;
} catch (err) { console.error(`perf-retain: ${err.message}`); code = err.usage ? 2 : 1; }
await browser.close();
process.exit(code);
