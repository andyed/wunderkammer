# Contributing to wunderkammer

wunderkammer shows a collection of images from one JSON document: a wall that
pans and zooms, facets, a hallway, 3D arrangements and side-by-side
comparison. Pull requests are welcome. This page covers setup, the checks to
run, and where outside help is most useful.

## Set up and run the tests

You need Node 22 or newer.

```bash
git clone https://github.com/andyed/wunderkammer.git
cd wunderkammer
npm install
npx playwright install chromium
npm test                          # unit and browser tests
node scripts/check-public.mjs     # the public-tree gate
```

To look at it while you work, `npm start` serves the wall at
`http://127.0.0.1:4173`. With no configuration it needs a collection to show;
copy a template from `examples/` to `wunderkammer.config.json` and fill in your
paths. That file is yours and is never committed.

Notes on the tests:

- About half the test files drive a browser through Playwright. The rest are
  plain Node and run in seconds; name them to run a few:
  `node --test tests/collection.test.mjs tests/facet-model.test.mjs`.
- `tests/spatial-drawable.test.mjs` needs Chrome Canary and skips without it.
- The Python indexers in `scripts/` have their own tests (`tests/test_*.py`).
  You only need them when you change an indexer.
- CI runs the public-tree gate and the pure-logic tests. Browser tests run on
  your machine, so say in the pull request that you ran them.

## Where things are

| Path | What it holds |
|---|---|
| `wall/` | The viewer: static HTML, CSS and ES modules, no build step |
| `wall/collection.mjs` | Validation of the collection document |
| `wall/spatial/lib/` | Rendering primitives vendored from [muriel](https://github.com/andyed/muriel) |
| `serve.mjs`, `lib/`, `adapters/` | The optional local server and its sources (Obsidian, TiddlyWiki, image folders, music) |
| `clip.mjs` | Command-line capture of a page into a collection |
| `scripts/` | Indexers, performance runs and the gates |
| `docs/` | The contract and design notes |

Read these before changing behaviour:

- [docs/CONTRACT.md](docs/CONTRACT.md): the collection document, observations
  and what the wall hands back
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): state and transitions
- [docs/PERMALINKS.md](docs/PERMALINKS.md): how a URL restores a view
- [docs/PHILOSOPHY.md](docs/PHILOSOPHY.md): what motion and context are for

## Rules a change must keep

These are the invariants from [AGENTS.md](AGENTS.md), which has the reasons.

- **The wall never edits an item.** View state and saved links annotate a
  collection; they are not part of it.
- **Item-derived text reaches the page through `textContent` only.** Titles,
  notes, tags and facet values come from third parties or models. No
  `innerHTML` for them, anywhere.
- **A collection document is untrusted input.** Do not widen an accepted link
  or image scheme without a test that the dangerous one is still refused.
- **Item identity is `url`, then `id`.** Saved piles and links depend on it.
- **Readable text meets a contrast ratio of at least 8:1.** Compute it.
- **Do not edit `wall/spatial/lib/` here.** Change it in muriel, then run
  `node wall/spatial/lib/sync.mjs --pull`.
- **The public-tree gate passes.** `scripts/check-public.mjs` refuses machine
  paths, local configuration and media nobody chose to publish. A new image
  or video in the tree needs an entry there, so ask first.

When you add a safety check, add a case to `scripts/check-mutations.mjs` that
removes the protection and shows the test failing
(`npm run test:mutations`). A check that has never failed has not been shown
to work.

## Where help is wanted

Issues labelled `help wanted` or `good first issue` are scoped for someone
outside the project. The most useful contributions come from setups the
maintainer does not run day to day:

- Firefox and Safari. Development happens in Chrome.
- Windows and Linux, for the server, the indexers and the capture tool.
- Touch screens, trackpads and keyboards without a mouse.
- Screen readers and keyboard-only use.
- Collections unlike the examples: very large, very small, mostly text, or
  with unusual aspect ratios.

Found a bug? Open an issue with the browser and version, what you did and what
you saw. A link that restores the view helps, as does a small collection
document that shows the problem. Remove private paths and titles first.

Planned work is tracked by the maintainer outside GitHub issues. An issue is
the right place for a bug report or a proposal.

## Pull requests

- Branch from `main` and keep one topic per pull request.
- Commit messages follow Conventional Commits: `type(scope): message`, for
  example `fix(facets): keep the count when a group is empty`.
- Run `npm test` and `node scripts/check-public.mjs` before you push.
- For a visible change, attach a before and after screenshot.
- Say which browser and operating system you tested on.

## License

Contributions are released under the [MIT license](LICENSE), like the rest of
the project.
