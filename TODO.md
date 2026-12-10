# TODO

- **Spiral arrangement: what is still open.** `arrange=spiral` and its dial
  (see the changelog) follow [*Archival Study*](https://www.instagram.com/p/Dc8aszmsFDf/) by Evgeniy Afonin
  (@netzzy on Instagram, afonin.media; [reposted on X by
  @genmediaclub](https://x.com/genmediaclub/status/2128566377468285225/video/1),
  FSA/OWI photographs, Library of Congress). Checked on the bundled
  Psychodeli collection (301 items, three `kaleido` arms, 45 day rings) and
  a 1,793-album music library (three arms, 65 year rings, 275 albums with no
  year on the shelf).
  - **A narrow viewport is not usable.** At 390 px the facet rail stays open,
    the stage is about 170 px wide and items are 6 px tall. The dial shrinks
    to 132 px there and has not been tried by touch.
  - **The dial does not name its arms.** Pointing at a dot names its arm
    under the dial; nothing on the dial itself says which band is which.
  - **The dial is a pointer's tool.** The keyboard walks the tunnel and is
    told the arm, ring and date at each step; it cannot scrub. Nobody has
    used the dial with a screen reader.
  - **In the tunnel the overview still hides cards.** From the mouth a click
    on a card's centre reaches that card for 136 of 301; the dial reaches
    all of them, the tunnel does not.
  - **No one but the author has used it.** That it keeps a person's place is
    shown by tests of the page, not by anyone's experience of it.
  - **Not yet exercised:** the no-date shelf in a browser (unit-tested only),
    the same journey on the flat wall for comparison, an arm facet chosen by
    the reader, and a 3D camera path for the Tour, which is flat-only.
  - **Found while measuring, not the spiral's:** for about two seconds after
    a scope change in the 3D view the page lays out some 120 times a second
    with nothing drawn (`float idle 2s before the spiral` in
    `scripts/perf.mjs`); and a full `--scenario float` session on the music
    library now retains 2,943 nodes against a budget of 2,000, though the
    spiral steps repeated four times retain nothing more
    (`scripts/perf-retain.mjs`). See `docs/PERF.md`.

- **Live HTML design workbench (specified; not implemented).** Start with the
  two-application capability spike in [the spec](docs/LIVE_HTML_WORKBENCH.md),
  then local side-by-side previews and revision-bound agent feedback.
  Keep this separate from the spatial HTML-in-Canvas Phase 3 renderer work.

- **Details on zoom: off by default, to revisit.** Switched off by Andy,
  2026-11-14: "the auto-detail view on zoom in isn't working, can we disable
  that and todo revisiting".
  - **What it is.** On the flat wall, zooming in until one cover fills more
    than half the free view opened that item in the detail pane as a preview,
    with no click ([docs/ZOOM_DETAIL.md](docs/ZOOM_DETAIL.md)). On since 0.1.0.
  - **Where it stands.** The code and its tests are kept. `?zoomdetail=on`
    switches it on; without that, a zoom opens nothing and a click opens an
    item as before.
  - **Not yet known.** What went wrong was not recorded or reproduced when it
    was switched off: which wall (an embedded one, such as Session
    Cartographer's image wall, or a full page), and whether the pane opened
    when it was not wanted, opened on the wrong item, covered what was being
    looked at, or failed to open. Find that out first, on the wall where it
    happened, before changing the rule.
  - **To bring it back.** Fix what that turns up, then decide whether it
    returns as the default or as a setting.
  - **Where it lives.** `wall/zoom-detail.mjs` (the rule), the "Details on
    zoom" block and the `ZOOM_DETAIL` switch in `wall/wall.mjs`,
    `tests/zoom-detail.test.mjs`.

- **Card shape: what the floating-space fix left (backlog).** A floating card
  is now drawn at its image's shape (`contained` in `wall/float-space.mjs`,
  `shapeLayout` and `noteImageShape` in `wall/float-view.mjs`), after Andy
  reported stretched images on the Mountain view of Session Cartographer's
  image wall, 2026-11-15. On that wall 335 of 345 cards were off their
  image's ratio by more than 3% before, and none after. Left:
  - **The arrangement is not redone from measured shapes.** A card without
    `dims` is fitted inside its 4:3 box, so a mountain row keeps gaps. Redoing
    rows as images arrive would move cards under the pointer; a redo on the
    next deliberate re-arrangement would not.
  - **A plain-string `dims` is still ignored by the flat wall and the
    similarity map.** `wall/layout.mjs` and `wall/similarity-layout.mjs` read
    `props.dims?.[0]`, which on a string is one character, so only the list
    form shapes their tiles. `statedAspect` in `wall/float-space.mjs` reads
    both.
  - **Stacks and the flat wall were not checked for the same stretch.**
  - **A card that only ever has a far tile** is shaped from 64 px, good to
    about 4% on that wall. A near tile corrects it.
  - **A very tall or very wide strip can lose its stated shape.** `imageShape`
    takes the stated `dims` only when the tile reading agrees within 10%
    (`READING_TOLERANCE`). On that wall after 0.5.1, a 390×7342 image read
    0.047 from a far tile about 3 px wide against a stated 0.053, 11% apart,
    so the card followed the reading and was drawn 11% narrow: 1 of 471
    cards. The tolerance should widen as the tile's short side gets fewer
    pixels; one pixel of a 3 px side is a third.

- **Showcase: the collection flows through the visible slots (backlog).**
  Parked by Andy, 2026-10-18, when its ▶ button left the header: "nice idea,
  can go in backlog".
  - **The idea.** A presentation mode. On a zoomed-in wall, cards overlay the
    visible tiles and crossfade through the rest of the collection in review
    order, one slot at a time, never repeating an item already on screen. The
    wall beneath is untouched: pan and zoom keep working, a card click opens
    the item, and switching it off removes every card. With Tour (⟳), which
    moves only the camera, it makes a kiosk.
  - **Why it was parked.** It ran only on the flat wall with no item open. In
    3D, the hallway, or with the detail pane open, ▶ became ⏸ and nothing
    moved, which reads as broken.
  - **To bring it back.**
    - Make it work wherever its button shows, or show the button only where it works.
    - Make the start visible: the first crossfade came one interval (1.6 s) after the press.
    - Give it a place that does not cost a header slot on phones.
  - **The last implementation is in commit 226c446.**
    - `wall/wall.mjs`: the `showcase` block and the `p` key.
    - `wall/wall.css`: the `.flow-plane` and `.flow-card` rules.
    - `index.html`: the `#flow-plane` element.
    - `tests/flat-wall.test.mjs`: the test "showcase flows the rest of the collection through the visible slots and leaves the wall untouched".
    - `?flow=<ms>` set the interval.
