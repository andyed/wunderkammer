// The spiral: arms by one facet, rings by capture day (wall/float-space.mjs, "Spiral").
// Pure layout and stepping here; the view's return from an opened item is in
// tests/float-view.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrange, spiralStep, spiralTime, calendarDay, isOrdered, ARRANGEMENTS, RADIUS, SPIRAL_MAX_ARMS } from '../wall/float-space.mjs';

const KINDS = ['print', 'slide', 'negative'];
// 20 days, some shared, with a 40-day break in the middle; every seventh item has no date.
const day = i => new Date(Date.UTC(2025, 0, 6) + (Math.floor(i / 5) + (i >= 50 ? 40 : 0)) * 864e5).toISOString().slice(0, 10);
const clips = Array.from({ length: 100 }, (_, i) => ({ title: `Item ${i}`, ...(i % 7 === 6 ? {} : { captured: `${day(i)}T10:00:00` }), props: { medium: KINDS[i % 3], dims: '1600x900' } }));
const layout = arrange(clips, 'spiral', { spiral: { wedge: 'medium' } }), s = layout.spiral;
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
    assert.equal(ring.day, calendarDay(clips[i])); assert.equal(s.arms[s.armOf[i]].value, clips[i].props.medium);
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
  const many = clips.map((c, i) => ({ ...c, props: { ...c.props, medium: `k${i % (SPIRAL_MAX_ARMS + 1)}` } }));
  assert.equal(arrange(many, 'spiral', { spiral: { wedge: 'medium' } }).spiral.arms.length, 1);
  const empty = arrange([], 'spiral'); assert.equal(empty.spiral.rings.length, 0);
});

test('Spiral takes the finest time the collection carries: days, else years, else decades', () => {
  const album = (i, props) => ({ title: `Album ${i}`, props: { medium: KINDS[i % 3], ...props } });
  // Years: one ring per year, a decade's name at its newest ring, a longer break a longer step.
  const years = [1968, 1969, 1970, 1971, 1994, 1994, 2001].map((y, i) => album(i, { year: String(y), decade: `${Math.floor(y / 10)}0s` })).concat(album(7, { decade: '1980s' }));
  let l = arrange(years, 'spiral', { spiral: { wedge: 'medium' } });
  assert.equal(l.spiral.unit, 'year'); assert.deepEqual(l.spiral.rings.map(r => r.day), ['2001', '1994', '1971', '1970', '1969', '1968']);
  assert.deepEqual([...l.spiral.shelf], [7], 'an item with only a coarser time goes to the shelf: a ring means one span');
  assert.deepEqual(l.labels.filter(x => x.kind === 'tick').map(x => x.text), ['2000s', '1990s', '1970s', '1960s']);
  const gaps = l.spiral.rings.slice(1).map((r, k) => l.spiral.rings[k].z - r.z); assert.ok(gaps[1] > gaps[2] * 1.5, 'the 23 years between 1971 and 1994');
  // Decades alone.
  l = arrange([album(0, { decade: '1990s' }), album(1, { decade: '1990' }), album(2, { decade: '1960s' }), album(3, {})], 'spiral');
  assert.equal(l.spiral.unit, 'decade'); assert.deepEqual(l.spiral.rings.map(r => r.day), ['1990s', '1960s']); assert.equal(l.unplaced, 1);
  // A capture day anywhere makes days the unit.
  assert.equal(spiralTime([album(0, { year: '1994' }), { captured: '2025-01-06', props: {} }]).unit, 'day');
  // No time at all: everything stands on the shelf, and nothing is invented.
  l = arrange([album(0, {}), album(1, { year: 'unknown' })], 'spiral');
  assert.equal(spiralTime([album(0, {})]), null); assert.equal(l.spiral.rings.length, 0); assert.equal(l.unplaced, 2); assert.equal(l.spiral.unit, null);
});
