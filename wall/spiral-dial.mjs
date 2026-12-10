/**
 * The spiral's dial: the same spiral, seen flat.
 *
 * The tunnel cannot show every ring at once: seen from its mouth, near rings
 * cover far ones, and 45 rings of readable cards would need a stage several
 * times the size of the screen. So the overview is a second view of the same
 * layout, drawn without perspective: every item is a dot at its own angle
 * around the tunnel, and its ring sets the radius, the newest at the rim and
 * the oldest toward the centre. Nothing covers anything.
 *
 * It is linked both ways (overview + detail, after Shneiderman's taxonomy and
 * the linked-display tradition; see docs/PRECEDENTS.md). The dial shows where
 * the camera is in time, the selected item, and the items opened so far, in
 * order. A click on a dot flies to that item; a drag travels through time,
 * looking at the tunnel wall under the pointer. Hovering a dot rings the card
 * in the tunnel, and hovering a card rings its dot.
 *
 * The geometry here is pure and tested (tests/spiral-dial.test.mjs); the class
 * draws it on a 2D canvas. No item-derived text is set as HTML.
 */

/** The innermost ring's radius as a fraction of the rim's: the centre stays open, so the oldest ring is still a ring. */
export const DIAL_HOLE = 0.16;
/** How close, in CSS px, the pointer must be to a dot to mean that dot. */
export const DIAL_REACH = 14;

/** Where depth `z` (0 at the mouth, −depth at the oldest ring) falls between the hole and the rim, 0 to 1 of the rim radius. */
export function dialRadius(z, depth) {
  const t = depth > 0 ? Math.min(1, Math.max(0, -z / depth)) : 0;
  return 1 - t * (1 - DIAL_HOLE);
}
/** The inverse: the depth a rim-fraction radius stands for, clamped to the spiral. */
export function dialDepth(r, depth) {
  const t = (1 - Math.min(1, Math.max(DIAL_HOLE, r))) / (1 - DIAL_HOLE);
  return -t * depth;
}
/** A world point's place on a dial of rim radius `rim` centred on (cx, cy). The dial's up is the world's up. */
export function dialPoint(x, y, z, depth, cx, cy, rim) {
  const angle = Math.atan2(y, x), r = dialRadius(z, depth) * rim;
  return [cx + r * Math.cos(angle), cy - r * Math.sin(angle)];
}
/** The dial point's meaning: the depth it stands for, the angle around the tunnel, and whether it is on the dial at all. */
export function dialRead(px, py, depth, cx, cy, rim) {
  const dx = px - cx, dy = cy - py, r = Math.hypot(dx, dy) / rim;
  return { z: dialDepth(r, depth), angle: Math.atan2(dy, dx), inside: r <= 1.06 };
}
/** The index of the dot nearest (px, py) within `reach`, among `allowed` ones; −1 when none is that close. `points` is [x0, y0, x1, y1, …]. */
export function nearestDot(points, px, py, reach = DIAL_REACH, allowed = () => true) {
  let best = -1, bestD = reach * reach;
  for (let i = 0; i < points.length / 2; i++) {
    const d = (points[i * 2] - px) ** 2 + (points[i * 2 + 1] - py) ** 2;
    if (d <= bestD && allowed(i)) { best = i; bestD = d; }
  }
  return best;
}

const INK = '#f3f3f7', LINE = '#697476', GROUND = '#050510', BAND = '#12121f', MARK = '#aaffaa', DIM = '#3d474a';
/**
 * An item's colour, lifted until a 2 px dot of it shows on the dial's ground:
 * the hue is kept and the lightness raised to at least 0.62. Many covers'
 * dominant colour is nearly black, and a dot that cannot be seen maps nothing.
 */
export function dotColour(hex) {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); if (!m) return INK;
  const [r, g, b] = m.slice(1).map(v => parseInt(v, 16) / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, c = max - min;
  if (l >= 0.62) return hex.toLowerCase();
  const sat = c === 0 ? 0 : c / (1 - Math.abs(2 * l - 1));
  let h = c === 0 ? 0 : max === r ? ((g - b) / c) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4; h = (h * 60 + 360) % 360;
  return `hsl(${Math.round(h)} ${Math.round(Math.max(sat, 0.35) * 100)}% 62%)`;
}

