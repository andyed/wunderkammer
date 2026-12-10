#!/usr/bin/env node
// Prove safety checks fail with the protections removed, in disposable copies.
import { cp, mkdtemp, readFile, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const cases = [
  {
    name: 'demo Labs rebuild guard removed', file: 'scripts/build-demo.mjs',
    from: 'assertDemoAnalytics(analyticsSource);', to: '',
    test: 'tests/demo-bundle.test.mjs', pattern: 'old analytics route is rejected before output is cleared',
  },
  {
    name: 'demo analytics sends the search text', file: 'scripts/demo-analytics.js',
    from: "['searched', { query_length: next.query.length, results }]",
    to: "['searched', { query_length: next.query.length, query: next.query, results }]",
    test: 'tests/demo-analytics.test.mjs', pattern: 'search events send the query length, never its text',
  },
  {
    name: 'demo analytics sends a custom collection\'s item keys', file: 'scripts/demo-analytics.js',
    from: "{ item: bundled ? next.focus : null, results }", to: "{ item: next.focus, results }",
    test: 'tests/demo-analytics.test.mjs', pattern: 'a custom collection\'s item keys and attribute names never leave the page',
  },
  {
    name: 'demo analytics reports from any host', file: 'scripts/demo-analytics.js',
    from: "if (env !== 'production') return off('not the demo host');", to: '',
    test: 'tests/demo-analytics.test.mjs', pattern: 'the gate reports only from the demo host',
  },
  {
    name: 'facet availability incorrectly keeps its own restriction', file: 'wall/facet-model.mjs',
    from: 'failed.length === 0 || failed.length === 1 && failed[0] === key',
    to: 'failed.length === 0',
    test: 'tests/facet-model.test.mjs', pattern: 'contextual availability omits only its own facet',
  },
  {
    name: 'facet local search loses active values outside its result', file: 'wall/facet-model.mjs',
    from: 'for (const row of facet.values) if (row.active) visible.add(row.value);', to: '',
    test: 'tests/facet-model.test.mjs', pattern: 'stable ordering and local value search retain active tail values',
  },
  {
    name: 'attribute sort lost from permalink', file: 'wall/wall.mjs',
    from: 'sort: { ...state.sort }', to: "sort: { key: 'none', direction: 'asc' }",
    test: 'tests/attribute-view.test.mjs', pattern: 'sort reverses within groups',
  },
  {
    name: 'attribute hover commits a pin', file: 'wall/attribute-brush.mjs',
    from: 'const preview = (key, value = null) => show(key, value);',
    to: 'const preview = (key, value = null) => { setPinned(key); show(key, value); };',
    test: 'tests/attribute-view.test.mjs', pattern: 'attribute hover previews preserve',
  },
  {
    name: 'attribute chip under a parked pointer replaces the pin', file: 'wall/attribute-brush.mjs',
    from: 'binding.awaitingMove = true;', to: 'previewSelf();',
    test: 'tests/facet-view.test.mjs', pattern: 'changing a facet-local query removes stale value preview',
  },
  {
    name: 'responsive cover ignores transformed screen size', file: 'wall/wall.mjs',
    from: 'img.sizes = sizes;', to: 'img.sizes = \"100vw\";',
    test: 'tests/flat-wall.test.mjs', pattern: 'responsive cover images use screen size',
  },
  {
    name: 'permalink camera silently replaced by Fit', file: 'wall/viewport.mjs',
    from: 'restore(view) {', to: 'restore(view) { this.fit(); return;',
    test: 'tests/permalinks.test.mjs', pattern: 'address bar round-trips filters',
  },
  {
    name: 'permalink reference content silently replaced', file: 'lib/permalinks.mjs',
    from: 'return send(res, 200, validateView(JSON.parse(body)));',
    to: "return send(res, 200, { ...validateView(JSON.parse(body)), scope: { query: '', facets: [], branches: null } });",
    test: 'tests/permalinks.test.mjs', pattern: 'view codec validates versions',
  },
  {
    name: 'cluster union silently becomes intersection', file: 'wall/context-clusters.mjs',
    from: 'new Set(branches.flatMap(branch => branch.keys))',
    to: 'new Set(branches[0]?.keys.filter(key => branches.every(branch => branch.keys.includes(key))))',
    test: 'tests/context-clusters.test.mjs', pattern: 'cluster scope switches or unions exact members',
  },
  {
    name: 'Shift-click replaces instead of adding', file: 'wall/wall.mjs',
    from: 'selectCluster(cluster, e.shiftKey)', to: 'selectCluster(cluster, false)',
    test: 'tests/flat-wall.test.mjs', pattern: 'cluster suggestions switch scope',
  },
  {
    name: 'edge drag silently stays bounded', file: 'wall/viewport.mjs',
    from: "zoom: drag && this.panMode === 'edge'", to: 'zoom: false',
    test: 'tests/flat-wall.test.mjs', pattern: 'edge-pan prototype enlarges rendered tiles',
  },
  {
    name: 'revealed tile keeps a stale caption tier', file: 'wall/wall.mjs',
    from: 'if (visible && tileEls === state.tileEls && !(travelling && p.shown)) applyCaptionTier(node, tier);', to: '',
    test: 'tests/flat-wall.test.mjs', pattern: 'a landed zoom restyles only on-screen captions',
  },
  {
    name: 'zoom landing sweeps every caption', file: 'wall/wall.mjs',
    from: 'if (state.positions.get(id)?.shown) applyCaptionTier(node);', to: 'if (state.positions.get(id)) applyCaptionTier(node);',
    test: 'tests/flat-wall.test.mjs', pattern: 'a landed zoom restyles only on-screen captions',
  },
  {
    name: 'pinch loads images mid-gesture', file: 'wall/wall.mjs',
    from: 'const zooming = viewport.zooming;', to: 'const zooming = false;',
    test: 'tests/flat-wall.test.mjs', pattern: 'a pinch defers caption tiers',
  },
  {
    name: 'fixed-width detail pane', file: 'wall/wall.css',
    from: 'width: var(--detail-size);', to: 'width: 380px;',
    test: 'tests/flat-wall.test.mjs', pattern: 'detail scales and resizes over a stable collection',
  },
  {
    name: 'spatial fixed camera framing', file: 'wall/spatial/spatial-view.mjs',
    from: 'position: [centre.x, centre.y, z], target: [centre.x, centre.y, 0]',
    to: 'position: [0, 820, 3000], target: [0, 0, 0]',
    test: 'tests/spatial-view.test.mjs', pattern: 'spatial overview fills the pane',
  },
  {
    name: 'spatial autonomous camera movement', file: 'wall/spatial/spatial-view.mjs',
    from: 'this.camera.position.copy(this.basePos);',
    to: 'this.basePos.x += 0.2; this.camera.position.copy(this.basePos);',
    test: 'tests/spatial-view.test.mjs', pattern: 'spatial overview fills the pane',
  },
  {
    name: 'an open stack leaves the other stacks drawn under it', file: 'wall/spatial/spatial-view.mjs',
    from: '    this._spreadMembers = new Set(pile.indices);\n    this._applyVisibility();',
    to: '    this._spreadMembers = new Set(pile.indices);',
    test: 'tests/spatial-view.test.mjs', pattern: 'an open stack hides the other stacks',
  },
  {
    name: 'an open stack far from the camera falls back to far tiles', file: 'wall/spatial/spatial-view.mjs',
    from: 'Math.max(this._nearReach, longest * focal / FAR_TILE_PX)', to: 'this._nearReach',
    test: 'tests/spatial-view.test.mjs', pattern: 'a big stack opened from far back',
  },
  {
    name: 'a sheet-covered near tile stays the bare cell beside labelled pool cards', file: 'wall/spatial/spatial-view.mjs',
    from: "(!sprite || this._cardCovered.has(i))", to: '!sprite',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a sheet-covered near tile is drawn from its card',
  },
  {
    name: 'a sheet-covered card is captured before its cover is in', file: 'wall/spatial/spatial-view.mjs',
    from: "      if (!img?.complete || !img.naturalWidth) continue;\n      this._cardCovered.add(i);",
    to: "      this._cardCovered.add(i);",
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a sheet-covered near tile is drawn from its card',
  },
  // Semantic zoom for title bands (SpatialView._labelPass): MUTATION_FILTER='label cutoff'
  {
    name: 'label cutoff: a title too small to read keeps its band', file: 'wall/spatial/spatial-view.mjs',
    from: "const decide = (was, px) => (px >= LABEL_MIN_TITLE_PX * (was ? LABEL_KEEP : 1) ? 1 : 0);",
    to: 'const decide = () => 1;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a tile too small to read its title',
  },
  {
    name: 'label cutoff: a tile that crossed the label cutoff is not redrawn', file: 'wall/spatial/spatial-view.mjs',
    from: "      this._labelled[i] = on;\n      this._relabel.add(i);", to: '      this._labelled[i] = on;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a tile too small to read its title',
  },
  {
    name: 'label cutoff: a pool card keeps its band when the tiles around it drop theirs', file: 'wall/spatial/spatial-view.mjs',
    from: "entry.el?.classList.toggle('sp-small', !this._labelled[i])", to: "entry.el?.classList.toggle('sp-small', false)",
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a tile too small to read its title',
  },
  {
    name: 'label cutoff: an open stack labels its larger rows and not the rest', file: 'wall/spatial/spatial-view.mjs',
    from: '      for (const i of open) if (i < n) set(i, on);',
    to: '      for (const i of open) if (i < n) set(i, decide(this._labelled[i], titlePx(i)));',
    test: 'tests/spatial-view.test.mjs', pattern: 'an open stack answers once for its labels',
  },
  {
    name: 'proxy hands the wall an SVG that taints its tile atlas', file: 'lib/proxy-image.mjs',
    from: "return 'SVG with foreignObject taints a canvas';", to: 'return null;',
    test: 'tests/proxy-image.test.mjs', pattern: 'an SVG with a foreignObject is refused',
  },
  {
    name: 'restless: a card repainting before its cover\'s load event answers find', file: 'wall/spatial/spatial-view.mjs',
    from: "return !!img && !!img.getAttribute('src') && this._coverSeen.get(i) !== img.src;", to: 'return !!img && !img.complete;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'after its cover completes and before its load event',
  },
  // A cover that taints a canvas (an SVG with a foreignObject): MUTATION_FILTER='taint:'
  {
    name: 'taint: the atlas draws an image that taints it', file: 'wall/spatial/lib/atlas.js',
    from: '    if (taintsCanvas(image)) return false;\n', to: '',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'without drawable cards the tainting cover fails its own tiles',
  },
  {
    name: 'taint: one tainting image poisons the check for every image after it', file: 'wall/spatial/lib/atlas.js',
    from: "    clean = false;\n    probe = null;", to: '    clean = false;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'without drawable cards the tainting cover fails its own tiles',
  },
  {
    name: 'taint: a refused draw leaves its tile holding a slot', file: 'wall/spatial/lib/atlas.js',
    from: 'if (!atlas.draw(slot, img)) this._failJob({ index, tier, slot });\n        else if (this.onTileReady)', to: 'if (atlas.draw(slot, img) && this.onTileReady)',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'without drawable cards the tainting cover fails its own tiles',
  },
  {
    name: 'taint: a tainting cover below the label cutoff is a hole, not its card', file: 'wall/spatial/spatial-view.mjs',
    from: '        if (img && taintsCanvas(img)) return this._capture(i);\n', to: '',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a local cover that taints a canvas leaves both atlases usable',
  },
  // Animated covers and find (SpatialView._answering): MUTATION_FILTER='restless:'
  {
    name: 'restless: a card that repaints by itself is read as a find match', file: 'wall/spatial/spatial-view.mjs',
    from: 'const indices = whole ? painted : this._answering(painted, now);', to: 'const indices = painted;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a card that keeps repainting by itself is set aside',
  },
  {
    name: 'restless: a loading wall repainting together marks every card restless', file: 'wall/spatial/spatial-view.mjs',
    from: 'const counted = !this._capturing && painted.length <= RESTLESS_SET;', to: 'const counted = !this._capturing;',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'the browser repainting many cards together',
  },
  {
    name: 'restless: a card answers find while its cover is still loading', file: 'wall/spatial/spatial-view.mjs',
    from: 'if (this._coverPending(i)) continue;', to: '',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a still cover that arrives late is not a find',
  },
  {
    name: 'restless: a card repainting after our own capture is read as a find', file: 'wall/spatial/spatial-view.mjs',
    from: 'if (now - (this._capturedAt.get(i) ?? -Infinity) < CAPTURE_ECHO_MS) continue;', to: '',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'a card repainting just after we captured it',
  },
  {
    name: 'restless: an animated cover that lands after arming answers find', file: 'wall/spatial/spatial-view.mjs',
    from: 'if (!this._restless.has(i)) this._trial.set(i, performance.now() + RESTLESS_GAP_MS);', to: '',
    test: 'tests/spatial-drawable.test.mjs', pattern: 'an animated cover that arrives after find is armed',
  },
  {
    name: 'closing a stack leaves the other stacks hidden', file: 'wall/spatial/spatial-view.mjs',
    from: 'if (wasOpen) this._applyVisibility();', to: '',
    test: 'tests/spatial-view.test.mjs', pattern: 'an open stack hides the other stacks',
  },
  {
    name: 'an open stack shows items that are out of scope', file: 'wall/spatial/spatial-view.mjs',
    from: '(!scope || scope.has(i)) && (!open || open.has(i))', to: 'open ? open.has(i) : (!scope || scope.has(i))',
    test: 'tests/spatial-view.test.mjs', pattern: 'an open stack hides the other stacks',
  },
  {
    name: 'fixed-width overview collapse', file: 'wall/wall.mjs',
    // Anchored on the main layout call: the same option now also appears earlier,
    // in the background plane's layout, which this test does not measure.
    from: '// The similarity map places the corpus once; a filter hides, never re-projects.\n    viewportAspect: state.renderAspect',
    to: '// The similarity map places the corpus once; a filter hides, never re-projects.\n    wallWidth: 2500',
    test: 'tests/flat-wall.test.mjs', pattern: 'rendered overview fills available space',
  },
  {
    name: 'collapsed tag occurrences', file: 'wall/wall.mjs',
    from: "const key = JSON.stringify([t.group ?? '', clip.id]);", to: 'const key = clip.id;',
    test: 'tests/flat-wall.test.mjs', pattern: 'every tag occurrence renders',
  },
  {
    name: 'duplicate-capture guard', file: 'lib/capture-store.mjs',
    from: 'export async function findExistingClip(clipsDir, url) {',
    to: 'export async function findExistingClip(clipsDir, url) { return null;',
    test: 'tests/capture.test.mjs', pattern: 're-clipping preserves edited research',
  },
  {
    name: 'atomic no-replace note publication', file: 'lib/capture-store.mjs',
    from: 'await link(tmp, file);', to: 'await writeFile(file, bytes);',
    test: 'tests/capture.test.mjs', pattern: 'concurrent file creation publishes one complete winner',
  },
  {
    name: 'quoted-string preservation', file: 'lib/frontmatter.mjs',
    from: 'return JSON.stringify(s);', to: 'return s;',
    test: 'tests/capture.test.mjs', pattern: 'capture frontmatter preserves ordinary strings',
  },
  {
    name: 'concurrent view-state writes', file: 'lib/view-state.mjs',
    change: (source) => source
      .replace('${file}.${process.pid}.${randomUUID()}.tmp', '${file}.${process.pid}.tmp')
      .replace('const saved = pending.then(() => replace(body));', 'const saved = replace(body);'),
    test: 'tests/view-state.test.mjs', pattern: 'twelve simultaneous HTTP saves',
  },
  {
    name: 'similarity spacing pass skipped', file: 'wall/similarity-layout.mjs',
    from: 'if (!free(r)) {', to: 'if (false) {',
    test: 'tests/similarity-layout.test.mjs', pattern: 'similarity map has no overlapping tiles',
  },
  {
    name: 'similarity filter re-projects survivors', file: 'wall/similarity-layout.mjs',
    from: 'let u = placeUniverse(o.universe || clips, o, justify);', to: 'let u = placeUniverse(clips, o, justify);',
    test: 'tests/similarity-layout.test.mjs', pattern: 'a filter hides tiles in place',
  },
  {
    name: 'similarity spread ignores the screen-size band', file: 'wall/spatial/spatial-view.mjs',
    from: ': spreadScale(natural);', to: ': 1;',
    test: 'tests/spatial-view.test.mjs', pattern: 'similarity map spreads on zoom',
  },
  {
    name: 'similarity grid re-packs survivors', file: 'wall/similarity-layout.mjs',
    from: 'x: clip.projection.col * (cw + o.gap) + (cw - w) / 2, y: clip.projection.row * (ch + o.gap) + (ch - h) / 2',
    to: 'x: (tiles.length % 30) * (cw + o.gap) + (cw - w) / 2, y: Math.floor(tiles.length / 30) * (ch + o.gap) + (ch - h) / 2',
    test: 'tests/similarity-layout.test.mjs', pattern: 'a filter leaves holes',
  },
  {
    name: 'spatial cache identity', file: 'wall/spatial/spatial-view.mjs',
    from: 'if (replace) this._replaceField();', to: 'if (false) this._replaceField();',
    test: 'tests/spatial-view.test.mjs', pattern: 'GPU pixels refresh after an index is reused',
  },
  {
    name: 'zoom detail is on again without being asked for', file: 'wall/wall.mjs',
    from: "searchParams.get('zoomdetail') === 'on';", to: "searchParams.get('zoomdetail') !== 'off';",
    test: 'tests/zoom-detail.test.mjs', pattern: 'by default, zooming into a cover opens nothing',
  },
  {
    name: 'zoom detail never opens on zoom-in', file: 'wall/zoom-detail.mjs',
    from: 'export const ZOOM_DETAIL_OPEN = 0.5;', to: 'export const ZOOM_DETAIL_OPEN = 5;',
    test: 'tests/zoom-detail.test.mjs', pattern: 'zooming into a cover shows its details',
  },
  {
    name: 'zoom detail commits a selection', file: 'wall/wall.mjs',
    from: 'if (clip) showZoomPreview(clip);', to: 'if (clip) openDetail(clip);',
    test: 'tests/zoom-detail.test.mjs', pattern: 'zooming into a cover shows its details',
  },
  {
    name: 'zoom detail ignores the pane when choosing the centre', file: 'wall/wall.mjs',
    from: 'rail: stage.right - (window.innerWidth - el.detail.offsetWidth),', to: 'rail: 0,',
    test: 'tests/zoom-detail.test.mjs', pattern: 'zooming into a cover shows its details',
  },
  {
    name: 'zoom detail survives zooming out', file: 'wall/wall.mjs',
    from: 'if (!pick) { zoomDismissed = null; if (previewByZoom) endPreview(); return; }',
    to: 'if (!pick) { zoomDismissed = null; return; }',
    test: 'tests/zoom-detail.test.mjs', pattern: 'zooming back out hides the details',
  },
  {
    name: 'zoom detail closes at the open threshold', file: 'wall/zoom-detail.mjs',
    from: 'export const ZOOM_DETAIL_CLOSE = 0.4;', to: 'export const ZOOM_DETAIL_CLOSE = 0.5;',
    test: 'tests/zoom-detail.test.mjs', pattern: 'no flapping near the threshold',
  },
  {
    name: 'zoom detail decided mid-gesture', file: 'wall/wall.mjs',
    from: 'const wait = Math.max(0, viewport.settlesAt - performance.now()) + ZOOM_DETAIL_QUIET;', to: 'const wait = 0;',
    test: 'tests/zoom-detail.test.mjs', pattern: 'no flapping near the threshold',
  },
  {
    name: 'Escape on a zoom preview is undone by the next landing', file: 'wall/wall.mjs',
    from: 'if (state.preview) { dismissZoomPreview(); endPreview(); }', to: 'if (state.preview) { endPreview(); }',
    test: 'tests/zoom-detail.test.mjs', pattern: 'Escape puts a zoom preview away',
  },
  {
    name: 'collection accepts any link scheme', file: 'wall/collection.mjs',
    from: "if (!['http:', 'https:'].includes(url.protocol)) { problem(path, 'must be an http(s) URL'); return null; }", to: '',
    test: 'tests/collection.test.mjs', pattern: 'link schemes are http',
  },
  {
    name: 'collection media resolve against the page instead of the document', file: 'wall/collection-source.mjs',
    from: 'validateCollection(input, { baseUrl })', to: 'validateCollection(input, { baseUrl: null })',
    test: 'tests/collection-view.test.mjs', pattern: 'boots the wall from one document',
  },
  {
    name: 'collection 3D view still routes covers through the instance proxy', file: 'wall/wall.mjs',
    from: 'if (collection) setProxyAvailable(false);', to: '',
    test: 'tests/collection-view.test.mjs', pattern: 'loads remote covers directly with CORS',
  },
  {
    name: 'collection problem text reaches any embedder', file: 'wall/wall.mjs',
    from: 'message: collection === FROM_PARENT', to: 'message: true',
    test: 'tests/collection-view.test.mjs', pattern: 'tells its parent only that loading failed',
  },
  {
    name: 'collection loader skips validation', file: 'wall/collection-source.mjs',
    from: 'const { collection, warnings } = validateCollection(input, { baseUrl });',
    to: 'const { collection, warnings } = { collection: { ...input, facets: {}, ui: input.ui || {} }, warnings: [] };',
    test: 'tests/collection-view.test.mjs', pattern: 'an invalid collection shows every problem',
  },
  {
    name: 'observation figures use the wrong denominator', file: 'wall/observations.mjs',
    from: 'denominator: denominators.get(c.cohort), share: c.share });', to: 'denominator: model.uniqueCount, share: c.share });',
    test: 'tests/observations.test.mjs', pattern: 'figures beside an observation equal',
  },
  {
    name: 'wall page loads its assets by root path', file: 'index.html',
    from: '<script type="module" src="wall/wall.mjs"></script>', to: '<script type="module" src="/wall/wall.mjs"></script>',
    test: 'tests/cdn-subpath.test.mjs', pattern: 'the wall boots from a CDN sub-path',
  },
  {
    name: 'mount() defaults to a directory URL a CDN does not serve as the page', file: 'wall/embed.mjs',
    from: "new URL('../index.html', import.meta.url)", to: "new URL('../', import.meta.url)",
    test: 'tests/cdn-subpath.test.mjs', pattern: 'from a CDN finds the wall page',
  },
  {
    name: 'npm package leaves out the wall page', file: 'package.json',
    from: '    "index.html",\n', to: '',
    test: 'tests/cdn-subpath.test.mjs', pattern: 'the published package includes the wall page',
  },
  {
    name: 'comparison page links back to the package folder', file: 'wall/comparison-app.mjs',
    from: "const wall=new URL('../index.html',location.href);", to: "const wall=new URL('../',location.href);",
    test: 'tests/cdn-subpath.test.mjs', pattern: 'the comparison page links back to the wall page',
  },
  {
    name: 'observation selection falls back to the plain evidence', file: 'wall/comparison-app.mjs',
    from: 'evidence=cited?observationEvidence(model,cited):selectEvidence(model,state.selection);', to: 'evidence=selectEvidence(model,state.selection);',
    test: 'tests/comparison-view.test.mjs', pattern: 'selecting an observation shows exactly the union',
  },
  {
    name: 'observation text rendered as markup', file: 'wall/comparison-app.mjs',
    from: 'text.textContent=o.text;', to: 'text.innerHTML=o.text;',
    test: 'tests/comparison-view.test.mjs', pattern: 'authored observation text is shown as text',
  },
  {
    name: 'observations never go stale', file: 'wall/comparison-app.mjs',
    from: 'function observationsStale(){return !!state.observations && canonical(state.observations.comparison)!==canonical(state.spec);}',
    to: 'function observationsStale(){return false;}',
    test: 'tests/comparison-view.test.mjs', pattern: 'observations go stale when the comparison changes',
  },
  {
    name: 'observation selection ignored by the album walls', file: 'wall/album-walls.mjs',
    change: source => source.replace(/if \(pick\?\.observation\) \{[^\n]*\}\n/, 'if (pick?.observation) return null;\n'),
    test: 'tests/comparison-view.test.mjs', pattern: 'album walls highlight exactly the places',
  },
  {
    name: 'export highlight ignores the pinned value', file: 'wall/wall.mjs',
    from: 'state.filtered.filter(clip => matchesFacet(clip, key, new Set([String(value)])))', to: 'state.filtered.filter(() => true)',
    test: 'tests/collection-view.test.mjs', pattern: 'reports scope, highlight, focus',
  },
  {
    name: 'compare collection is ignored for the server', file: 'wall/comparison-app.mjs',
    from: '  if(collection){const loaded=await loadCollection(collection);', to: '  if(false){const loaded=await loadCollection(collection);',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html runs a collection, its comparison',
  },
  {
    name: 'compare collection dropped from comparison links', file: 'wall/comparison-app.mjs',
    from: 'function withCollection(url){if(collection)url.searchParams.set', to: 'function withCollection(url){if(false)url.searchParams.set',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html runs a collection, its comparison',
  },
  {
    name: 'compare collection thumbnails limited to the same origin', file: 'wall/comparison-app.mjs',
    from: "    if(collection)return u.protocol==='data:'", to: "    if(false)return u.protocol==='data:'",
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html shows remote CORS covers',
  },
  {
    name: 'compare collection walls still use the instance proxy', file: 'wall/comparison-app.mjs',
    from: 'if (collection) setProxyAvailable(false);', to: '',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html shows remote CORS covers',
  },
  // The flat wall's cached overview picture during a zoom-out: MUTATION_FILTER=zoom-out
  {
    name: 'zoom-out painted tiles hide their hit targets', file: 'wall/overview-surface.css',
    from: '.tile.overview-painted > img { visibility: hidden; }', to: '.tile.overview-painted { visibility: hidden; }',
    test: 'tests/smooth-overview.test.mjs', pattern: 'zoom-out exposes decoded DOM at cached-picture edges',
  },
  {
    name: 'zoom-out repaints instead of showing decoded DOM at picture edges', file: 'wall/overview-surface.mjs',
    from: 'if (!covered && !(tile.image?.complete && tile.image.naturalWidth > 0) && !this.sheets?.slot(tile.source)) return false;',
    to: 'if (!covered) return false;',
    test: 'tests/smooth-overview.test.mjs', pattern: 'zoom-out exposes decoded DOM at cached-picture edges',
  },
  {
    name: 'zoom-out keeps exposed tiles hidden under a blank picture edge', file: 'wall/overview-surface.mjs',
    from: "else { this.painted.delete(node); node.classList.remove('overview-painted'); }", to: 'else {}',
    test: 'tests/smooth-overview.test.mjs', pattern: 'zoom-out exposes decoded DOM at cached-picture edges',
  },
  // Sprite sheets (docs/CONTRACT.md, "Sprite sheets"): MUTATION_FILTER=sprite
  {
    name: 'sprite cells accepted outside their sheet', file: 'wall/collection.mjs',
    from: 'if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > sheet.width || y + h > sheet.height) {', to: 'if (false) {',
    test: 'tests/collection.test.mjs', pattern: 'every sheet cell is checked against the sheet',
  },
  {
    name: 'sprite sheet sources skip the image scheme rule', file: 'wall/collection.mjs',
    from: 'const src = image(sheet.src, `${p}.src`);', to: 'const src = sheet.src;',
    test: 'tests/collection.test.mjs', pattern: 'sheet sources follow the image scheme rule',
  },
  {
    name: 'sprite sheets dropped by the collection loader', file: 'wall/collection-source.mjs',
    from: 'return { data: { clips, corpus, facets, ui, ...(sheets ? { sheets } : {}),', to: 'return { data: { clips, corpus, facets, ui,',
    test: 'tests/collection-view.test.mjs', pattern: 'shows them on the wall and in the detail pane',
  },
  {
    name: 'sprite tiles never get their cell', file: 'wall/wall.mjs',
    from: 'if (spriteCovers.serves(p.clip, devicePx(Math.max(p.w, p.h) * viewport.scale))) { revealSprite(node, id, p, positions); continue; }', to: '',
    test: 'tests/collection-view.test.mjs', pattern: 'shows them on the wall and in the detail pane',
  },
  {
    name: 'sprite detail pane shows no cover', file: 'wall/wall.mjs',
    from: 'const sprite = !clip.detailCover && spriteCovers.has(clip);', to: 'const sprite = false;',
    test: 'tests/collection-view.test.mjs', pattern: 'shows them on the wall and in the detail pane',
  },
  {
    name: 'sprite crops read the wrong cell', file: 'wall/sprite-covers.mjs',
    from: 'drawImage(image, cell.x, cell.y, cell.w, cell.h, 0, 0, cell.w, cell.h);\n      let blob',
    to: 'drawImage(image, 0, 0, cell.w, cell.h, 0, 0, cell.w, cell.h);\n      let blob',
    test: 'tests/sprite-covers.test.mjs', pattern: 'cropped from its own rectangle',
  },
  {
    name: 'sprite overview keys miss cells-only clips', file: 'wall/overview-surface.mjs',
    from: 'if (Array.isArray(clip.sheetSlots) && clip.sheetSlots.length) return spriteSource(clip);', to: '',
    test: 'tests/sprite-covers.test.mjs', pattern: 'the overview keys a cells-only clip by identity',
  },
  {
    name: 'sprite 3D atlas ignores cells', file: 'wall/spatial/spatial-view.mjs',
    from: "return spriteCovers.has(clips[i]) && spriteCovers.serves(clips[i], 64)\n            ? spriteCovers.source(clips[i], 64) ?? RETRY : null;", to: 'return null;',
    test: 'tests/collection-view.test.mjs', pattern: 'the 3D view draws sprite-sheet cells',
  },
  {
    name: 'sprite album walls ignore cells', file: 'wall/album-walls.mjs',
    from: 'const coverSource = (clip, cell) => spriteCovers.has(clip) ? spriteSource(clip) : fileSource(clip, cell);', to: 'const coverSource = (clip, cell) => fileSource(clip, cell);',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html shows sprite-sheet cells',
  },
  {
    name: 'sprite evidence thumbnails ignore cells', file: 'wall/comparison-app.mjs',
    from: 'const sprite=spriteCovers.has(clip),src=safeMedia(', to: 'const sprite=false,src=safeMedia(',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html shows sprite-sheet cells',
  },
  {
    name: 'sprite failed page keeps its cells, so nothing falls back', file: 'wall/sprite-covers.mjs',
    from: "const ok = cell => this.pages[cell.page].state !== 'failed';", to: 'const ok = () => true;',
    test: 'tests/collection-view.test.mjs', pattern: 'when a sheet page is missing, the wall',
  },
  {
    name: 'sprite fallback skips clips that have a file', file: 'wall/sprite-covers.mjs',
    from: 'if (larger || this.files.has(key)) return larger || null;', to: 'if (larger) return larger;',
    test: 'tests/sprite-covers.test.mjs', pattern: 'a failed page sends a clip with a file back to its file',
  },
  {
    name: 'sprite compare walls drop the file fallback', file: 'wall/album-walls.mjs',
    from: 'if (!bitmap && item.file) { loadFile(item, item.file); return; }', to: '',
    test: 'tests/collection-view.test.mjs', pattern: 'when a sheet page is missing, compare.html falls back',
  },
  {
    name: 'sprite cells win only where no file exists', file: 'wall/sprite-covers.mjs',
    from: "if (!Array.isArray(clip?.sheetSlots) || (hasFile(clip) && !covers)) continue;", to: "if (!Array.isArray(clip?.sheetSlots) || hasFile(clip)) continue;",
    test: 'tests/collection-view.test.mjs', pattern: 'cells serve every view even where a cover file exists',
  },
  {
    name: 'sprite failed overview level leaves the next one idle', file: 'wall/overview-sheets.mjs',
    from: "if (level.state === 'failed' && pending === 0 && this._lastNeed !== undefined) { this._next = null; this.ensure(this._lastNeed); }", to: '',
    test: 'tests/overview-sheets.test.mjs', pattern: 'a failed level starts the next one without waiting for the camera',
  },
  {
    name: 'sprite gate admits a sheet page no collection names', file: 'scripts/check-public.mjs',
    from: 'if (!page || !sheetPages.has(file))', to: 'if (!page)',
    test: 'tests/check-public.test.mjs', pattern: 'a sheet page no collection names',
  },
  {
    name: 'sprite gate skips the content hash', file: 'scripts/check-public.mjs',
    from: ".digest('hex') !== page[2])", to: ".digest('hex') === null)",
    test: 'tests/check-public.test.mjs', pattern: 'whose bytes changed under its name',
  },  {
    name: 'wording: the prototype badge is back in the header', file: 'wall/compare.html',
    from: '<span>/ compare</span></a>', to: '<span>/ compare</span></a><span class="experiment">Local spike</span>',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html gives a collection without music attributes neutral nouns, no badge',
  },
  {
    name: 'wording: starting points offered without the attributes they name', file: 'wall/comparison-copy.mjs',
    from: '.filter(point => Object.entries(point.needs).every(([key, need]) => satisfies(present(key), need)))', to: '.filter(() => true)',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html gives a collection without music attributes neutral nouns, no badge',
  },
  {
    name: 'wording: starting points ignore the values they name', file: 'wall/comparison-copy.mjs',
    from: 'Array.isArray(need) ? need.every(value => present.has(value))', to: 'Array.isArray(need) ? true',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html names the items with ui.nouns',
  },
  {
    name: 'wording: the starting-point menu shows with nothing in it', file: 'wall/comparison-app.mjs',
    from: "$('preset-control').hidden=!points.length;", to: "$('preset-control').hidden=false;",
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html gives a collection without music attributes neutral nouns, no badge',
  },
  {
    name: 'wording: walls keep music nouns for any library', file: 'wall/comparison-copy.mjs',
    from: 'return isMusicLibrary(clips) ? MUSIC : NEUTRAL_COPY;', to: 'return MUSIC;',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html gives a collection without music attributes neutral nouns, no badge',
  },
  {
    name: 'wording: a music library loses its album nouns', file: 'wall/nouns.mjs',
    from: "clips.every(clip => clip?.kind === 'album')", to: 'clips.every(() => false)',
    test: 'tests/comparison-view.test.mjs', pattern: 'a music library keeps its album wording',
  },
  {
    name: 'wording: wall labels ignore the page nouns', file: 'wall/album-walls.mjs',
    from: 'text: this.wallLabel(cohort.label, cohort.count),', to: 'text: `${cohort.label} · ${cohort.count.toLocaleString()} albums`,',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html gives a collection without music attributes neutral nouns, no badge',
  },
  {
    name: 'demo: the aisle\'s wall labels are filtered out of the static build', file: 'scripts/build-demo.mjs',
    from: " && name !== 'comparison-copy.mjs'", to: '',
    test: 'tests/demo-bundle.test.mjs', pattern: 'every relative import the demo pages can reach resolves',
  },
  {
    name: 'demo: the comparison workbench ships in the static build', file: 'scripts/build-demo.mjs',
    from: 'filter: source => !workbench(path.basename(source))', to: 'filter: () => true',
    test: 'tests/demo-bundle.test.mjs', pattern: 'the demo bundle leaves the comparison workbench out',
  },
  {
    name: 'demo: a reused corpus leaves its sheet pages behind', file: 'scripts/build-demo.mjs',
    from: "  if (sheets) await cp(path.join(published, 'sheets'), path.join(out, 'sheets'), { recursive: true });\n", to: '',
    test: 'tests/build-demo.test.mjs', pattern: 'a reused corpus carries its sheet pages and media',
  },
  {
    name: 'demo: a build writes a collection that names files the output lacks', file: 'scripts/build-demo.mjs',
    from: 'if (missing.length || !named.size) {', to: 'if (!named.size) {',
    test: 'tests/build-demo.test.mjs', pattern: 'names a file the output lacks',
  },
  {
    name: 'demo: a build that checks no file passes', file: 'scripts/build-demo.mjs',
    from: 'if (missing.length || !named.size) {', to: 'if (missing.length) {',
    test: 'tests/build-demo.test.mjs', pattern: 'names no file on the demo site',
  },
  {
    name: 'demo: the check skips the sheet pages', file: 'wall/collection.mjs',
    from: "  for (const [i, sheet] of (collection.sheets || []).entries()) add(`sheets[${i}].src`, sheet?.src);\n", to: '',
    test: 'tests/build-demo.test.mjs', pattern: 'names a file the output lacks',
  },
  {
    name: 'wording: the 3D scene ignores the page nouns', file: 'wall/comparison-app.mjs',
    from: '{wording,onSelect:select,', to: '{onSelect:select,',
    test: 'tests/comparison-view.test.mjs', pattern: 'a music library keeps its album wording',
  },
  {
    name: 'wording: ui.nouns dropped by the validator', file: 'wall/collection.mjs',
    from: 'if (item !== null && items !== null) out.ui.nouns = { item, items };', to: '',
    test: 'tests/collection-view.test.mjs', pattern: 'compare.html names the items with ui.nouns',
  },
  {
    name: 'wording: ui.nouns accepts unsupported keys', file: 'wall/collection.mjs',
    from: "keys(ui.nouns, 'ui.nouns', ['item', 'items'])", to: "keys(ui.nouns, 'ui.nouns')",
    test: 'tests/collection.test.mjs', pattern: 'ui.nouns names an item and its plural',
  },
  {
    name: 'float positions swap OKLab a and b', file: 'wall/float-space.mjs',
    from: 'x = lab[1] * WORLD * stretch; y = (L - 0.5) * WORLD; z = lab[2] * WORLD * stretch;',
    to: 'x = lab[2] * WORLD * stretch; y = (L - 0.5) * WORLD; z = lab[1] * WORLD * stretch;',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement places each item',
  },
  {
    name: 'float HSL radius uses saturation (a cylinder)', file: 'wall/float-space.mjs',
    from: 'r = RADIUS * S * (1 - Math.abs(2 * Lh - 1))', to: 'r = RADIUS * S',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement places each item',
  },
  {
    name: 'float arrangement change leaves items where they were', file: 'wall/float-view.mjs',
    from: 'if (still) { this.field.place(i, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], s[i * 2], s[i * 2 + 1], this.rotationOf(i)); continue; }',
    to: 'if (still) continue;',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement places each item',
  },
  {
    name: 'float arrangement change jumps instead of travelling', file: 'wall/float-view.mjs',
    from: 'this.field.moveTo(i, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], s[i * 2], s[i * 2 + 1], this.rotationOf(i));',
    to: 'this.field.place(i, p[i * 3], p[i * 3 + 1], p[i * 3 + 2], s[i * 2], s[i * 2 + 1], this.rotationOf(i));',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement places each item',
  },
  {
    name: 'float click opens without flying', file: 'wall/float-view.mjs',
    from: 'if (fly) this.flyTo(key);', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float fly-to lands under the detail pane', file: 'wall/float-view.mjs',
    from: 'const obscured = clamp(this.callbacks.obscuredRight?.() || 0, 0, this.width * 0.7);', to: 'const obscured = 0;',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float scope hides instead of dimming', file: 'wall/float-view.mjs',
    from: "dim = this.dimMode === 'brightness' ? FLOAT_DIM : 0;", to: 'dim = 0;',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    name: 'float scope never dims', file: 'wall/float-view.mjs',
    from: 'opacity[i] = this.inScope[i] && (!this.lit || this.lit.has(this.keys[i])) ? 1 : dim;', to: 'opacity[i] = (!this.lit || this.lit.has(this.keys[i])) ? 1 : dim;',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    name: 'float scope re-places the space around the scope', file: 'wall/wall.mjs',
    from: 'state.float.setClips(state.clips,state.filtered,{nouns:state.nouns});', to: 'state.float.setClips(state.filtered,state.filtered,{nouns:state.nouns});',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    name: 'float dimming never reaches the GPU', file: 'wall/float-view.mjs',
    from: 'gl_FragColor = vec4(shown * vOpacity, 1.0);', to: 'gl_FragColor = vec4(shown, 1.0);',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    // Upstream TileField encodes its output. The float view's dim patch is
    // anchored on those output lines, so reverting their text would also trip
    // the anchor guard (dimMode 'hidden') and prove nothing about the pixel
    // check. A macro turns the encoder into the identity instead: the anchors
    // still match, the dim patch still applies, and only encoding is gone.
    name: 'float frames skip sRGB output encoding', file: 'wall/spatial/lib/instanced.js',
    from: 'const FRAG = /* glsl */`\n', to: 'const FRAG = /* glsl */`\n#define linearToOutputTexel(value) (value)\n',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    name: 'float slot lookup floors an interpolated index', file: 'wall/spatial/lib/instanced.js',
    from: 'float slotIndex = floor(vSlot + 0.5);\n  float row = floor((slotIndex + 0.5) / grid.x);\n  float col = slotIndex - row * grid.x;',
    to: 'float col = mod(vSlot, grid.x);\n  float row = floor(vSlot / grid.x);',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    // The 3D view draws the upstream shader unpatched, so the plain revert to
    // the old output lines is the honest mutation here.
    name: 'spatial 3D tiles skip sRGB output encoding', file: 'wall/spatial/lib/instanced.js',
    change: source => source
      .replace('gl_FragColor = linearToOutputTexel(vec4(emptyColor, 1.0));', 'gl_FragColor = vec4(emptyColor, 1.0);')
      .replace('gl_FragColor = linearToOutputTexel(vec4(c.rgb, c.a * vOpacity));', 'gl_FragColor = vec4(c.rgb, c.a * vOpacity);'),
    test: 'tests/spatial-view.test.mjs', pattern: '3D tiles draw their cover colour',
  },
  {
    name: 'spatial 3D slot lookup floors an interpolated index', file: 'wall/spatial/lib/instanced.js',
    from: 'float slotIndex = floor(vSlot + 0.5);\n  float row = floor((slotIndex + 0.5) / grid.x);\n  float col = slotIndex - row * grid.x;',
    to: 'float col = mod(vSlot, grid.x);\n  float row = floor(vSlot / grid.x);',
    test: 'tests/spatial-view.test.mjs', pattern: '3D tiles draw their cover colour',
  },
  {
    name: 'float dimmed items take clicks', file: 'wall/float-view.mjs',
    from: 'if (!this.inScope[i] || oriented && !this.facesCamera(i)) continue;', to: 'if (oriented && !this.facesCamera(i)) continue;',
    test: 'tests/float-view.test.mjs', pattern: 'float scope dims',
  },
  {
    name: 'float camera lost from permalink', file: 'wall/wall.mjs',
    from: '    ...((state.floatSnapshot || state.float?.captureView()) ? {float:state.floatSnapshot || state.float?.captureView()} : {}),\n', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement and camera survive',
  },
  {
    name: 'float live link drops the arrangement', file: 'wall/view-intent.mjs',
    from: "  if (view.presentation.mode === 'float') p.set('arrange', view.float.arrangement);", to: '',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement and camera survive',
  },
  {
    name: 'float flight starts a second render loop', file: 'wall/float-view.mjs',
    from: 'if (this.frame || this.ticking || this.disposed', to: 'if (this.frame || this.disposed',
    test: 'tests/float-view.test.mjs', pattern: 'float arrangement places each item',
  },
  {
    name: 'float Axes declumps items off their attribute planes', file: 'wall/float-space.mjs',
    from: "let free = coords.map(c => c.free);", to: "let free = [true, true, true];",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes moves planes when no colour axis is left', file: 'wall/float-space.mjs',
    from: "  if (!free.some(Boolean)) free = coords.map(c => c.kind === 'continuous');\n", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes parks missing values at the axis start', file: 'wall/float-space.mjs',
    from: "slot(`No ${label}`, -MISSING_GAP, missing);", to: "slot(`No ${label}`, 0, missing);",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes hue axis always starts at 0°', file: 'wall/float-space.mjs',
    from: "hueStart = hueCut(placed.filter(c => c[1] >= GREY_CHROMA).map(c => c[2]));", to: "hueStart = 0;",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes spaces dates by rank', file: 'wall/float-space.mjs',
    from: "else u[i] = mark.rank; });", to: "else u[i] = model.domain.indexOf(mark.valueLabel) / (model.domain.length - 1); });",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes gives greys a hue', file: 'wall/float-space.mjs',
    from: "if (c && c[1] < GREY_CHROMA) greys.push(i);", to: "if (c && c[1] < 0) greys.push(i);",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes choice duplicates instead of swapping', file: 'wall/float-view.mjs',
    from: "    if (other) next[other] = next[axis];\n", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes lost from permalink', file: 'wall/float-view.mjs',
    from: "...(this.axes ? { axes: { ...this.axes } } : {}), ", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float live link drops the axes', file: 'wall/view-intent.mjs',
    from: "  if (view.presentation.mode === 'float' && view.float.arrangement === 'axes') for (const axis of AXES) if (view.float.axes?.[axis]) p.set(axis, view.float.axes[axis]);\n", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float link with an impossible axis falls back silently', file: 'wall/wall.mjs',
    from: "    if (bad) throw new Error(", to: "    if (false) throw new Error(",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float intent accepts two axes on one dimension', file: 'wall/view-intent.mjs',
    from: "if (new Set(Object.values(axes)).size !== axisParams.length) invalid(", to: "if (false) invalid(",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float view schema accepts two axes on one dimension', file: 'wall/float-space.mjs',
    from: "return new Set(keys.map(k => axes[k])).size === keys.length;", to: "return true;",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float intent applies axes to another arrangement', file: 'wall/view-intent.mjs',
    from: "if (p.has('arrange') && p.get('arrange') !== 'axes') invalid(", to: "if (false) invalid(",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes choices survive',
  },
  {
    name: 'float Axes greys stand between the camera and the data', file: 'wall/float-space.mjs',
    from: "  depth.u = depth.u.map(behind); for (const s of depth.slots) s.u = behind(s.u);\n", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Fit ignores where labels are drawn', file: 'wall/float-view.mjs',
    from: "      }) && ndc.every(([a, ox, oy, hw, hh]) => {", to: "      }) || ndc.every(([a, ox, oy, hw, hh]) => {",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Axes Depth title covers its slots', file: 'wall/float-space.mjs',
    from: "[Math.max(1, ...depth.slots.map(s => s.u)) + 0.08, 'above', 24]];", to: "[1, 'above', 12]];",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float labels centre on their anchors', file: 'wall/float-view.mjs',
    from: "      const [ox, oy] = labelOffset(label); x += ox; y += oy;", to: "",
    test: 'tests/float-view.test.mjs', pattern: 'float Axes places each item',
  },
  {
    name: 'float Fit shrinks the space until wide labels fit', file: 'wall/float-view.mjs',
    from: "        return Math.abs(nx) <= 0.98 && inBand(ny + oy, hh);", to: "        return Math.abs(nx + ox) + hw <= 0.98 && inBand(ny + oy, hh);",
    test: 'tests/float-view.test.mjs', pattern: 'float phone layout',
  },
  {
    name: 'sprite floating space ignores cells', file: 'wall/float-view.mjs',
    from: 'return spriteCovers.serves(clips[i], need) ? spriteCovers.source(clips[i], need) ?? RETRY : null;', to: 'return null;',
    test: 'tests/collection-view.test.mjs', pattern: 'the floating space draws sprite-sheet cells',
  },
  {
    name: 'side scroll: the wall aisle ignores sideways wheels', file: 'wall/aisle-view.mjs',
    from: '      this.unlistenWheel = listenSideScroll(this.canvas, { walk: distance => this.walk(distance) });\n', to: '',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'sideways scroll walks the wall page aisle',
  },
  {
    name: 'side scroll: the comparison walls ignore sideways wheels', file: 'wall/comparison-scene.mjs',
    from: "    this.unlistenWheel = listenSideScroll(this.canvas, { active: () => this.presentation.view === 'walls' && !!this.artWalls, walk: distance => this.walk(distance) });\n",
    to: '    this.unlistenWheel = () => {};\n',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'sideways scroll walks the comparison walls',
  },
  {
    name: 'side scroll: a vertical swipe walks on its sideways jitter', file: 'wall/aisle-wheel.mjs',
    from: 'if (axis === null || event.timeStamp - last > REST_MS) axis = ', to: 'axis = ',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'a vertical swipe never walks and a sideways swipe never zooms',
  },
  {
    name: 'side scroll: a sideways swipe also zooms', file: 'wall/aisle-wheel.mjs',
    from: '    event.stopImmediatePropagation();\n', to: '',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'a vertical swipe never walks and a sideways swipe never zooms',
  },
  {
    name: 'side scroll: an aisle walk turns the view back down the aisle', file: 'wall/aisle-view.mjs',
    from: '    if (this.fitted) this.applyPose();\n    else {\n      const step', to: '    if (true) this.applyPose();\n    else {\n      const step',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'a turned aisle view slides along the wall at its angle',
  },
  {
    name: 'side scroll: a comparison walk turns a zoomed view back', file: 'wall/comparison-scene.mjs',
    from: '    if (this.fitted) this.reset();', to: '    if (true) this.reset();',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'sideways scroll walks the comparison walls',
  },
  {
    name: 'side scroll: a comparison walk leaves the URL behind', file: 'wall/comparison-app.mjs',
    from: '  state.presentation={...state.presentation,travel};state.camera=camera;\n  renderPresentation();persist(true);', to: '  state.presentation={...state.presentation,travel};state.camera=camera;\n  renderPresentation();',
    test: 'tests/aisle-side-scroll.test.mjs', pattern: 'sideways scroll walks the comparison walls',
  },
  {
    name: 'nouns: the wall count says clips whatever the collection calls its items', file: 'wall/wall.mjs',
    from: 'document.createTextNode(` of ${counted(state.clips.length, state.nouns)}`)', to: 'document.createTextNode(` of ${state.clips.length} clips`)',
    test: 'tests/collection-view.test.mjs', pattern: 'count in the collection',
  },
  {
    name: 'nouns: aisle rack labels say items, plural even for one', file: 'wall/aisle-view.mjs',
    from: ': anchor.text;', to: ': `${group.label} · ${group.count} items`;',
    test: 'tests/collection-view.test.mjs', pattern: 'count in the collection',
  },
  {
    name: 'nouns: the aisle builds its rack labels without the collection nouns', file: 'wall/aisle-view.mjs',
    from: ', wallLabel: (label, count) => wallLabel(label, count, this.nouns) }', to: ' }',
    test: 'tests/collection-view.test.mjs', pattern: 'rack labels in the collection',
  },
  {
    name: 'nouns: aisle rack labels keep the nouns known at construction', file: 'wall/aisle-view.mjs',
    from: '(label, count) => wallLabel(label, count, this.nouns)', to: '(nouns => (label, count) => wallLabel(label, count, nouns))(this.nouns)',
    test: 'tests/collection-view.test.mjs', pattern: 'rack labels in the collection',
  },
  {
    name: 'nouns: aisle wall labels drop the grouped count', file: 'wall/nouns.mjs',
    from: '${count.toLocaleString()} ${plural(count, nouns.item, nouns.items)}', to: '${count} ${plural(count, nouns.item, nouns.items)}',
    test: 'tests/nouns.test.mjs', pattern: 'wall labels read as the comparison page',
  },
  {
    name: 'nouns: the floating space status says items', file: 'wall/float-view.mjs',
    from: '`All ${counted(this.count, this.nouns ?? NEUTRAL_NOUNS)}`', to: '`All ${this.count} items`',
    test: 'tests/collection-view.test.mjs', pattern: 'count in the collection',
  },
  {
    name: 'nouns: a count of one takes the plural noun', file: 'wall/nouns.mjs',
    from: 'count === 1 ? one : many', to: 'many',
    test: 'tests/nouns.test.mjs', pattern: 'counts agree in number with their noun',
  },
  {
    name: 'validate-collection: an invalid document exits 0', file: 'scripts/validate-collection.mjs',
    from: 'process.exitCode = failed ? 1 : 0;', to: 'process.exitCode = 0;',
    test: 'tests/validate-collection.test.mjs', pattern: 'an invalid collection exits 1',
  },
  {
    name: 'validate-collection: missing local covers pass', file: 'scripts/validate-collection.mjs',
    from: 'if (!existsSync(file)) missing.push(', to: 'if (false) missing.push(',
    test: 'tests/validate-collection.test.mjs', pattern: 'a local cover the page would request',
  },
  {
    name: 'validate-collection: unresolved citations pass', file: 'scripts/validate-collection.mjs',
    from: 'if (r.unresolved.length || !r.keys.length) failed = true;', to: '',
    test: 'tests/validate-collection.test.mjs', pattern: 'a citation the page cannot resolve',
  },
  {
    name: 'validate-collection: observations for another corpus pass', file: 'scripts/validate-collection.mjs',
    from: "if (named.id !== want.id || (named.revision ?? null) !== (want.revision ?? null)) {", to: 'if (false) {',
    test: 'tests/validate-collection.test.mjs', pattern: 'a citation the page cannot resolve',
  },
  {
    name: 'phone header: only two row buttons are touch targets again', file: 'wall/wall.css',
    from: '.main-controls .zoomctl .btn, .main-controls #view-aisle, #copy-view, #copy-live-view { width:40px; min-width:40px; min-height:44px; padding-inline:0; }', to: '#view-aisle,#copy-live-view { min-height:44px; }',
    test: 'tests/flat-wall.test.mjs', pattern: 'on a phone the wall takes the width',
  },
  {
    // With ✺ gone, 44 px squares fit at 375 px (measured: 236 px of buttons in a
    // 259 px strip), so 60 px buttons stand in for a row that outgrows the header.
    name: 'phone header: the row buttons outgrow the row', file: 'wall/wall.css',
    from: '.main-controls .zoomctl .btn, .main-controls #view-aisle, #copy-view, #copy-live-view { width:40px; min-width:40px; min-height:44px; padding-inline:0; }', to: '.main-controls .zoomctl .btn, .main-controls #view-aisle, #copy-view, #copy-live-view { width:60px; min-width:60px; min-height:44px; padding-inline:0; }',
    test: 'tests/flat-wall.test.mjs', pattern: 'a 375 px phone shows every header button',
  },
  {
    name: 'phone header: − and + show again beside pinch', file: 'wall/wall.css',
    from: '#zoom-out, #zoom-in { display:none; }', to: '',
    test: 'tests/flat-wall.test.mjs', pattern: 'a 375 px phone shows every header button',
  },
  {
    name: '3D entry: the 3D button opens the stacks again', file: 'wall/wall.mjs',
    from: "last3d: 'float', stacksMenu: null,", to: "last3d: '3d', stacksMenu: null,",
    test: 'tests/float-view.test.mjs', pattern: 'the 3D button opens the floating space in Axes',
  },
  {
    name: '3D entry: the floating space opens in OKLab again', file: 'wall/float-space.mjs',
    from: "export const DEFAULT_ARRANGEMENT = 'axes';", to: "export const DEFAULT_ARRANGEMENT = 'oklab';",
    test: 'tests/float-view.test.mjs', pattern: 'the 3D button opens the floating space in Axes',
  },
  {
    name: '3D entry: the stacks run under their menu strip', file: 'wall/float.css',
    from: '#stage > .sp-host { bottom:var(--sp-arrange-h, 0px); }', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'the 3D button opens the floating space in Axes',
  },
  {
    name: '3D entry: the stacks have no way back to the floating space', file: 'wall/wall.mjs',
    from: 'if (name !== STACKS) void toggleSpatial(true, \'float\', { arrangement: name });', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'the 3D button opens the floating space in Axes',
  },
  {
    name: 'phone header: the colour-only ✺ button returns', file: 'index.html',
    from: '<button class="btn" id="view-aisle"', to: '<button class="btn" id="view-float" type="button" aria-pressed="false" aria-label="Floating space">✺</button>\n    <button class="btn" id="view-aisle"',
    test: 'tests/flat-wall.test.mjs', pattern: 'on a phone the wall takes the width',
  },
  {
    name: 'phone header: the parked ▶ showcase button returns', file: 'index.html',
    from: 'aria-label="Zoom in">+</button>', to: 'aria-label="Zoom in">+</button>\n    <button class="btn" id="showcase" type="button" aria-pressed="false" aria-label="Showcase">▶</button>',
    test: 'tests/flat-wall.test.mjs', pattern: 'on a phone the wall takes the width',
  },
  {
    name: 'item readout: the live region shows on screen', file: 'wall/wall.css',
    from: '.item-readout { position:absolute; width:1px; height:1px; margin:0; overflow:hidden; clip-path:inset(50%); white-space:nowrap; }', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'item readout: the flat-wall fallback does nothing', file: 'wall/wall.mjs',
    from: ',onFlatWall:()=>toggleSpatial(false)', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'without 3D graphics',
  },
  {
    name: 'float keys: plain arrows orbit again', file: 'wall/float-view.mjs',
    from: 'if (arrow && !event.shiftKey)', to: 'if (arrow && event.shiftKey)',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float keys: the callout is never placed beside the item', file: 'wall/float-view.mjs',
    from: '    this.placeCallout(occupied, t);\n', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float keys: the live region stays silent', file: 'wall/float-view.mjs',
    from: 'const text = this.syncCallout(); if (text) this.announcer.textContent = text;', to: 'this.syncCallout();',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float keys: Enter in the jump box goes nowhere', file: 'wall/keyboard-path.mjs',
    from: 'onClose(true); if (first !== undefined) onPick(first);', to: 'onClose(true);',
    test: 'tests/float-view.test.mjs', pattern: 'float fly-to',
  },
  {
    name: 'float keys: arrows leap off the row', file: 'wall/float-space.mjs',
    from: 'export const OFF_AXIS_WEIGHT = 2;', to: 'export const OFF_AXIS_WEIGHT = 0;',
    test: 'tests/float-navigation.test.mjs', pattern: 'walks the row',
  },
  {
    name: 'float keys: the callout repeats what the title says', file: 'wall/float-space.mjs',
    from: "p.short && !title.startsWith(p.short) && all.findIndex", to: "p.short && all.findIndex",
    test: 'tests/float-navigation.test.mjs', pattern: 'describeItem',
  },
  {
    name: 'aisle keys: → no longer crosses the far end', file: 'wall/aisle-keys.mjs',
    from: "    if (deeper) { const other = -at.side, last = grid[other].length - 1; return last >= 0 ? cell(grid, other, last, at.row) : null; }\n", to: '',
    test: 'tests/aisle-keys.test.mjs', pattern: 'walks the rack as a U',
  },
  {
    name: 'aisle keys: plain arrows turn again', file: 'wall/aisle-view.mjs',
    from: 'if (arrow && !event.shiftKey)', to: 'if (arrow && event.shiftKey)',
    test: 'tests/aisle-integration.test.mjs', pattern: 'keyboard item inspection',
  },
  {
    name: 'aisle keys: the callout is never placed beside the cover', file: 'wall/aisle-view.mjs',
    from: '    this.placeCallout();\n', to: '',
    test: 'tests/aisle-integration.test.mjs', pattern: 'keyboard item inspection',
  },
  {
    name: 'aisle keys: a keyboard move keeps looking down the aisle', file: 'wall/aisle-view.mjs',
    from: 'this.fitted = false; this.setCamera([cover.x - place.side * across, cover.y, cover.z + 1.2], cover.toArray());', to: 'this.fitted = true; this.applyPose();',
    test: 'tests/aisle-integration.test.mjs', pattern: 'keyboard item inspection',
  },
  {
    name: 'aisle keys: the live region stays silent', file: 'wall/aisle-view.mjs',
    from: 'const text = this.syncMark(); if (text) this.announcer.textContent = text;', to: 'this.syncMark();',
    test: 'tests/aisle-integration.test.mjs', pattern: 'keyboard item inspection',
  },
  {
    name: 'still: whenStill does not ask the floating space', file: 'wall/wall.mjs',
    from: "  if (state.mode === 'float') out.push(...(state.float ? state.float.stillPending() : ['the floating space has not started']));", to: "  if (state.mode === 'float') { /* nothing */ }",
    test: 'tests/still.test.mjs', pattern: 'whenStill waits for every cover in the floating space',
  },
  {
    name: 'still: whenStill takes the wall before every tile in view is drawn', file: 'wall/wall.mjs',
    from: '    if (undrawn) out.push(`${undrawn} tiles in view are not drawn yet`);', to: '',
    test: 'tests/still.test.mjs', pattern: 'whenStill waits until every flat-wall tile in view is drawn',
  },
  {
    name: 'still: chrome=none leaves the header', file: 'wall/wall.css',
    from: ':root[data-chrome="none"] :is(.bar, .rail,', to: ':root[data-chrome="none"] :is(.rail,',
    test: 'tests/still.test.mjs', pattern: 'whenStill waits for every cover in the floating space',
  },
  {
    name: 'still: the tool takes a still of a refused link', file: 'scripts/still.mjs',
    from: '    if (/^Could not/.test(notice)) fail(`The view was refused: ${notice}`);', to: '',
    test: 'tests/still.test.mjs', pattern: 'scripts/still.mjs refuses',
  },
  {
    name: 'still: lit, the floating space lights everything in scope', file: 'wall/float-view.mjs',
    from: '    for (let i = 0; i < this.count; i++) opacity[i] = this.inScope[i] && (!this.lit || this.lit.has(this.keys[i])) ? 1 : dim;',
    to: '    for (let i = 0; i < this.count; i++) opacity[i] = this.inScope[i] ? 1 : dim;',
    test: 'tests/still.test.mjs', pattern: 'lit lights exactly the named items in the floating space',
  },
  {
    name: 'still: lit, unlit wall tiles keep their brightness', file: 'wall/wall.css',
    from: '.tile.unlit img { opacity: .2; filter: saturate(.25); }', to: '',
    test: 'tests/still.test.mjs', pattern: 'on the wall, unlit tiles recede',
  },
  {
    name: 'still: lit, the exact link loses the lit set', file: 'wall/wall.mjs',
    from: '      ...(state.lit ? { lit: [...state.lit] } : {}) },', to: '      },',
    test: 'tests/still.test.mjs', pattern: 'lit lights exactly the named items in the floating space',
  },
  {
    name: 'still: lit, Esc leaves the lit set lit', file: 'wall/wall.mjs',
    from: '    if (state.lit && !el.detail.classList.contains(\'open\')) { e.preventDefault(); setLit(null); return; }', to: '',
    test: 'tests/still.test.mjs', pattern: 'on the wall, unlit tiles recede',
  },
  {
    name: 'still: frame=evidence is ignored', file: 'wall/wall.mjs',
    from: "    if (intent && new URL(location.href).searchParams.get('frame') === 'evidence') await frameEvidence();", to: '',
    test: 'tests/still.test.mjs', pattern: 'lit lights exactly the named items in the floating space',
  },
  {
    name: 'still: a zoom preview opens over the shot', file: 'wall/wall.mjs',
    from: '  const pick = state.spatialOn || hydrating || CHROMELESS || atFloor', to: '  const pick = state.spatialOn || hydrating || atFloor',
    test: 'tests/still.test.mjs', pattern: 'a framed wall shot opens no detail pane',
  },
  {
    name: 'still: figure, an overridden headline drops the page\'s counts', file: 'wall/figure.mjs',
    from: "  if (figure.headline !== figure.counts) { const counts = element('span', 'figure-counts', figure.counts); counts.dataset.figure = 'counts'; detail.append(counts); }", to: '',
    test: 'tests/still.test.mjs', pattern: 'overrides change the figure',
  },
  {
    name: 'still: figure, the band covers the stage', file: 'wall/wall.css',
    from: ':root[data-figure="band"] .stage { bottom: var(--figure-h); }', to: '',
    test: 'tests/still.test.mjs', pattern: 'the figure band says what the page counts',
  },
  {
    name: 'still: figure, text that does not fit passes', file: 'wall/figure.mjs',
    from: 'const clipped = nodes => nodes.filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent);', to: 'const clipped = nodes => [];',
    test: 'tests/still.test.mjs', pattern: 'scripts/still.mjs records the figure',
  },
  {
    name: 'still: contrast under the floor passes', file: 'scripts/still.mjs',
    from: '  const below = items.filter(item => item.ratio < floor);', to: '  const below = [];',
    test: 'tests/still.test.mjs', pattern: 'contrast is read from the shot',
  },
  {
    name: 'still: cloud, the order ignores the lit set and the scope', file: 'wall/float-view.mjs',
    from: '    return [...this.keys.keys()].sort((a, b) => tier(a) - tier(b) || by(a, b) || a - b);', to: '    return [...this.keys.keys()].sort((a, b) => by(a, b) || a - b);',
    test: 'tests/still.test.mjs', pattern: 'the cloud puts the lit items in front',
  },
  {
    name: 'still: cloud, a scope change leaves the old order', file: 'wall/float-view.mjs',
    from: "    if (isOrdered(this.arrangement) && this.field) this.relayout({ animate: false });\n    if (!this.inScopeKey(this.selection)) this.selection = null;",
    to: "    if (!this.inScopeKey(this.selection)) this.selection = null;",
    test: 'tests/still.test.mjs', pattern: 'the cloud puts the lit items in front',
  },
  {
    name: 'still: cloud, front= is ignored', file: 'wall/float-view.mjs',
    from: '    return [...this.keys.keys()].sort((a, b) => tier(a) - tier(b) || by(a, b) || a - b);', to: '    return [...this.keys.keys()].sort((a, b) => tier(a) - tier(b) || a - b);',
    test: 'tests/still.test.mjs', pattern: 'front= orders the cloud',
  },
  {
    name: 'still: cloud, the exact link loses front=', file: 'wall/float-view.mjs',
    from: '...(this.front ? { front: this.front } : {}),', to: '',
    test: 'tests/still.test.mjs', pattern: 'front= orders the cloud',
  },
  // The mountain (wall/float-space.mjs "Mountain"; the view's stick and travel): MUTATION_FILTER='mountain:'
  {
    name: 'mountain: every row stands at the foot of the slope', file: 'wall/float-space.mjs',
    from: 'positions.set(place(u + w / 2, row.v, row.h), i * 3);', to: 'positions.set(place(u + w / 2, 0, row.h), i * 3);',
    test: 'tests/float-mountain.test.mjs', pattern: 'Mountain climbs',
  },
  {
    name: 'mountain: the back rows are as tall as the front', file: 'wall/float-space.mjs',
    from: 'backH = frontH * MOUNTAIN_BACK, rows = [];', to: 'backH = frontH, rows = [];',
    test: 'tests/float-mountain.test.mjs', pattern: 'Mountain climbs',
  },
  {
    name: 'mountain: a large collection runs off the back of the slope', file: 'wall/float-space.mjs',
    from: '  if (best.used > depth) {\n    let lo = 0.04', to: '  if (false) {\n    let lo = 0.04',
    test: 'tests/float-mountain.test.mjs', pattern: 'Mountain fits a large collection',
  },
  {
    name: 'mountain: stepping lands on items outside the scope', file: 'wall/float-space.mjs',
    from: 'const open = m.rows[q].filter(allowed); if (!open.length) continue;', to: 'const open = m.rows[q];',
    test: 'tests/float-mountain.test.mjs', pattern: 'mountainStep walks a row sideways',
  },
  {
    name: 'mountain: front= does not order it', file: 'wall/float-view.mjs',
    from: 'priority: isOrdered(this.arrangement) ? this.cloudPriority() : undefined,', to: "priority: this.arrangement === 'cloud' ? this.cloudPriority() : undefined,",
    test: 'tests/float-view.test.mjs', pattern: 'float Mountain: the order climbs a slope',
  },
  {
    name: 'mountain: a lifted card drops when the pointer leaves it', file: 'wall/float-view.mjs',
    from: '          if (key) this.stick(index);\n', to: '          if (key) this.stick(index); else this.unstick();\n',
    test: 'tests/float-view.test.mjs', pattern: 'a card comes off the slope on a stick',
  },
  {
    name: 'mountain: a second lifted card leaves the first one out', file: 'wall/float-view.mjs',
    from: '    this.unstick({ quiet: true });\n    const p = this.layout.positions, s = this.layout.sizes, seat', to: '    const p = this.layout.positions, s = this.layout.sizes, seat',
    test: 'tests/float-view.test.mjs', pattern: 'a card comes off the slope on a stick',
  },
  {
    name: 'mountain: the lifted card comes straight at the eye and hides its stick', file: 'wall/float-view.mjs',
    from: ' at.y += h * STICK_RISE;', to: '',
    test: 'tests/float-view.test.mjs', pattern: 'a card comes off the slope on a stick',
  },
  {
    name: 'mountain: the camera dives at a lifted card instead of its place', file: 'wall/float-view.mjs',
    from: 'const centre = mountain ? new THREE.Vector3().fromArray(this.layout.positions, index * 3) : this.centreOf(index, new THREE.Vector3());', to: 'const centre = this.centreOf(index, new THREE.Vector3());',
    test: 'tests/float-view.test.mjs', pattern: 'float Mountain keys',
  },
  {
    name: 'mountain: the camera approaches each card from wherever it was', file: 'wall/float-view.mjs',
    from: ': mountain ? MOUNTAIN_DIRECTION.clone() : from.normalize(), position', to: ': from.normalize(), position',
    test: 'tests/float-view.test.mjs', pattern: 'float Mountain keys',
  },
  {
    name: 'mountain: a link naming front= with a mountain opens a cloud', file: 'wall/view-intent.mjs',
    from: "view.float.arrangement = p.get('arrange') === 'mountain' ? 'mountain' : 'cloud';", to: "view.float.arrangement = 'cloud';",
    test: 'tests/view-intent.test.mjs', pattern: 'front also orders a mountain',
  },
  {
    name: 'sphere: a collection with no palettes is a shelf, not a sphere', file: 'wall/float-space.mjs',
    from: 'const colourless = n > 0 && placed.length === 0;', to: 'const colourless = false;',
    test: 'tests/float-sphere.test.mjs', pattern: 'no palette on any item still seats every item',
  },
  {
    name: 'sphere: items without a palette take seats among the coloured ones', file: 'wall/float-space.mjs',
    from: 'const colourless = n > 0 && placed.length === 0;', to: 'const colourless = n > 0 && unplaced.length > 0;',
    test: 'tests/float-sphere.test.mjs', pattern: 'a palette on only some items keeps the rest on the shelf',
  },
  {
    name: 'sphere: a link may ask for any opening', file: 'wall/float-space.mjs',
    from: 'sphere.cap >= 0 && sphere.cap <= MAX_CAP', to: 'sphere.cap >= 0',
    test: 'tests/float-sphere.test.mjs', pattern: 'validSphere takes a facing',
  },
  {
    name: 'sphere: cards turn to the camera instead of lying on the surface', file: 'wall/float-view.mjs',
    from: 'if (!this.field || this.oriented()) return;', to: 'if (!this.field) return;',
    test: 'tests/float-view.test.mjs', pattern: 'float Sphere lays every card',
  },
  {
    name: 'sphere: a pointer reaches a card showing its back', file: 'wall/float-view.mjs',
    from: 'if (!this.oriented() || !this.field) return true;', to: 'return true;',
    test: 'tests/float-view.test.mjs', pattern: 'float Sphere lays every card',
  },
  {
    name: 'brand: the lockup word drops below 8:1', file: 'wall/brand/lockup-dark.svg',
    from: 'fill="#f0f0f0"', to: 'fill="#5c5c80"',
    test: 'tests/brand.test.mjs', pattern: 'brand files are outlined',
  },
  {
    name: 'brand: a second tile is lit', file: 'wall/brand/mark.svg',
    from: '<polygon fill=', to: '<polygon class="lit" fill=',
    test: 'tests/brand.test.mjs', pattern: 'brand files are outlined',
  },
  {
    name: 'brand: a dim tile fades into the dark ground', file: 'wall/brand/mark.svg',
    change: source => source.replace(/<polygon fill="#[0-9a-f]{6}"/, '<polygon fill="#262636"'),
    test: 'tests/brand.test.mjs', pattern: 'brand files are outlined',
  },
  {
    name: 'brand: the lit tile stops leading the dim ones', file: 'wall/brand/mark.svg',
    change: source => source.replace(/class="lit" fill="#[0-9a-f]{6}"/, 'class="lit" fill="#8a8aa0"'),
    test: 'tests/brand.test.mjs', pattern: 'brand files are outlined',
  },
  {
    name: 'brand: the header mark is named from the server root', file: 'index.html',
    from: 'src="wall/brand/mark.svg"', to: 'src="/wall/brand/mark.svg"',
    test: 'tests/brand.test.mjs', pattern: 'both pages show the mark and the favicon',
  },
  {
    name: 'brand: the favicon is named from the server root', file: 'index.html',
    from: 'href="wall/brand/favicon.svg"', to: 'href="/wall/brand/favicon.svg"',
    test: 'tests/brand.test.mjs', pattern: 'both pages show the mark and the favicon',
  },
  {
    name: 'brand: the comparison wordmark loses its name', file: 'wall/compare.html',
    from: 'alt="wunderkammer"', to: 'alt=""',
    test: 'tests/brand.test.mjs', pattern: 'both pages show the mark and the favicon',
  },
  {
    name: 'brand: the README shows the light lockup on a dark page', file: 'README.md',
    from: 'srcset="wall/brand/lockup-dark.svg"', to: 'srcset="wall/brand/lockup-light.svg"',
    test: 'tests/brand.test.mjs', pattern: 'the README heading shows the lockup',
  },
  {
    name: 'atlas: a small collection keeps soft 128px cells', file: 'wall/album-walls.mjs',
    from: 'const CELL = 128, SHARP_CELL = 256, SHARP_LIMIT = 400;', to: 'const CELL = 128, SHARP_CELL = 256, SHARP_LIMIT = 0;',
    test: 'tests/aisle-integration.test.mjs', pattern: 'aisle uses canonical groups',
  },
  // The spiral (wall/float-space.mjs "Spiral"; the view's return from an item): MUTATION_FILTER='spiral:'
  {
    name: 'spiral: an item with no date is given one', file: 'wall/float-space.mjs',
    from: "return m ? m[0] : null; };", to: "return m ? m[0] : '1970-01-01'; };",
    test: 'tests/float-spiral.test.mjs', pattern: 'no date stands on the shelf',
  },
  {
    name: 'spiral: a step through time leaves the arm', file: 'wall/float-space.mjs',
    from: 'const open = s.members[q][a].filter(allowed); if (!open.length) continue;', to: 'const open = s.members[q].flat().filter(allowed); if (!open.length) continue;',
    test: 'tests/float-spiral.test.mjs', pattern: 'away and toward keep to the arm',
  },
  {
    name: 'spiral: closing an item leaves the camera at the item', file: 'wall/wall.mjs',
    from: "if (state.mode === 'float' && state.float?.arrangement === 'spiral' && !hydrating) state.float.returnFromItem();", to: '',
    test: 'tests/float-view.test.mjs', pattern: 'spiral: closing an opened item',
  },
  {
    name: 'spiral: a collection dated by year gets no rings', file: 'wall/float-space.mjs',
    from: 'return units.find(u => clips.some(clip => u.ring(clip))) || null;', to: 'return clips.some(clip => units[0].ring(clip)) ? units[0] : null;',
    test: 'tests/float-spiral.test.mjs', pattern: 'finest time the collection carries',
  },
  {
    name: 'spiral dial: a place on the dial reads back to the wrong depth', file: 'wall/spiral-dial.mjs',
    from: 'return -t * depth;', to: 'return -t * depth * 0.5;',
    test: 'tests/spiral-dial.test.mjs', pattern: 'depth reads back',
  },
  {
    name: 'spiral dial: a dimmed dot can be picked', file: 'wall/spiral-dial.mjs',
    from: 'if (d <= bestD && allowed(i)) { best = i; bestD = d; }', to: 'if (d <= bestD) { best = i; bestD = d; }',
    test: 'tests/spiral-dial.test.mjs', pattern: 'only an allowed one',
  },
  {
    name: 'spiral dial: a dimmed item keeps its bright dot', file: 'wall/spiral-dial.mjs',
    from: 'g.fillStyle = pass ? dotColour(m.colours[i]) : DIM;', to: 'g.fillStyle = dotColour(m.colours[i]);',
    test: 'tests/float-view.test.mjs', pattern: 'spiral dial: a dimmed item',
  },
  {
    name: 'spiral dial: a scrub is undone when the open item closes', file: 'wall/float-view.mjs',
    from: 'if (!s) return;\n    this.tween = null; this.fitted = false; this.returnPose = null; this.cancelHover();', to: 'if (!s) return;\n    this.tween = null; this.fitted = false; this.cancelHover();',
    test: 'tests/float-view.test.mjs', pattern: 'spiral dial: a drag travels',
  },
  {
    name: 'spiral: Fit raises the mouth off the stage', file: 'wall/float-view.mjs',
    from: 'const deep = !!this.layout.spiral && !only,', to: 'const deep = false,',
    test: 'tests/float-view.test.mjs', pattern: 'spiral dial: shown only in the spiral',
  },
  {
    name: 'spiral: the beacon marks a card that needs none', file: 'wall/float-view.mjs',
    from: 'show = n.z > -1 && n.z < 1 && px < BEACON_BELOW &&', to: 'show = n.z > -1 && n.z < 1 &&',
    test: 'tests/float-view.test.mjs', pattern: 'spiral dial: a dot rings its card',
  },
  // A floating card takes its image's shape (wall/float-space.mjs "contained"; the view's shapeLayout): MUTATION_FILTER='shape:'
  {
    name: 'shape: a card of another shape keeps its box, and stretches its image', file: 'wall/float-space.mjs',
    from: "  return aspect > box ? [w, w / aspect] : [h * aspect, h];", to: "  return [w, h];",
    test: 'tests/float-card-shape.test.mjs', pattern: 'contained: the largest card',
  },
  {
    name: 'shape: a tile reading is taken over a stated shape it agrees with', file: 'wall/float-space.mjs',
    from: "  return stated > 0 && Math.abs(measured / stated - 1) <= READING_TOLERANCE ? stated : measured;", to: "  return measured;",
    test: 'tests/float-card-shape.test.mjs', pattern: 'imageShape: a reading that agrees',
  },
  {
    name: 'shape: dims given as a plain string are read one character at a time', file: 'wall/float-space.mjs',
    from: "String((Array.isArray(dims) ? dims[0] : dims) || '')", to: "String(dims?.[0] || dims || '')",
    test: 'tests/float-card-shape.test.mjs', pattern: 'imageShape: a reading that agrees',
  },
  {
    name: 'shape: a loaded tile does not report its image\'s shape', file: 'wall/float-view.mjs',
    from: "adopt?.(index, tier); this.noteImageShape(index, tier); };", to: "adopt?.(index, tier); };",
    test: 'tests/float-card-shape.test.mjs', pattern: 'in a colour arrangement a card is drawn',
  },
  {
    name: 'shape: a shorter card on the mountain hangs above the slope', file: 'wall/float-view.mjs',
    from: "const y = this.layout.mountain ? this.seats[index * 3 + 1] - (bh - h) / 2 : this.seats[index * 3 + 1];", to: "const y = this.seats[index * 3 + 1];",
    test: 'tests/float-card-shape.test.mjs', pattern: 'on the mountain a card is drawn',
  },
  {
    name: 'shape: a new arrangement forgets the shapes already measured', file: 'wall/float-view.mjs',
    from: "    this.layout = arrange(this.clips, this.arrangement, this.arrangeOptions());\n    this.shapeLayout();\n    this.syncCallout();",
    to: "    this.layout = arrange(this.clips, this.arrangement, this.arrangeOptions());\n    this.syncCallout();",
    test: 'tests/float-card-shape.test.mjs', pattern: 'a new arrangement starts from the shapes',
  },
  // The image warehouse (docs/AISLE.md, "The warehouse"): MUTATION_FILTER=warehouse
  {
    name: 'warehouse: the walk runs past the end of a short aisle', file: 'scripts/warehouse-video.mjs',
    from: 'return Math.max(from, Math.min(WALK_END, from + WALK_SPEED * seconds / length));', to: 'return Math.max(from, Math.min(1, from + WALK_SPEED * seconds / length));',
    test: 'tests/warehouse-video.test.mjs', pattern: 'a walk never passes the end',
  },
  {
    name: 'warehouse: the tour glides past the far end', file: 'scripts/warehouse-video.mjs',
    from: '  const reach = Math.min(near - farZ, TOUR_SPEED * .47 * seconds);', to: '  const reach = TOUR_SPEED * .47 * seconds;',
    test: 'tests/warehouse-video.test.mjs', pattern: 'a tour stays inside the hall',
  },
  {
    name: 'warehouse: the copies stay in the aisle', file: 'wall/warehouse-show.mjs',
    from: '    this.group.removeFromParent(); this.instances = [];\n', to: '    this.instances = [];\n',
    test: 'tests/warehouse-integration.test.mjs', pattern: 'leaves it exactly as',
  },
  {
    name: 'warehouse: the lights stay up', file: 'wall/warehouse-show.mjs',
    from: '    scene.background.copy(this.base.background); scene.fog.color.copy(this.base.background);\n', to: '',
    test: 'tests/warehouse-integration.test.mjs', pattern: 'leaves it exactly as',
  },
  {
    name: 'warehouse: copies carry every cover record', file: 'wall/warehouse-show.mjs',
    from: '    for (const node of source) node.userData = {};\n', to: '',
    test: 'tests/warehouse-integration.test.mjs', pattern: 'leaves it exactly as',
  },
  {
    name: 'warehouse: a saved view replays it', file: 'wall/view-intent.mjs',
    from: "return !hash.has('s') && !hash.has('ref') && u.searchParams.get('view') === 'warehouse';", to: "return u.searchParams.get('view') === 'warehouse';",
    test: 'tests/view-intent.test.mjs', pattern: 'view=warehouse is an arrival',
  },
  {
    name: 'warehouse: a key acts before the show ends', file: 'wall/aisle-view.mjs',
    from: "if (this.show?.playing) this.show.finish('skipped'); }, { capture: true, passive: true });", to: "if (this.show?.playing) this.show.finish('skipped'); }, { passive: true });",
    test: 'tests/warehouse-integration.test.mjs', pattern: 'a key ends the show',
  },
  {
    name: 'warehouse: plays under reduced motion', file: 'wall/aisle-view.mjs',
    from: "    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.lastShow = { reason: 'reduced-motion' }; return null; }\n", to: '',
    test: 'tests/warehouse-integration.test.mjs', pattern: 'reduced motion opens the aisle',
  },
  {
    name: 'warehouse: the copies never leave the hall', file: 'wall/warehouse.mjs',
    from: '    return { x: row.x * lerp(TIMING.wide, 1, k), y: row.real ? 0 : -sink, z: row.z - TIMING.far * (1 - k) };',
    to: '    return { x: row.x * lerp(TIMING.wide, 1, k), y: 0, z: row.z - TIMING.far * (1 - k) };',
    test: 'tests/warehouse.test.mjs', pattern: 'the show opens on a white void',
  },
  {
    name: 'context plane: the arrows walk the foreground only', file: 'wall/wall.mjs',
    from: 'const framed = state.background.mounted && state.background.framed;', to: 'const framed = null;',
    test: 'tests/flat-wall.test.mjs', pattern: 'an item opened from the context plane walks the plane',
  },
  {
    name: 'context plane: the camera stays put on a step', file: 'wall/wall.mjs',
    from: 'return { order: plane, tiles, centre: centreOnPlaneTile };', to: 'return { order: plane, tiles, centre: () => {} };',
    test: 'tests/flat-wall.test.mjs', pattern: 'an item opened from the context plane walks the plane',
  },
  {
    name: 'context plane: details on zoom replace the plane selection', file: 'wall/wall.mjs',
    from: 'atFloor || offForeground ||', to: 'atFloor ||',
    test: 'tests/flat-wall.test.mjs', pattern: 'an item opened from the context plane walks the plane',
  },
  {
    name: 'edge friction: drift along an edge latches the edge cue', file: 'wall/edge-pan.mjs',
    from: "      if (dx * normal.x + dy * normal.y < PUSH_ALIGNMENT * travel) return { ...base, phase: '' };\n", to: '',
    test: 'tests/edge-pan.test.mjs', pattern: 'edge zoom has to be pushed for',
  },
  {
    name: 'edge friction: sliding along an edge builds push', file: 'wall/edge-pan.mjs',
    from: 'const pressure = l.pressure + (aimed ? normalDelta : 0);', to: 'const pressure = l.pressure + normalDelta;',
    test: 'tests/edge-pan.test.mjs', pattern: 'edge zoom has to be pushed for',
  },
  {
    name: 'edge friction: the dead zone is a flick again', file: 'wall/edge-pan.mjs',
    from: 'export const DEAD_ZONE = 120;', to: 'export const DEAD_ZONE = 32;',
    test: 'tests/edge-pan.test.mjs', pattern: 'edge zoom has to be pushed for',
  },
];

// MUTATION_START=n skips the first n selected cases, to pick a full run up
// where it stopped: the run ends at the first case that is not detected.
const selectedCases = cases.filter(c => c.name.includes(process.env.MUTATION_FILTER || '')).slice(Number(process.env.MUTATION_START) || 0);
if (!selectedCases.length) throw new Error('No mutation matched MUTATION_FILTER');
for (const mutation of selectedCases) {
  const dir = await mkdtemp(path.join(tmpdir(), 'wunderkammer-mutation-'));
  try {
    for (const file of ['clip.mjs', 'index.html', 'README.md', 'lib', 'wall', 'tests', 'scripts', 'package.json']) {
      await cp(path.join(root, file), path.join(dir, file), { recursive: true });
    }
    await symlink(path.join(root, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    const file = path.join(dir, mutation.file);
    const source = await readFile(file, 'utf8');
    const changed = mutation.change ? mutation.change(source) : source.replace(mutation.from, mutation.to);
    if (source === changed) throw new Error(`${mutation.name}: source no longer matches mutation`);
    await writeFile(file, changed);
    const result = spawnSync(process.execPath, [
      '--test', '--test-reporter=tap', `--test-name-pattern=${mutation.pattern}`, mutation.test,
    ], { cwd: dir, encoding: 'utf8', timeout: 60000, maxBuffer: 2 << 20 });
    const output = `${result.stdout || ''}\n${result.stderr || ''}`;
    // Environment/syntax failures do not count as caught regressions.
    const assertionFailed = output.split('\n').some((line) => /^not ok \d+ - /.test(line) && line.includes(mutation.pattern));
    if (result.error || !result.status || !assertionFailed) {
      throw new Error(`${mutation.name}: expected assertion failure was not demonstrated\n${output}\n${result.error || ''}`);
    }
    console.log(`✓ detected ${mutation.name}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
console.log(`${selectedCases.length} regression mutations detected.`);
