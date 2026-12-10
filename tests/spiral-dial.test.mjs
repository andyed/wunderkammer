// The spiral's dial: its geometry (wall/spiral-dial.mjs). The dial in the page,
// linked to the tunnel, is in tests/float-view.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dialRadius, dialDepth, dialPoint, dialRead, nearestDot, dotColour, DIAL_HOLE, DIAL_REACH } from '../wall/spiral-dial.mjs';
import { arrange } from '../wall/float-space.mjs';

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, `${a} vs ${b}`);

test('dial radius: the mouth is the rim, the oldest ring stands at the hole, and depth reads back', () => {
  near(dialRadius(0, 4000), 1); near(dialRadius(-4000, 4000), DIAL_HOLE); near(dialRadius(-2000, 4000), (1 + DIAL_HOLE) / 2);
  near(dialRadius(500, 4000), 1); near(dialRadius(-9000, 4000), DIAL_HOLE);   // clamped outside the spiral
  for (const z of [0, -1, -777, -2500, -4000]) near(dialDepth(dialRadius(z, 4000), 4000), z, 1e-6);
  near(dialDepth(0, 4000), -4000); near(dialDepth(3, 4000), 0);                       // the hole and beyond the rim
  near(dialRadius(-100, 0), 1);                                                        // a spiral of one ring has no depth
});

test('dial points keep the tunnel\'s angles, with up as up, and read back to depth and angle', () => {
  const [cx, cy, rim, depth] = [100, 100, 90, 4000];
  assert.deepEqual(dialPoint(700, 0, 0, depth, cx, cy, rim).map(Math.round), [190, 100], 'right of the tunnel is right of the dial');
  assert.deepEqual(dialPoint(0, 700, 0, depth, cx, cy, rim).map(Math.round), [100, 10], 'the top of the tunnel is the top of the dial');
  for (const [x, y, z] of [[700, 0, 0], [-495, 495, -1300], [10, -700, -3999], [300, 632, -2222]]) {
    const [px, py] = dialPoint(x, y, z, depth, cx, cy, rim), back = dialRead(px, py, depth, cx, cy, rim);
    near(back.z, z, 1e-6); near(back.angle, Math.atan2(y, x), 1e-9); assert.ok(back.inside);
  }
  assert.equal(dialRead(cx + rim * 1.5, cy, depth, cx, cy, rim).inside, false);
});

test('every dated item of a spiral gets its own dot: none shares a place with another ring\'s item', () => {
  const day = i => new Date(Date.UTC(2025, 0, 6) + Math.floor(i / 4) * 864e5).toISOString().slice(0, 10);
  const clips = Array.from({ length: 120 }, (_, i) => ({ title: `Item ${i}`, captured: day(i), props: { medium: ['a', 'b', 'c'][i % 3] } }));
  const layout = arrange(clips, 'spiral', { spiral: { wedge: 'medium' } }), s = layout.spiral, depth = -s.rings.at(-1).z, p = layout.positions;
  const radii = s.rings.map(r => dialRadius(r.z, depth));
  for (let r = 1; r < radii.length; r++) assert.ok(radii[r] < radii[r - 1], 'older rings stand nearer the centre');
  const dots = clips.map((_, i) => dialPoint(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], depth, 98, 98, 90));
  const seen = new Set(dots.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`));
  assert.equal(seen.size, clips.length, 'no two items on one spot');
});

test('nearest dot: within reach only, the closest, and only an allowed one', () => {
  const points = Float32Array.from([10, 10, 30, 10, 31, 12, 200, 200]);
  assert.equal(nearestDot(points, 11, 11), 0);
  assert.equal(nearestDot(points, 30.6, 11.5), 2);
  assert.equal(nearestDot(points, 30.6, 11.5, DIAL_REACH, i => i !== 2), 1, 'a dimmed dot is passed over for the next');
  assert.equal(nearestDot(points, 100, 100), -1, 'nothing within reach');
  assert.equal(nearestDot(points, 10, 10 + DIAL_REACH + 0.5, DIAL_REACH, i => i === 0), -1, 'just out of reach');
});

test('a dot\'s colour keeps its hue and is light enough to see on the dial\'s ground', () => {
  const lightness = css => { const m = /hsl\(\d+ \d+% (\d+)%\)/.exec(css); if (m) return +m[1] / 100; const [r, g, b] = [1, 3, 5].map(k => parseInt(css.slice(k, k + 2), 16) / 255); return (Math.max(r, g, b) + Math.min(r, g, b)) / 2; };
  for (const hex of ['#0a0a10', '#1f1a53', '#63499c', '#3e2a6e', '#000000', '#7f0000']) assert.ok(lightness(dotColour(hex)) >= 0.62, `${hex} → ${dotColour(hex)}`);
  assert.equal(dotColour('#c896d1'), '#c896d1', 'a light colour is kept as it is');
  assert.match(dotColour('#1f1a53'), /^hsl\(245 /, 'the hue survives');
  assert.equal(dotColour(null), '#f3f3f7'); assert.equal(dotColour('purple'), '#f3f3f7');
});