export class SpiralDial {
  /**
   * `onChoose(index)`: a dot was clicked. `onScrub(z, angle, done)`: the pointer
   * is travelling the dial (done: it was released, or it clicked empty space).
   * `onHover(index | -1)`: the dot under the pointer changed.
   */
  constructor({ onChoose, onScrub, onHover } = {}) {
    this.callbacks = { onChoose, onScrub, onHover };
    this.node = document.createElement('div'); this.node.className = 'spiral-dial'; this.node.hidden = true;
    this.canvas = document.createElement('canvas'); this.canvas.className = 'spiral-dial-canvas';
    this.canvas.setAttribute('role', 'img');
    this.caption = document.createElement('p'); this.caption.className = 'spiral-dial-caption';
    this.node.append(this.canvas, this.caption);
    this.model = null; this.points = new Float32Array(0); this.size = 0; this.ratio = 1; this.base = null;
    this.hover = -1; this.drag = null; this.last = null;
    this.canvas.addEventListener('pointerdown', e => this.down(e));
    this.canvas.addEventListener('pointermove', e => this.move(e));
    this.canvas.addEventListener('pointerup', e => this.up(e));
    this.canvas.addEventListener('pointercancel', () => { this.drag = null; });
    this.canvas.addEventListener('pointerleave', () => { if (!this.drag) this.setHover(-1); });
  }

  /**
   * Take a spiral layout (or null, to hide). `colours[i]` is a CSS colour or
   * null; `bright(i)` says whether item i is in scope and lit; `describe(i)`
   * returns the caption for item i.
   */
  setModel(model) {
    this.model = model; this.node.hidden = !model; this.base = null; this.hover = -1; this.last = null;
    if (!model) { this.caption.textContent = ''; return; }
    const { spiral, count, noun } = model, arms = spiral.arms.filter(a => a.count).length;
    this.canvas.setAttribute('aria-label', `Map of the spiral, seen flat: ${count} ${noun || 'items'} in ${arms} ${arms === 1 ? 'arm' : 'arms'} and ${spiral.rings.length} rings, the newest at the rim.`);
    this.measure();
  }
  /** Scope or lighting changed: the dots are redrawn, nothing moves. */
  restyle() { this.base = null; }

  get depth() { const rings = this.model?.spiral.rings; return rings?.length ? Math.max(1, -rings[rings.length - 1].z) : 1; }

