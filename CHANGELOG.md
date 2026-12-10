# Changelog

## Unreleased

Live links gain `arrange=spiral`; a 0.5.1 wall refuses it. The collection
document is unchanged.

- **Spiral.** A new arrangement in the 3D view: a tunnel into the past,
  inspired by [*Archival Study*](https://www.instagram.com/p/Dc8aszmsFDf/) by Evgeniy Afonin
  ([@netzzy](https://www.instagram.com/netzzy/) on Instagram,
  [afonin.media](https://afonin.media)), seen as
  [reposted on X by generativemedia.club (@genmediaclub)](https://x.com/genmediaclub/status/2128566377468285225/video/1).
  That piece moves the FSA/OWI photographs (Library of Congress, 1935–1944)
  through several 3D arrangements, one a tunnel of concentric arcs with a
  wedge for each subject category. Each
  value of one facet is an arm of the tunnel wall (the first facet, in facet
  order, that is not a time and has at most six single values), and each
  day that has items is a ring, the newest at the mouth. A collection with
  no capture days gets a ring per year, or per decade: the finest time any
  item carries, one unit for the whole spiral. The arms turn with depth. A
  longer break is a longer step, by its logarithm, so depth is the order of
  rings and not a time scale. Items without that time stand on a shelf under
  the mouth. Up, Down, PageUp and PageDown
  follow an arm through time; Right goes clockwise around a ring
  and Left anticlockwise. Opening an
  item remembers where the camera stood, and closing the item puts it back
  there with the item still selected; moving the camera by hand while the
  item is open keeps the new place instead. [TODO.md](TODO.md) lists what a
  narrow screen still lacks.
- **The spiral's dial.** The tunnel cannot show every ring at once: seen
  from its mouth, near rings cover far ones. So the spiral has a second view
  of itself in the corner, drawn flat. Every item is a dot in its own
  colour, at its own angle around the tunnel, with its ring as the radius:
  the newest at the rim, the oldest toward the centre, and nothing covering
  anything. The dial shows where the camera is in time, the selected item,
  and the items opened so far, joined in order. A click on a dot flies to
  that item. A drag travels through time, looking at the tunnel wall under
  the pointer. Pointing at a dot rings its card in the tunnel and names it
  under the dial; pointing at a card rings its dot. A dimmed item's dot dims
  with it and cannot be picked.
- **A beacon for a selected item too small to see.** When the selected or
  pointed-at card is under 30 px tall on screen, a ring is drawn around its
  place over everything else, so it can be found from the overview, behind
  other cards included.
- **Fit frames a deep arrangement's near end.** Fit centred the spiral and
  then raised it above the toolbar, which moved its mouth, the nearest and
  largest part, further than its middle: the top arm's label left the stage.
  For the spiral, Fit now tests the raised camera itself.
- **Performance tests for the spiral** (`docs/PERF.md`, "Spiral and its
  dial"). `scripts/perf.mjs` gains seven spiral rows with budgets, a control
  idle row, the GPU's name in every run, and `--gpu` for headless Chrome on
  the machine's own GPU. `scripts/perf-layout.mjs` times every arrangement's
  layout by collection size. `scripts/perf-retain.mjs` repeats a whole
  spiral session and fails if the page holds more each round. Ten mutations
  (`MUTATION_FILTER='spiral'`).

## 0.5.1 — 2026-11-15

The collection document and live links are unchanged. All 531 tests pass, and
all 256 mutation cases are detected.

- **A floating card is drawn at its image's shape.** The 3D view shaped each
  card from `props.dims`, assumed 4:3 without it, clamped the ratio to 0.3–4,
  and drew the image across the whole card, so an image of another shape was
  stretched. Once a card's tile has loaded, the card now takes the image's
  shape inside the place the arrangement gave it; on the mountain it keeps
  its foot on the slope. A plain-string `dims` (`"1600x900"`, not in a list)
  now shapes a floating card too; it was read one character at a time and
  ignored. [docs/CONTRACT.md](docs/CONTRACT.md) says what `dims` does. Six
  mutations (`MUTATION_FILTER='shape:'`), each caught.

## 0.5.0 — 2026-11-15

Live links gain `arrange=mountain`, and `front=` now goes with it as well as
with `arrange=cloud`; a 0.4.0 wall refuses `arrange=mountain`. All 524 tests
pass, and all 250 mutation cases are detected.

- **Mountain.** A new arrangement in the 3D view, after Data Mountain: the
  items climb a slope in justified rows, the front of the order nearest and
  largest, each row behind further, higher and smaller. `front=<dimension>`
  orders it, as it orders the cloud. Hovering a card lifts it off the slope
  toward the camera on a stick that runs back to its place, and it stays out
  until another card is hovered or Escape. Left and Right walk a row; Up,
  Down, PageUp and PageDown travel the slope row by row, the camera keeping
  its side. Eleven mutations (`MUTATION_FILTER='mountain:'`), each caught.

## 0.4.0 — 2026-11-14

The collection document stays version 1 and gains one optional clip field,
`video`; a 0.3.0 wall refuses a document that uses it. Live links gain
`arrange=sphere`, `facing=`, `cap=` and `zoomdetail=on`; a 0.3.0 wall refuses
`arrange=sphere` and ignores the other three. One default changes: zooming
into a cover no longer opens its details, which `zoomdetail=on` restores.
All 514 tests pass, and all 239 mutation cases are detected.

- **Details on zoom is off by default.** Zooming into a cover on the flat wall
  no longer opens its details by itself; a click opens them as before.
  `?zoomdetail=on` switches the behaviour back on. It was not working in use,
  and [TODO.md](TODO.md) lists what to settle before it returns.
- **Sphere.** `?view=float&arrange=sphere` puts every item on a sphere, a
  colour globe: the lightest items at the top, the darkest at the bottom, hue
  around. The seats are a Fibonacci lattice, so the cards cover the surface
  evenly and never stack. Positions are therefore ranks: items fill latitude
  bands in lightness order, and within a band they run around in OKLCH hue
  order from the collection's emptiest hue, greys first. Items without a
  palette wait on a shelf below; a collection with no palettes at all fills
  the sphere in the order given. Sphere sits after HSL under Arrange by.
  - The cards lie on the surface instead of turning to the camera.
    `facing=in` turns them toward the centre, a bowl you look into, and
    `cap=<degrees>` (up to 120) opens the sphere toward the camera. Two menus
    in the toolbar set both while Sphere is chosen, and exact links keep
    them.
  - A card that shows the camera its back is not drawn, and a click or an
    arrow key passes over it. Flying to a card lands in front of its face.
  - Cards turn onto the surface and back off it as they travel between
    arrangements.
  - `sphereSlots(n, { radius, cap, facing, centre, axis, up })` in
    `wall/float-space.mjs` returns the seats as positions, quaternions and
    normals, for scripts that place cards themselves. `faceQuaternion` and
    `sphereRadius` come with it.
  - Three mutations (`scripts/check-mutations.mjs`), each caught.
- **The demo plays video.** The Psychodeli example adds 12 loops recorded in
  Psychodeli+ (480 px, about 4 s, 8.8 MB in all) to its 289 frames. Its
  comparison is scoped to stills (`kind: image`), so both observations keep
  their figures.
- **Video items.** A clip may name a `video`. The 3D wall, Stacks, the
  floating space and the aisle play it in place of its cover, muted and
  looping; the detail pane plays it with controls.
  - Each video is its own quad laid over its tile every frame, drawn just in
    front of it, so the tile atlases are untouched and the cover stays the
    poster.
  - The nearest 24 videos in view and facing the camera play (on the
    Sphere, the far side spends none); the rest hold their poster. A
    presented frame asks for a render, so the on-demand views draw at the
    video's rate and an idle view draws nothing.
  - `seek(t)` holds every video in view at its own phase of a shared clock
    and resolves once each has the frame, for seeked captures.
  - `scripts/still.mjs`, and so `show-collection.mjs`, answers byte ranges
    and serves `.mp4` and `.webm`; without ranges a browser cannot seek a
    video.
  - In the warehouse, the copied racks play their covers' videos too, each
    copy at its own phase, while the show runs.
  - `scripts/warehouse-video.mjs` holds every video on the capture's clock,
    so loops run at their true speed however long a frame takes to shoot.
    `--videos` sets how many play at once (64 by default); `--no-caption`
    leaves out the show's caption, for a plate that gets its words in an edit.
- **Drawable cards are on in Chrome 157.** Chrome 157 ships HTML-in-canvas
  without a flag, so the spatial view there draws its near tiles from live
  cards. The wall's code did not change. `tests/spatial-drawable.test.mjs`
  passes 8 of 8 on stable 157 and on Canary 160, and the README no longer
  lists it as failing. The hit-testing probe that held back retiring the DOM
  card pool passes on both builds when the card host sits above the WebGL
  canvas: [HTML_IN_CANVAS_RESULTS.md](docs/HTML_IN_CANVAS_RESULTS.md#7-p08-re-run-2026-11-13).
- **The Stacks view no longer moves by itself as covers arrive.** In Chrome
  157 and later, a collection whose covers are sprite-sheet cells selected an
  item and moved the camera while loading, with nobody at the keyboard: each
  arriving page repainted some cards, and a partial repaint is how a
  find-in-page match is recognised. Find is now armed only after those covers
  have landed and the cards have gone 400 ms without a repaint. Two tests in
  `tests/spatial-drawable.test.mjs` cover it; each fails with its half of the
  change removed.
- **An open stack hides the other stacks.** A stack opens on a plane in front
  of the rest, and the rest used to stay drawn underneath: they showed through
  the gaps between the open stack's tiles, and a click on one of those slivers
  closed the stack being read and opened another. They are now hidden while a
  stack is open, as their labels already were, and return when it closes. A
  scope change made in between still applies. Three mutations
  (`scripts/check-mutations.mjs`), each caught.
- **Same-sized tiles in an open stack agree about their label.** Where near
  tiles are drawn from cards (Chrome 157 and later) they show a title band,
  and the 14 cards nearest the camera, which are real elements, hid theirs
  until hover. Same-sized neighbours disagreed about having a label. Those
  cards now show the band too; the editor link still appears on hover or
  selection. An item whose cover is a sprite-sheet cell drew its near tile
  from the sheet, with no band; once its card has the cover, the near tile is
  drawn from the card too, so a sheet-covered collection is labelled the same
  way. Far tiles stay the bare cell: at that size the label goes. Two
  mutations (`scripts/check-mutations.mjs`), each caught.
- **One bad cover no longer stops the 3D view.** Chrome taints a canvas when
  it draws an SVG image containing a `foreignObject`, whatever its origin. A
  harvested page with such a cover tainted the tile atlas, every later
  texture upload threw, and the view stopped responding 30 to 60 s after
  load. `/api/proxy` now refuses that SVG (415) and the item goes without a
  picture. A local cover or one in a static collection never passes the
  proxy, so the tile atlas now checks each image itself and refuses one that
  would taint it. With drawable cards the item's near tile is drawn from its
  card instead; its far tile, and both tiles in a browser without drawable
  cards, stay empty. Five mutations, all caught.
- **Find-in-page ignores cards repainting for their own reasons.** A repaint
  of some cards is the only signal a find match gives, and three other things
  produce it: an animated cover (every frame), a cover still loading or just
  landed, and the repaint that follows the wall's own capture of a card.
  Each moved the camera with nobody at the keyboard. An animating card is
  now left out of find, a card does not answer while its cover loads or for
  3 s after, nor for 3 s after a capture. Find arms once the answering cards
  are quiet, where a wall with an animated cover used never to arm. A cover
  counts as loading until its load event has been handled, not until the
  image reports complete: the card can repaint in between, and about one
  late cover in eight was read as a match. Six mutations
  (`MUTATION_FILTER='restless:'`), each caught.
- **Labels follow size.** A tile wears its title band only while the title
  reaches 7 CSS px on screen; below that the band was a smear across the
  picture, and the tile is now the bare cover with the title on hover. The
  pool's cards follow the same rule, and tiles that cross the line are
  redrawn in place. An open stack answers once, from its median member, so
  rows a few pixels apart in height never disagree. Chrome 157 and later;
  elsewhere titles were already on hover only. Four mutations
  (`MUTATION_FILTER='label cutoff'`), each caught.
- **A big stack stays sharp when it opens from far back.** A tile got its
  256 px near slot only within a fixed distance of the camera. A large stack
  fitted into a small pane sits beyond it, and its tiles were 64 px far tiles
  drawn two or three times that size, without the title band. While a stack is
  open the near tier now reaches as far as its tiles are drawn larger than a
  far tile holds. One mutation (`scripts/check-mutations.mjs`), caught.

## 0.3.0 — 2026-10-20

The collection document is unchanged and stays version 1. Live links gain
`view=warehouse`, `lit=`, `frame=evidence` and `front=`; a 0.2.0 wall refuses
`view=warehouse` and ignores the other three.

- **A wall from Apple Photos.** `scripts/photos-collection.py` reads a Mac's
  Photos library read-only (through osxphotos) and writes a tidy collection
  of one subject, about 150 photos.
  - It finds photos by Photos' labels, its captions, a named person or pet,
    an album or a keyword.
  - It leaves out screenshots, photos shared with you, pictures with no
    camera behind them and low scores. With `--animal`, it also leaves out
    photos where Apple's Vision framework finds the animal only as a speck.
  - It keeps one shot per moment and spreads the rest across the months.
    `selection.json` says why each photo was left out.
  - Images carry no metadata, and place names go in only with `--places`.
  - `scripts/show-collection.mjs` serves any local collection document and
    prints its wall, warehouse and comparison links.
  - `warehouse-video.mjs --walk` now turns to the left wall and slides
    along it, as the long reel does, and stops short of the hall's dark far
    end. `--tour <seconds>` pans over every cover instead: along the left
    wall, round, and back along the right, each wall filling the frame.
- **Sharper covers in small collections.** The aisle and the comparison walls
  draw covers into 256px atlas cells for up to 400 distinct covers, and
  128px cells above that, so a pet's 150 photos stay sharp up close. Atlas
  memory stays within the 128 MiB the 1,793-album library already takes.
  - Six mutations (`scripts/check-photos-mutations.py`), each caught.

- **The image warehouse.** `?view=warehouse` opens the aisle with "Cats.
  Lots of cats." played over it once: rows of the aisle's racks, five lanes
  wide, rush out of a white void while the camera drops into the entrance;
  then the lights go down, the extra rows sink through the floor, and the
  aisle is exactly as `view=aisle` opens it, ready to browse. The caption
  uses the collection's nouns. It plays once (the address becomes the exact
  aisle link), any touch or key ends it, and reduced motion skips it. The
  skill names it for agents, with "matrix guns view".
  - `scripts/warehouse-video.mjs` renders the same frames, seeked one by
    one, to an MP4, with an optional walk down the aisle and a sidecar
    holding the exact link of the last frame.
  - The aisle's scene now carries a fog too far away to show, so the show
    can pull it in without recompiling every material.
  - `MUTATION_FILTER=warehouse` holds seven mutations, each caught.
- **The arrow keys walk an item opened from the context plane.** Left and
  Right step through the plane's items outside the scope, Up and Down move
  through its grid, and the camera brings each one under the pane. The pane's
  ‹ › bar counts the item's place in that walk.
- **Edge zoom takes a push.** A drag zooms only after 120 px of travel aimed
  into an edge, past the edge cue. Drift along an edge while panning never
  adds up to a zoom.
- **A far tile no longer draws its placeholder after its cover loaded.** When
  four or fewer covers landed between atlas uploads, three.js r169's
  `copyTextureToTexture` could write a far tile into the near atlas, or into
  no texture, so the tile showed its placeholder until a later whole-atlas
  upload repaired it (mrdoob/three.js#33153, fixed in r184). `index.html` and
  `wall/compare.html` now load three 0.186.1. The vendored muriel lib is
  unchanged: r170–r186 needed no code changes in it or in the 3D views.
- **Stills.** `node scripts/still.mjs --collection <doc> --view '<link keys>'
  --size 1600x900 --out view.png` takes a still of a view, for a slide, a
  post or a document. It also writes a sidecar JSON with the exact link, the
  camera, the items in scope and lit, and the versions that drew it. It
  refuses, writing nothing, when the collection or the link is refused or
  the view never settles.
  - `?chrome=none` shows the stage alone.
  - `window.wunderkammer.whenStill()` resolves when the picture is final:
    every cover landed, nothing moving, every flat-wall tile in view drawn.
    "View ready" only meant the link was restored.
  - It covers the flat wall and the floating space so far.
  - `lit=<key>`, repeated once per item, lights exactly those items. The rest
    of the scope recedes in place, in the floating space and on the wall, and
    Esc puts the set out. The set is kept in the view (`ui.lit`), so exact and
    live links carry it.
  - `frame=evidence` brings the camera in on the lit items, a narrowed scope
    or a pinned highlight. The exact link keeps the camera it made, and a link
    with nothing to frame is refused.
  - The figure: a band under the stage with the page's counts as the
    headline, a legend with counts and a note on the view, and group names
    on the wall.
    - `--title` and `--label` (`title=`, `label.lit=`, `label.rest=`,
      `label.group.<name>=`, `label.across=`…) override its words, never its
      numbers, and the sidecar records whose words are whose.
    - Text that does not fit fails the shot, except the note on the view,
      which shortens.
  - Every readable text box is measured against the shot's own pixels; under
    8:1 the shot is refused (`--allow-low-contrast` records it instead).
  - `arrange=cloud`: the collection as a cloud with the evidence in front.
    - The lit items, else the scope, spiral out from the middle, closest and
      largest.
    - The rest recede behind, smaller and dimmed.
    - The figure's note says what decided the order.
    - `front=<dimension>` orders it within those tiers: `front=captured`
      latest first, `front=chroma` most saturated first, `front=-captured`
      earliest first. Exact and live links keep the order.
  - [SHOTS.md](docs/SHOTS.md) has the shot model and the build order:
    brushing by identity, framing on the evidence, captions from the page's
    counts, and camera angles. Interactive embeds are deferred.
- **No item dropdown in the 3D views.** The floating space and the aisle each
  carried an Item dropdown ("Choose an item…") and an Inspect button that every
  visitor saw and almost none needed. Both are gone. When 3D graphics fail, the
  status offers a button to the flat wall, which holds every item.
- **Arrow keys move through the floating space along its axes.** → and ← move
  the selection to the next item along the axis that points that way on
  screen, ↑ and ↓ along the next, Page Up and Page Down in depth; each move
  flies to the item without opening it, and Enter opens it. A callout beside
  the item, in the selection ring's green, gives its title and where it sits
  in the arrangement's terms ("L 0.34 · magenta", or the Axes dimensions), and
  a hidden live region says the same to a screen reader. `/` opens a jump box:
  type part of a title, Enter flies to the first match. Shift+arrows orbit, as
  plain arrows did. On the 297-item demo, best-path arrow presses reach an item
  in a median of 9 (the old `[ ]` stepping: 75); 3 isolated items have no arrow
  path in yet and are reached by jump or click.
- **Arrow keys walk the aisle's racks.** A rack walks as a U that matches the
  screen: → goes deeper along the left wall, crosses at the far end and comes
  back along the right; ← runs it backwards. ↑ and ↓ change row, Page Up and
  Page Down change rack. Each move faces the cover's wall from across the
  aisle; a ring marks the cover and a callout gives its title, rack, wall, row
  and column, and the live region says the same. `/` jumps to a title, Enter
  opens, Shift+arrows turn. Every one of the demo's 297 covers is reachable,
  in a median of 11 best-path presses (`[ ]` stepping: 75).
- **Drawable cards draw again in Chrome Canary.** With the experimental
  `CanvasDrawElement` flag on, the near tiles are meant to be drawn from live
  cards, so their titles stay findable. Canary 158 renamed the canvas opt-in
  from `layoutsubtree` to `content="drawable"`, and under the old name no card
  ever drew: the tiles fell back to cover images after about two seconds. The
  card host now sets both, which works on builds from either side of the
  rename. [HTML_IN_CANVAS_RESULTS.md](docs/HTML_IN_CANVAS_RESULTS.md).
- **The ▶ showcase button is gone.** It acted only on the flat wall with no
  item open: in 3D, the hallway or beside the detail pane it turned to ⏸ and
  nothing moved. The idea, cards crossfading the rest of the collection
  through the visible tiles, is parked in [TODO.md](TODO.md) with what it
  would take to bring back, and the `p` key and `?flow=` interval go with it.
- **3D opens the floating space in Axes.** The 3D button used to open the
  stacks, facet groups as piles whose positions repeat the flat wall's group
  headings. It now opens Axes with the collection's time across, lightness up
  and hue in depth, so the first 3D view shows each item's colour on the
  timeline. The stacks are the last entry in the Arrange by menu, Axes ·
  OKLab · OKLCH · HSL · A–Z · Stacks. They keep that menu in a strip below
  them, and the 3D button and `3` key reopen whichever 3D view was last used.
  The separate ✺ button is gone, which frees a 40 px slot in the phone
  header row. `?view=3d` links and saved piles still open the stacks; a
  `?view=float` link that names no arrangement now opens Axes instead of
  OKLab.
  [SPATIAL.md](docs/SPATIAL.md#the-3d-entry).
- **A mark and wordmark.** One wall of the aisle, a rack of tiles each in its
  own hue, dimmed but for one gold tile, beside the lowercase word in Geist. The wall page shows the rack before
  the collection's title, the comparison page's header shows the full
  wordmark, both pages have a favicon, and the README leads with it. Outlined
  SVGs in `wall/brand/`, rebuilt by `scripts/build-brand.py`.
  [BRAND.md](docs/BRAND.md).
- **Sideways scroll is a walk in the 3D hallways.** In the wall page's aisle and on
  the comparison page's walls, a sideways wheel or trackpad scroll moves along
  the aisle, as the Walk aisle slider does, and the travel is kept in the link
  and across Back/Forward. A view turned toward a wall keeps its angle as it
  passes. Vertical scroll is still a zoom, and each gesture keeps the axis it
  starts on. [AISLE.md](docs/AISLE.md#sideways-scroll).
- **The aisle's rack labels use the collection's nouns.** `album-walls.mjs`
  had kept "items" in the label it builds for each rack; it now reads the
  nouns too, and the overlay and item list show that one label, its count
  grouped as on the comparison page ("1,234 albums").
- **A level button row on phones, with every button in view.** On a touch
  phone the header's view, Fit and link buttons are all 40×44 on
  one centre line; only ▥ and ↗ were 44 px tall before. Pinch zooms in every
  view, so − and + are left off the row there, and every button fits a
  375 px screen without the sideways scroll. Desktop keeps − and +.
- **A reused demo build keeps its sprite-sheet pages.** `scripts/build-demo.mjs
  --reuse-corpus` copied the published `media/` but not `sheets/`, the pages
  the covers come from, and still reported success; a sync with `--delete`
  would have removed them from the live demo. It now copies `sheets/` too, and
  the build fails, writing no `collection.json`, when the collection names a
  file on the demo's site (`--site`) that the output lacks, or names none.
  `collectionImages()` in `wall/collection.mjs` lists the files it checks,
  and `scripts/validate-collection.mjs` now reads the same list.
- **A facet value that slides under a still pointer no longer replaces the
  pinned lens.** Typing in a facet's search box re-renders its values, and
  Chrome sends `pointerenter` to whichever one lands under a parked mouse.
  The brush took that as a hover and showed the new value until the pointer
  moved away. Previews from the pointer now start on its first move or press
  inside a value. The facet-view test that checks this read the lens before
  Chrome's hover update and failed about 1 run in 30.

All 479 tests pass, and all 212 mutation cases are detected.

## 0.2.0 — 2026-10-18

The collection document gains one optional field, `ui.nouns`, and stays
version 1. A 0.1.0 wall refuses a document that sets it.

- **Get it from the release tag.** No package is published to a registry,
  so the contract, the skill and the 0.1.0 notes below now point at the tag
  on GitHub, a static host serving a checkout of it, or the live demo.
  jsDelivr's GitHub route serves a tag's modules, not its pages.
- **An agent skill and a command-line check.** `skills/wunderkammer/SKILL.md`
  tells an agent when to use Wunderkammer, the steps from document to link,
  and the traps; `npx skills add andyed/wunderkammer` installs it.
  `scripts/validate-collection.mjs` checks a collection, and its
  observations, the way the pages will read them: every problem with its
  path, missing local cover files, and the figures each claim will show.
  `tests/skill-example.test.mjs` keeps the skill's examples valid.
- **Floating space** (✺, `?view=float&arrange=oklab|oklch|hsl|az`). The whole
  corpus floats in 3D, placed by each item's dominant colour in OKLab, OKLCH
  or HSL, or shelved A–Z. Search and facets dim items in place. Click flies to
  an item and opens it; the item menu, `[ ]` and Fit reach everything without
  camera skill. Permalinks carry the arrangement and the camera.
  [SPATIAL.md](docs/SPATIAL.md#the-floating-space).
- **Floating space: Axes** (`?view=float&arrange=axes&across=…&up=…&depth=…`).
  Each axis carries a chosen dimension: lightness, chroma or hue of the
  dominant colour, or an attribute (capture date, year, a ranked or
  categorical facet as labelled planes). Missing values wait in labelled
  slots, greys get their own hue slot, and declumping never moves an item off
  its attribute value. [SPATIAL.md](docs/SPATIAL.md#axes-a-chosen-dimension-on-each-axis).
- **3D covers draw at their real brightness.** The vendored muriel tile
  shader drew every GPU tile about 2.2 gamma dark (on the Psychodeli example,
  0.43× the cover's brightness; dark covers went black), and a tile at a
  multiple of the atlas's column count could show part of its neighbour.
  Both are fixed upstream (muriel `99ea62b`) and re-vendored; the floating
  space no longer patches them itself.
- **The static demo's aisle starts again.** `scripts/build-demo.mjs` left
  out every `comparison-*` file, including `comparison-copy.mjs`, which the
  aisle's wall labels come from since the wording change. The demo's
  `?view=aisle` got a 404 on that import and stayed on the flat wall. The
  build now ships that one file and still leaves the comparison workbench
  out; `tests/demo-bundle.test.mjs` builds the demo and follows every import
  its page can reach.
- **Counts use the collection's own nouns.** The wall's count, the aisle's
  rack labels, the floating space's status line and the group labels read
  for assistive technology now say what the collection calls its items
  (`ui.nouns`, "albums" for a music library, otherwise "items"), singular for
  one: "31 of 31 cats", "2000s · 1 cat". The wall's count used to say "clips"
  for every collection. One rule, in `wall/nouns.mjs`, serves these and the
  comparison page.
- **The comparison page's wording follows the collection.** The "Local
  spike" badge is gone. The walls say "Walls", "items" and "groups" unless
  the collection names its items with the new `ui.nouns` field. A music
  library, whose clips are all `kind: "album"`, keeps "Album walls", covers,
  racks and albums. The Starting point menu lists only the music comparisons
  whose attributes the collection has, and is hidden when none apply.

Known issue, unchanged from 0.1.0: the experimental browser test Canary A2
(HTML-in-canvas behind a flag) fails. The other 417 tests pass, and all 130
mutation cases are detected.

## 0.1.0 — 2026-10-18

First public release.

- **Collection document** (`wunderkammer.collection`, version 1). A strict
  validator lists every problem with its path. The wall loads a document
  from `?collection=<url>`, from a `wunderkammer-collection` meta tag, or
  through `mount(element, collection)`, and needs no server.
- **Sprite-sheet covers.** A collection can name a few sheet pages instead of
  one file per image, with each image's own file as the fallback.
  `scripts/collection-sheets.py` packs them.
- **Comparison** (`wall/compare.html`). It compares two to six groups, shows
  counts or shares in an exact matrix, and walks the groups as racks of
  album walls.
- **Observations** (`wunderkammer.observations`). Claims cite matrix cells or
  items, the page computes their figures, and selecting a claim lights its
  evidence. Citations that do not resolve are shown, not dropped.
- **Hand-back.** `window.wunderkammer.export()` returns scope, focus,
  highlight and the exact items on the wall, or the evidence packet on the
  comparison page.
- **Runs from a sub-path.** The wall is `index.html` at the repository
  root, with relative asset paths, so a static host can serve a checkout of
  the tag at any sub-path. Pages need HTML served as `text/html`, which
  jsDelivr does not do; it serves the modules only. `mount()` finds the page
  with no `wallUrl`, and the comparison page links back to it.
- **Local server.** `serve.mjs` serves Obsidian vaults, TiddlyWiki, image
  folders and music libraries, with saved piles and compact links.
- **Public-tree gate.** `scripts/check-public.mjs` checks the tree in CI.

Known issue: one experimental browser test, Canary A2 (HTML-in-canvas behind
a flag), fails. All other tests pass, and all 70 mutation cases are detected.
