// The spiral: arms by one facet, rings by capture day (wall/float-space.mjs, "Spiral").
// Pure layout and stepping here; the view's return from an opened item is in
// tests/float-view.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, spiralStep, calendarDay, isOrdered, ARRANGEMENTS, RADIUS, SPIRAL_MAX_ARMS } from '../wall/float-space.mjs';

const KINDS = ['print', 'slide', 'negative'];
// 20 days, some shared, with a 40-day break in the middle; every seventh item has no date.
const day = i => new Date(Date.UTC(2025, 0, 6) + (Math.floor(i / 5) + (i >= 50 ? 40 : 0)) * 864e5).toISOString().slice(0, 10);
const clips = Array.from({ length: 100 }, (_, i) => ({ title: `Item ${i}`, ...(i % 7 === 6 ? {} : { captured: `${day(i)}T10:00:00` }), props: { kind: KINDS[i % 3], dims: '1600x900' } }));
const layout = arrange(clips, 'spiral', { spiral: { wedge: 'kind' } }), s = layout.spiral;
const at = i => [layout.positions[i * 3], layout.positions[i * 3 + 1], layout.positions[i * 3 + 2]];
const dated = [...clips.keys()].filter(i => clips[i].captured);

test('Spiral places every item once: an arm per value, a ring per day, newest in front', () => {
  assert.ok(ARRANGEMENTS.includes('spiral') && !isOrdered('spiral'));
  assert.equal(layout.arrangement, 'spiral'); assert.ok([...layout.positions].every(Number.isFinite));
  assert.deepEqual([...layout.order].sort((a, b) => a - b), [...clips.keys()]);
  assert.deepEqual(s.arms.map(a => a.value), [...KINDS].sort());
  assert.equal(s.arms.reduce((sum, a) => sum + a.count, 0), dated.length);
  const days = [...new Set(dated.map(i => calendarDay(clips[i])))].sort().reverse();
  assert.deepEqual(s.rings.map(r => r.day), days, 'one ring per day, the newest first');
  assert.equal(s.rings[0].z, 0);
  for (let r = 1; r < s.rings.length; r++) assert.ok(s.rings[r].z < s.rings[r - 1].z, 'older rings stand further back');
  for (const i of dated) {
    const [x, y, z] = at(i), ring = s.rings[s.ringOf[i]];
    assert.equal(ring.day, calendarDay(clips[i])); assert.equal(s.arms[s.armOf[i]].value, clips[i].props.kind);
    assert.ok(Math.abs(z - ring.z) < 1e-3 && Math.hypot(x, y) >= RADIUS - 1e-3, 'on its ring, on the tunnel wall');
  }
});

test('Spiral: a longer break between days is a longer step, and the day is read as written', () => {
  const gaps = s.rings.slice(1).map((r, k) => s.rings[k].z - r.z), usual = Math.min(...gaps);
  assert.equal(gaps.filter(g => g > usual * 1.5).length, 1, 'only the 40-day break is longer');
  assert.ok(Math.max(...gaps) <= usual * 3 + 1e-6, 'and it is bounded');
  assert.equal(calendarDay({ captured: '2025-03-09T23:30:00-08:00' }), '2025-03-09', 'no timezone arithmetic');
  assert.equal(calendarDay({ captured: 'last spring' }), null); assert.equal(calendarDay({}), null);
});

test('Spiral: an item with no date stands on the shelf, never in a ring', () => {
  const undated = [...clips.keys()].filter(i => !clips[i].captured);
  assert.ok(undated.length > 10); assert.equal(layout.unplaced, undated.length); assert.deepEqual([...s.shelf], undated);
  for (const i of undated) {
    assert.equal(s.ringOf[i], -1); assert.equal(s.armOf[i], -1);
    assert.ok(at(i)[1] < -RADIUS, 'under the mouth'); assert.equal(spiralStep(layout, i, 'away'), -1);
  }
  assert.ok(layout.labels.some(l => l.text === `No date · ${undated.length}`));
  assert.ok(!s.rings.some(r => r.day.startsWith('1970')));
});

test('Spiral steps: away and toward keep to the arm, left and right go around the ring', () => {
  for (const from of dated) {
    for (const [direction, older] of [['away', true], ['toward', false]]) {
      const next = spiralStep(layout, from, direction); if (next < 0) continue;
      assert.equal(s.armOf[next], s.armOf[from], `${direction} keeps the arm`);
      assert.ok(older ? s.ringOf[next] > s.ringOf[from] : s.ringOf[next] < s.ringOf[from], `${direction} changes the ring the right way`);
    }
    for (const direction of ['left', 'right']) {
      const next = spiralStep(layout, from, direction); if (next < 0) continue;
      assert.equal(s.ringOf[next], s.ringOf[from], `${direction} keeps the ring`); assert.notEqual(next, from);
    }
  }
  const oldest = s.members.at(-1).flat()[0], newest = s.members[0].flat()[0];
  assert.equal(spiralStep(layout, oldest, 'away'), -1); assert.equal(spiralStep(layout, newest, 'toward'), -1);
  // A ring is walked all the way round: as many rights as it has items comes back to the start.
  const ring = s.members.find(m => m.flat().length >= 4).flat(); let i = ring[0]; const seen = new Set();
  for (let k = 0; k < ring.length; k++) { i = spiralStep(layout, i, 'right'); seen.add(i); }
  assert.equal(i, ring[0]); assert.equal(seen.size, ring.length);
  // Only allowed items are stepped to.
  const from = dated.find(d => spiralStep(layout, d, 'away') >= 0), blocked = spiralStep(layout, from, 'away');
  assert.notEqual(spiralStep(layout, from, 'away', j => j !== blocked), blocked);
});

test('Spiral with no usable facet is one arm, and a facet with too many values is refused as arms', () => {
  const one = arrange(clips, 'spiral'); assert.equal(one.spiral.arms.length, 1); assert.equal(one.spiral.arms[0].count, dated.length);
  const many = clips.map((c, i) => ({ ...c, props: { ...c.props, kind: `k${i % (SPIRAL_MAX_ARMS + 1)}` } }));
  assert.equal(arrange(many, 'spiral', { spiral: { wedge: 'kind' } }).spiral.arms.length, 1);
  const empty = arrange([], 'spiral'); assert.equal(empty.spiral.rings.length, 0);
});