  measure() {
    const size = this.canvas.clientWidth || 196, ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    if (size === this.size && ratio === this.ratio && this.points.length) return;
    this.size = size; this.ratio = ratio; this.canvas.width = this.canvas.height = Math.round(size * ratio); this.base = null;
    const m = this.model; if (!m) return;
    const c = size / 2, rim = size / 2 - 8, p = m.positions;
    this.points = new Float32Array(m.count * 2);
    for (let i = 0; i < m.count; i++) {
      // An item with no ring (the no-date shelf) has no place in time: it gets no dot.
      if (m.spiral.ringOf[i] < 0) { this.points[i * 2] = this.points[i * 2 + 1] = -1e6; continue; }
      const [x, y] = dialPoint(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], this.depth, c, c, rim);
      this.points[i * 2] = x; this.points[i * 2 + 1] = y;
    }
  }

  /** The dots and the arms' edges: drawn once per layout or scope change, then reused. */
  drawBase() {
    const m = this.model, size = this.size, c = size / 2, rim = size / 2 - 8, depth = this.depth;
    const base = document.createElement('canvas'); base.width = base.height = this.canvas.width;
    const g = base.getContext('2d'); g.scale(this.ratio, this.ratio);
    g.fillStyle = GROUND; g.strokeStyle = LINE; g.lineWidth = 1;
    g.beginPath(); g.arc(c, c, rim + 6, 0, Math.PI * 2); g.fill(); g.stroke();
    // Each arm's leading edge, ring to ring, so an arm reads as a band.
    const { arms, rings } = m.spiral, live = arms.filter(a => a.count).length, span = 2 * Math.PI / arms.length;
    if (live > 1 && rings.length > 1) {
      // Every other arm stands on a slightly lighter band, so neighbours part without a colour of their own.
      const edge = (a, ring) => { const t = Math.PI / 2 - a * span + ring.turn + span / 2, rr = dialRadius(ring.z, depth) * rim; return [c + rr * Math.cos(t), c - rr * Math.sin(t)]; };
      g.fillStyle = BAND;
      for (let a = 0; a < arms.length; a += 2) {
        if (a === arms.length - 1 && arms.length % 2) break;   // an odd count leaves the last arm on the ground, beside the first's band
        g.beginPath(); rings.forEach((ring, r) => { const [x, y] = edge(a, ring); g[r ? 'lineTo' : 'moveTo'](x, y); });
        for (let r = rings.length - 1; r >= 0; r--) { const [x, y] = edge((a + arms.length - 1) % arms.length, rings[r]); g.lineTo(x, y); }
        g.closePath(); g.fill();
      }
      g.strokeStyle = DIM; g.beginPath();
      arms.forEach((arm, a) => rings.forEach((ring, r) => {
        const t = Math.PI / 2 - a * span + ring.turn + span / 2, rr = dialRadius(ring.z, depth) * rim;
        g[r ? 'lineTo' : 'moveTo'](c + rr * Math.cos(t), c - rr * Math.sin(t));
      }));
      g.stroke();
    }
    const dot = Math.max(1, Math.min(3, 52 / Math.sqrt(Math.max(1, m.count))));
    // Out of scope first, so a lit dot is never under a dimmed one.
    for (const pass of [false, true]) for (let i = 0; i < m.count; i++) {
      if (m.bright(i) !== pass || this.points[i * 2] < -1e5) continue;
      g.fillStyle = pass ? dotColour(m.colours[i]) : DIM;
      g.beginPath(); g.arc(this.points[i * 2], this.points[i * 2 + 1], dot, 0, Math.PI * 2); g.fill();
    }
    this.base = base; this.dot = dot;
  }

  /**
   * Draw the dial for the view's current state: `cameraZ` and `look` (the
   * point the camera looks at, world x and y), the `selected` index or −1, the
   * `visited` indices in order, and the index hovered in the tunnel.
   */
  update({ cameraZ = 0, look = [0, 0], selected = -1, visited = [], hovered = -1 } = {}) {
    if (!this.model || this.node.hidden) return;
    this.measure();
    const stamp = `${Math.round(cameraZ)}|${Math.round(look[0])}|${Math.round(look[1])}|${selected}|${visited.join(',')}|${hovered}|${this.hover}|${this.base ? 1 : 0}`;
    if (stamp === this.last) return;
    if (!this.base) this.drawBase();
    this.last = stamp.slice(0, -1) + '1';
    const g = this.canvas.getContext('2d'), size = this.size, c = size / 2, rim = size / 2 - 8, depth = this.depth, P = this.points;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.canvas.width, this.canvas.height); g.drawImage(this.base, 0, 0);
    g.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    // Where the camera is in time: a circle at its depth. Outside the mouth it is the rim.
    const inside = cameraZ < 0, here = dialRadius(Math.min(0, cameraZ), depth) * rim;
    g.strokeStyle = INK; g.lineWidth = inside ? 1.5 : 1; g.beginPath(); g.arc(c, c, here, 0, Math.PI * 2); g.stroke();
    if (inside && Math.hypot(look[0], look[1]) > 40) {
      // And which way it faces around the tunnel: a notch on that circle.
      const t = Math.atan2(look[1], look[0]), x = c + here * Math.cos(t), y = c - here * Math.sin(t);
      g.fillStyle = INK; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill();
    }
    // The items opened so far, joined in the order they were opened.
    const trail = visited.filter(i => i >= 0 && P[i * 2] > -1e5);
    if (trail.length) {
      g.strokeStyle = MARK; g.lineWidth = 1;
      if (trail.length > 1) { g.beginPath(); trail.forEach((i, k) => g[k ? 'lineTo' : 'moveTo'](P[i * 2], P[i * 2 + 1])); g.stroke(); }
      for (const i of trail) { g.beginPath(); g.arc(P[i * 2], P[i * 2 + 1], this.dot + 2.5, 0, Math.PI * 2); g.stroke(); }
    }
    const ring = (i, radius, width) => { if (i < 0 || P[i * 2] < -1e5) return; g.strokeStyle = INK; g.lineWidth = width; g.beginPath(); g.arc(P[i * 2], P[i * 2 + 1], radius, 0, Math.PI * 2); g.stroke(); };
    const pointed = this.hover >= 0 ? this.hover : hovered;
    if (pointed !== selected) ring(pointed, this.dot + 4, 1.5);
    if (selected >= 0 && P[selected * 2] > -1e5) {
      // The selected item: a ring, and its own colour filled large enough to find.
      g.fillStyle = dotColour(this.model.colours[selected]); g.beginPath(); g.arc(P[selected * 2], P[selected * 2 + 1], this.dot + 2, 0, Math.PI * 2); g.fill();
      ring(selected, this.dot + 6, 2);
    }
    this.state = { cameraRadius: here / rim, inside, selected, visited: trail.length, hover: this.hover, hovered, size };
    const told = this.hover >= 0 ? this.hover : hovered >= 0 ? hovered : selected;
    this.caption.textContent = told >= 0 ? this.model.describe(told) : inside ? this.model.describeDepth(cameraZ) : '';
  }

  local(e) { const r = this.canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  read(x, y) { const c = this.size / 2; return dialRead(x, y, this.depth, c, c, this.size / 2 - 8); }
  setHover(i) { if (i === this.hover) return; this.hover = i; this.callbacks.onHover?.(i); }
  down(e) {
    if (!this.model || e.button !== 0) return;
    const [x, y] = this.local(e);
    this.drag = { x, y, moved: false }; this.canvas.setPointerCapture?.(e.pointerId); e.preventDefault();
  }
  move(e) {
    if (!this.model) return;
    const [x, y] = this.local(e);
    if (!this.drag) { this.setHover(nearestDot(this.points, x, y, DIAL_REACH, i => this.model.bright(i))); return; }
    if (!this.drag.moved && Math.hypot(x - this.drag.x, y - this.drag.y) < 4) return;
    this.drag.moved = true; this.setHover(-1);
    const at = this.read(x, y); this.callbacks.onScrub?.(at.z, at.angle, false);
  }
  up(e) {
    const drag = this.drag; this.drag = null; if (!drag || !this.model) return;
    const [x, y] = this.local(e), at = this.read(x, y);
    if (drag.moved) { this.callbacks.onScrub?.(at.z, at.angle, true); return; }
    const hit = nearestDot(this.points, x, y, DIAL_REACH, i => this.model.bright(i));
    if (hit >= 0) this.callbacks.onChoose?.(hit);
    else if (at.inside) this.callbacks.onScrub?.(at.z, at.angle, true);
  }
  /** Item i's dot in client coordinates, for tests and for a caller that wants to point at it. */
  clientPoint(i) { const r = this.canvas.getBoundingClientRect(); return [r.left + this.points[i * 2], r.top + this.points[i * 2 + 1]]; }
  /** The dial's box in the host's coordinates, so labels can keep clear of it. Null when hidden. */
  box(host) {
    if (this.node.hidden) return null;
    const r = this.node.getBoundingClientRect(), h = host.getBoundingClientRect();
    return { x: r.left - h.left + r.width / 2, y: r.top - h.top + r.height / 2, w: r.width / 2, h: r.height / 2 };
  }
}
