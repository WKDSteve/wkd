# wkd

wkd -- the website of one workshop: the `.nvim` plugin family and the native apps next to
it. Everything on the site — taglines, status, ASCII banners, icons, docs listings, commit
counts, the activity stream — is read from the repositories at build time. Nothing about a
plugin or an app is written twice.

Live: <https://wkdsteve.github.io/wkd/>

## Two skins, one content layer

| Skin               | Path         | Look                                                                                         |
| ------------------ | ------------ | -------------------------------------------------------------------------------------------- |
| `modern` (default) | `/wkd/…`     | Editorial brutalism: hairline grid, one acid accent, oversized variable type, `light-dark()` |
| `tui`              | `/wkd/tui/…` | The site as a Neovim window: statusline, sidebar, cmdline, 16-colour terminal palette        |

Both skins are built statically from the same collections. The switcher is a plain link to
the same page in the other skin; `src/scripts/prefs.ts` remembers the choice in
`localStorage` and rewrites internal links on later visits (no redirects, no flash).

## Areas and addresses

| Area                           | Address                     | What is there                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Start                          | `/wkd/`                     | the way into the workshop: figures over plugins and apps (`src/lib/start.ts`, no commit count among them), a door to the plugins and one to the apps (a count and three examples each), what the tools do (up to six with a picture of themselves, taking turns between apps ready to show and plugins, picked by `showcase()` in `src/lib/start.ts` from their screenshots and demo posters, `src/components/Showcase.astro`), the strip of the play area, and at the end the latest commits with the mark of their area, folded until a click (`src/components/ChangesFold.astro`) |
| Neovim plugins                 | `/wkd/nvim/`                | the presence of the plugins (below): the roster with its category filter, Tree and Orbit, lib.nvim as their foundation at the end; a tile says when the plugin also exists as an app or a web file; the stack at `/wkd/nvim/stack/`                                                                                                                                                                                                                                                                                                                                                  |
| Native apps                    | `/wkd/native/`              | a presence: the desktop and the phone apps, appkit as their foundation at the end                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Desktop apps                   | `/wkd/desktop/`             | a presence: the desktop apps, appkit as their foundation at the end                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Phone apps                     | `/wkd/mobile/`              | a presence: the apps for the phone (tasks mobil, testing mobil)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Web variants                   | `/wkd/web/`                 | a presence: the apps as a page in the browser; a web variant is only here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Families                       | `/wkd/<family>/`            | a presence per family of two entries or more (`/wkd/tasks/`, `/wkd/testing/`, …): every form of one tool, by kind                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Activity of a presence         | `/wkd/<presence>/activity/` | the commits of the entries of one presence only                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Apps                           | `/wkd/apps/`                | tiles with icon, status, platforms and tech, by `stage`: ready to show, companions of the plugins, in the making; the kits at the end; a category filter over all of them                                                                                                                                                                                                                                                                                                                                                                                                            |
| A plugin                       | `/wkd/p/<slug>/`            | its page, opened by its tiles (figures read from the repository), with a block "Also as" when its family has an app or a web variant; its help at `/wkd/p/<slug>/help/`                                                                                                                                                                                                                                                                                                                                                                                                              |
| An app, a web variant or a kit | `/wkd/apps/<slug>/`         | screenshots first, then its tiles, then how to get it (newest version tag, the rolling build `latest`, the install block of the README; a web variant how to open it, a kit how to depend on it), the variants (native, web, plugin) and the latest commits, folded until a click; its page profile (`.wkd.json`, below) can reorder all of it; no `lazy.nvim` spec, no `:help`                                                                                                                                                                                                      |
| Play                           | `/wkd/play/`                | experiments, as a list (`src/lib/play.ts`): today the fight. In the TUI skin the list links to the modern page                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Activity                       | `/wkd/activity/`            | every recent commit, each line with the mark of its area, under the ticker of the latest ones (the only place the ticker runs); a filter All, Plugins, Apps in pure CSS (`src/components/AreaFilter.astro`). `/wkd/activity/#area-apps` opens it on one area, and so does `:log apps` in the TUI skin                                                                                                                                                                                                                                                                                |

**Presences.** A part of the workshop can be shown on its own: one presence per art (`native`, `desktop`, `mobile`,
`web`, `nvim`), each with its start page at `/wkd/<art>/` (and `/wkd/tui/<art>/`), on which nothing of the rest is seen
but the button "All projects" (a plain link to `/wkd/`, so it works without script). Its header, or the sidebar of the
TUI skin, lists only its own pages and entries. Which entry belongs to which art comes from its `kind` in the registry:
`native` is `desktop` and `mobile` together, an entry has exactly one kind (a web variant is only under `web`), and a
kit or the plugin of the category `foundation` (appkit, lib.nvim) is the foundation of its art, in a section of its
own at the end. Besides the arts, every family of the registry with two entries or more in the build (`family`, today
`ai`, `docmap`, `rules`, `tasks`, `testing`) has a presence at `/wkd/<family>/`: the plugin, the apps, the web and phone
variants of one tool, grouped by kind; its name is the value of `family`. A presence is a list: the entries keep their one page each (`/wkd/p/<slug>/`, `/wkd/apps/<slug>/`). All
presences are built in the same build as the rest (`src/pages/[scope]/`; `nvim` keeps its own page), so a presence of
its own domain later is a question of the deploy only. The rules are in `src/lib/scopes.ts` (tested by
`test/scopes.test.ts`). A presence whose name would cover an address the site already has (`apps`, `p`, `play`, a
folder of `public/` …) fails the build with the name and the address.

Inside a presence the search finds only its entries (each page of an entry carries a Pagefind filter `scope` per
presence it belongs to, `src/components/ScopeFilters.astro`; the form of the presence names its scope), and its
activity (`/wkd/<art>/activity/`), its ticker (on that activity page) and its folded recent commits show only the commits of its entries. A presence
page is a list and not in the search index, so no entry is found twice; it names itself as canonical (the TUI page
the modern one) and is in the sitemap once per skin.

Every page exists in both skins (`test/nav.test.ts` holds each modern page to a twin under
`src/pages/tui/`). The areas are listed in `src/lib/nav.ts` (`AREAS`); the header of the modern
skin and the sidebar of the TUI skin show the ones that have a page file, so a planned area
(`play`) appears in the navigation by itself once its page exists, and never before. After the areas
both link to the documentation of all repositories, a site of its own at <https://wkdsteve.github.io/>
(`DOCS` in `src/lib/nav.ts`); a presence does not show that link.

**Addresses that are linked from outside stay.** The READMEs of the plugins carry a badge that
points at `/wkd/p/<slug>/`, the READMEs of the apps one that points at `/wkd/apps/<slug>/`, so
these pages do not move. An address that does move is
entered in `MOVED` (`src/lib/nav.ts`: `stack` is `nvim/stack` now; every entry that is no
plugin had `p/<slug>` before it had `apps/<slug>`, which `movedEntries()` adds) and keeps a page at the old
place that sends the visitor on (`src/components/Moved.astro`: a meta refresh, the new address
as canonical, a plain link; GitHub Pages cannot answer with a redirect status). After every
build `src/integrations/routes.ts` checks that every plugin page, every area and every moved
address is in the output, in both skins, and fails the build otherwise, so a deploy cannot
break a link that is already out in the world.

**A missing address** gets `404.html` (GitHub Pages answers with it, under status 404; `src/pages/404.astro`, its TUI twin is
`/wkd/tui/404/`). It is not indexed and has no canonical address. `public/favicon.ico` is made from `public/favicon.svg`
by `scripts/favicon-ico.mjs`.

## How content gets in

```
../<plugin>/                 (sibling checkouts locally; cloned in CI)
  README.md   → banner (first code block), status (first blockquote), tagline (first paragraph)
  docs/*.md   → documentation list
  docs/FEATURES/*.md (or docs/FEATURES.md) → feature count (home statistics)
  TESTS/**    → test-file count (home statistics)
  doc/*.txt   → rendered help pages (+ cross-plugin tag index, help-topic count)
  lua/**      → require() edges for /stack
  .git        → commit count, last 12 commits (conventional-commit parsed)
  .wkd.json   → page profile: which blocks of its page come first, last, highlighted or not at all
```

An entry of kind `app` is read for a few things more, located by convention like the rest:

```
../<app>/
  assets/icons/<app>/png/<app>-128.png → icon (copied to public/app-icons/, a PNG by its content)
                (a plugin has its icon too, from assets/icons/<name>-nvim/png/<name>-nvim-128.png:
                the dot of .nvim is a dash in the id; web variants and kits show none)
  Cargo.toml, CMakeLists.txt, *.csproj, tauri.conf.json → what it is built with ("Rust · egui")
  README.md   → status (the paragraph or quote that opens with **Status**; a status that is no
                stage, "Status: in use, …", is shown in its own words),
                install (first code block under an "Install" heading; of a kit, under
                "Using it": how an app depends on it),
                how to open a web variant (the `git clone` line and the numbered step that
                opens its page, `file:///…/<family>.html`),
                rolling build (a link to …/releases/tag/latest)
  .git        → newest version tag vX.Y.Z
```

**Graph pictures.** The pictures of the connections are PNGs (`public/graphs/`, and one per repository copied by the
loader). `scripts/graph-images.mjs` (part of `pnpm build`, and run by the loader for a copied one that its page shows,
not for one that is only linked) writes AVIF and WebP next to each, in the full width and one of 960 px where that
saves a quarter or more; `GraphPicture.astro` offers them in a `<picture>` and keeps the PNG as the fallback and as the
link to the full size. The variants are not committed.

**Connections of a repository.** Its page shows them as cards, not as the picture: the loader reads the Connections
block of the README (between `<!-- connections:begin` and `<!-- connections:end -->`, one line per neighbour, written
by the app-icons tool of the workshop; `src/lib/connections.ts`) and `Connections.astro` draws what it uses on the
left, what uses it on the right. A card leads to the neighbour's page here; its ⋯ button or a right click opens a menu
with that page, the repository and, where the repository deploys one (a Pages workflow or a `gh-pages` branch), its
GitHub Pages site. On a narrow screen the sides stack. Where the block cannot be read this way (lib.nvim lists every
plugin on one line), the page shows the picture as before; otherwise the picture stays one link away. The TUI skin
lists the same connections as lines (`TuiConnections.astro`): the neighbour's name, what it does here, `[repo]` and
`[pages]` on the line instead of a menu, so it needs no script; where there is only the picture, it links it.

A README written in German (pult, takt) carries one paragraph `**English.** …`; where there is
one, it is the pitch on this site, for every kind, and the status paragraph of that README is
not shown (it is in German, this site is English).

- `src/data/registry.json` — the only hand-maintained list. Adding a plugin is one line here.
  Per entry:

  | Field       | Meaning                                                                                                                                                                                                                                                                                                                                                                                          |
  | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `name`      | the repository name                                                                                                                                                                                                                                                                                                                                                                              |
  | `kind`      | `plugin` (the default), `app` (a native desktop app), `web` (the web variant of an app), `mobile` (an app for the phone) or `kit` (a shared foundation); any other word fails the build                                                                                                                                                                                                          |
  | `category`  | from `categories` for a plugin, from `appCategories` for an app, from either for a kit; a web variant takes its app's                                                                                                                                                                                                                                                                            |
  | `family`    | ties a plugin, its app and its web variant together (`tasks.nvim`, `tasks-desktop`, `tasks-web`)                                                                                                                                                                                                                                                                                                 |
  | `variantOf` | for `web` (required) and `mobile`: the app it is a variant of, which must be an entry here                                                                                                                                                                                                                                                                                                       |
  | `platforms` | for apps: `windows`, `linux`, `macos`; for phone apps `android`, `ios`; stated, never derived                                                                                                                                                                                                                                                                                                    |
  | `in`, `dir` | for an entry that lives in a folder of another entry's repository (testing mobil is `mobile/` of testing-desktop): that entry and the folder. Its page reads the folder (build files, `.wkd.json`) and the commits that touched it; its icon sits with the repository's (`assets/icons/<id>/`); it has no address of its own on GitHub but the folder, and the deploy clones only the repository |
  | `readme`    | where the text of such an entry is, relative to the repository (`docs/MOBILE.md`); `<dir>/README.md` by default                                                                                                                                                                                                                                                                                  |
  | `stage`     | required for an app, on nothing else: `showcase`, `companion` or `building`, the section of the apps page                                                                                                                                                                                                                                                                                        |

  The rules are in `src/lib/registry.ts` (`validateRegistry`), which the loader runs when it
  loads and `test/registry.test.ts` runs against the real file; the readers of the app fields
  are in `src/lib/app-facts.ts`. Both are free of Astro imports so that `pnpm test` covers them.
- `src/loaders/repos.ts` — the Astro content loader that scans the checkouts and fills two
  collections, `plugins` and `activity`.
- `PLUGINS_DIR` — where the checkouts live (default: the parent directory of this repo).
- `scripts/add-wkd-badge.mjs` — after adding a plugin or an app here, run this once to insert a
  badge into _that repository's own_ README, linking back to its page on this site (idempotent,
  `--write` to actually edit, `--only=<slug>` for one repo). A plugin gets the badge in its badge
  row and a one-line blockquote under it; an app gets the badge alone under its heading, pointing
  at `/wkd/apps/<slug>/` (a quote that early would be read as its status). Web variants and kits
  are left out. It edits the sibling checkouts under `PLUGINS_DIR`, never anything in this repo.

**Adding an app, in three steps:** an entry in `src/data/registry.json` (`kind: "app"`, an
`appCategories` category, `platforms`, `stage`, and `family` when a plugin belongs to it); two to
five screenshots in `public/shots/<slug>/` with a `shots.json` (a list of
`{ file, width, height, caption }`, the build fails on a missing file); then
`node scripts/add-wkd-badge.mjs --write --only=<slug>` and a commit in the app's repository.

## The page profile of a repository

A repository cuts its page here to size with a small file at its root, `.wkd.json`. Without one its page is the
page every repository of its kind gets. The profile only chooses and orders what the site already reads from the
repository; it holds no markup, and no text that ends up on the page but the caption and the text alternative of a
diagram (one line of plain text each). The heading of the block `excerpt` only points at a section of the README; the
text shown is the README's own. It is checked when the site is built
(`validateProfile` in `src/lib/profile.ts`, tested by `test/profile.test.ts`): an unknown field, block or value fails
the build with the file and the field (`tasks.nvim/.wkd.json: order: unknown block "instal"`), so a typo in another
repository never ships as a page that quietly ignores it. Both skins lay out the page from the same profile.

```json
{
  "$schema": "https://wkdsteve.github.io/wkd/schema/wkd-profile.v1.json",
  "version": 1,
  "order": ["core", "install", "docs"],
  "end": ["commits", "commands"],
  "hide": ["banner"],
  "highlight": ["install"],
  "tiles": ["version", "tests", "usedBy"],
  "head": { "statusNote": false, "help": true },
  "commits": { "limit": 5, "types": ["feat", "fix"] },
  "docs": { "exclude": ["BINDINGS.md", "CONTRIBUTING.md"], "first": ["quickstart.md"] },
  "diagrams": [
    {
      "file": "docs/diagrams/check-flow.mmd",
      "title": "How a commit is checked",
      "alt": "A commit goes to the queue, its steps run, and the verdict against the parent decides whether it may be pushed."
    }
  ],
  "core": { "command": ":Testing" },
  "excerpt": { "section": "How it works" },
  "related": ["testing-desktop"]
}
```

| Field              | Meaning                                                                                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `$schema`          | optional: the JSON Schema the site publishes, so an editor suggests fields, blocks and tiles and marks a typo while you write; only this address is accepted. The schema comes from the same rules as the build's check (`src/lib/profile-schema.ts`) but does not know the kind of the repository: a block or tile only the other kind has is caught by the build |
| `version`          | required, `1`: the format this build reads                                                                                                                                                                                                                                                                                                                         |
| `order`            | blocks placed first, in this order; every other block follows in its usual order                                                                                                                                                                                                                                                                                   |
| `end`              | blocks moved to the end, in this order                                                                                                                                                                                                                                                                                                                             |
| `hide`             | blocks left out                                                                                                                                                                                                                                                                                                                                                    |
| `highlight`        | blocks made prominent: across the page with the accent on its edge (modern), a marked heading (TUI)                                                                                                                                                                                                                                                                |
| `tiles`            | the tiles of the block `tiles`, in this order (without it: the default of the kind, below)                                                                                                                                                                                                                                                                         |
| `head.statusNote`  | `false` hides the status sentence of the README (the status word stays)                                                                                                                                                                                                                                                                                            |
| `head.help`        | `false` hides the `:help` link (plugins only)                                                                                                                                                                                                                                                                                                                      |
| `commits.limit`    | how many recent commits, 1 to 12 (without it: 8 in the modern skin, all read in the TUI skin)                                                                                                                                                                                                                                                                      |
| `commits.types`    | only commits of these conventional types, such as `feat` and `fix`                                                                                                                                                                                                                                                                                                 |
| `docs.exclude`     | files of `docs/` not listed: names, `*` for any run of characters (`PHASE-*`)                                                                                                                                                                                                                                                                                      |
| `docs.first`       | files of `docs/` listed first, the way in; each must exist                                                                                                                                                                                                                                                                                                         |
| `diagrams`         | up to 3 diagrams of the block `diagrams`, in this order (below)                                                                                                                                                                                                                                                                                                    |
| `diagrams[].file`  | the Mermaid file, relative to the folder of `.wkd.json`, `/` between the parts, ending in `.mmd`; no part starts with a dot, so the path cannot leave the repository                                                                                                                                                                                               |
| `diagrams[].title` | the caption: one line of plain text, at most 80 characters, no `<`                                                                                                                                                                                                                                                                                                 |
| `diagrams[].alt`   | the text alternative: what the diagram says, in a sentence or two on one line, at most 400 characters, no `<`                                                                                                                                                                                                                                                      |
| `core.command`     | the command of the block `core`, as its help tag (`:Git`, `:File-new`); it must be a `*tag*` of `doc/*.txt`. `"core": {}` shows the first command of the main help file (plugins only)                                                                                                                                                                             |
| `excerpt.section`  | the README section of the block `excerpt`: its heading as it reads, without the `#`s and without markup; it must exist                                                                                                                                                                                                                                             |
| `related`          | up to 8 names of the registry for the block `related` (`tasks-desktop`, `mdview.nvim`); each must be there and not the repository itself                                                                                                                                                                                                                           |

The blocks: `tiles`, `demo`, `shots`, `connections`, `install` (the lazy.nvim spec of a plugin, "Get it" of an app), `docs`,
`variants` ("Also as", "Variants"), `commits`, `combos`, `banner`, `diagrams`, `core`, `commands`, `excerpt`, `open` and
`related`. The page of an app, a web variant or a kit has no `demo`, `combos`, `banner`, `core` and `commands`; naming one of
them there fails. The TUI skin has the same blocks, one under the other, and keeps the banner above the title (`hide`
hides it there too). A plugin page lists install and the docs before its connections, and the combos before the
commits. Without a `docs` section a plugin leaves out `BINDINGS.md`, `CONTRIBUTING.md`, `WORKFLOW.md` and `README.md`
and lists `quickstart.md` and `what-you-get.md` first where it has them; a `docs` section replaces this whole, and
other kinds list every file.

The core comes by itself: a plugin page shows the first command of its main help file right under the head whenever
its vimdoc has one, with or without a profile; `hide: ["core"]` takes it off, `core.command` picks another command. Four
blocks appear only when the profile asks for them: it names them in `order`, `end` or `highlight`, or gives their
section (`excerpt`, `related`). Without a profile, and with one that does not name them, a page goes without them.
Named without a place, a block stands where it belongs: the commands after the recordings, the excerpt after the
pictures, open next to install, related next to the variants.

| Block      | Shows                                                                                                                                             | Read from                                                    |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `core`     | the one command of a plugin, how it is called and the sentence about it, linked to its `:help` (the tagline when the vimdoc has no sentence)      | the `*:Name*` tags of `doc/*.txt` (`src/lib/commands.ts`)    |
| `commands` | every Ex command of a plugin with its usage and first sentence, each linked to its place in `:help`                                               | the same tags                                                |
| `excerpt`  | one section of the README as text: paragraphs, items, rows of a table, code; no HTML, no images; at most 12 parts, then a link to the rest        | the README (`src/lib/excerpt.ts`)                            |
| `open`     | the repository's GitHub Pages site as a link, and for a web variant the clone and the step that opens it (it then leaves "Open it" under install) | a workflow that deploys Pages, the README of the web variant |
| `related`  | entries that belong with this one without a code connection (a sibling app, an alternative), with their taglines                                  | the names in the profile, checked against the registry       |

The build fails when the profile names `core` or `commands` and the vimdoc defines no command, names a command,
a heading or a registry entry that is not there, or places `excerpt` or `related` without their section. A page that
asks for `open` but has neither a site nor a way to open it in a browser shows no block. The README section was
planned as the block `highlight`; that is the field that makes blocks prominent, so the block is `excerpt`.

**Diagrams** stand above install on a plugin page and under the connections on an app page
(`src/lib/diagrams.ts`): each a [Mermaid](https://mermaid.js.org/) file kept in the repository, drawn when the site
is built by [beautiful-mermaid](https://github.com/lukilabs/beautiful-mermaid) (no browser). The modern skin inlines the picture in the colours of the page (light and dark), with the caption and
the text alternative above it and the text form behind "As text"; a diagram wider than the column scrolls sideways
in its own box. The TUI skin shows the text form (box drawing) and keeps the picture behind `[picture]`. Both work
without script. A file that is missing or cannot be drawn costs its diagram, with a warning in the build, never the
build or the page. The picture is cleaned for the page's CSP: no style, no script, no link out, no outside font.

How to write one, so it reads on a phone and in the TUI skin:

- `flowchart TD` (top down): a diagram from left to right grows wider than a phone and scrolls there.
- Labels of about 12 characters at most (`[queue]`, not `[queue: one heavy slot, quick lane]`); say the rest in
  the text alternative.
- One statement per diagram, about 5 to 9 boxes. Two things to show are two diagrams.
- Plain shapes and arrows; no `style`, `classDef` or `click` lines (the page draws in its own colours and links
  nothing). A `%%` comment line is fine.
- The `alt` says what the picture shows in words, so a reader who cannot see it misses nothing.

**Tiles** open a plugin page and follow the screenshots of an app (`src/lib/tiles.ts`): a figure or a fact each, read
from the repository like everything else, and left out where the repository has no value for it.

| Tile        | Shows                                              | Read from                                                |
| ----------- | -------------------------------------------------- | -------------------------------------------------------- |
| `version`   | the newest version tag `vX.Y.Z` (plugins and apps) | `git tag`                                                |
| `platforms` | where an app runs (apps only)                      | `platforms` in the registry                              |
| `tech`      | what an app is built with (apps only)              | its build files                                          |
| `features`  | features                                           | `docs/FEATURES/*.md` or `docs/FEATURES.md`, one per `##` |
| `tests`     | test files                                         | `TESTS/**/*.lua`                                         |
| `help`      | help topics (plugins only)                         | the `*tags*` of `doc/*.txt`                              |
| `commits`   | commits                                            | `git rev-list --count HEAD`                              |
| `updated`   | the day of the last change                         | the newest commit                                        |
| `neovim`    | the oldest Neovim it runs on (plugins only)        | the Neovim badge of the README                           |
| `usedBy`    | how many repositories here build on it             | their Lua `require`s and the Connections blocks          |

Without `tiles` in the profile a plugin shows `features`, `help`, `tests`, `usedBy`, `updated`; an app `version`,
`platforms`, `tech`, `updated`; a phone app `platforms`, `tech`, `updated`; a web variant `updated`; a kit `usedBy`, `updated`.

**Check a profile before its repository commits it**, from a checkout of wkd (`pnpm install` once):

```bash
pnpm profile ../pult
pnpm profile E:/repos/testing-desktop --name=testing-mobile --out=../check
```

`pnpm profile` (`scripts/profile-check.ts`, `pnpm profile --help`) takes the kind of the repository from the registry
(the folder name, or `--name=` for a checkout under another name or an entry in a folder of another repository) and
checks its `.wkd.json` with the code of the build: the same functions read the README, `docs/` and the help files
(`src/lib/repo-profile.ts`), check the profile and draw the diagrams. It prints the width of each diagram's SVG and
of its text form, warns about a diagram wider than the column of the page (720 px, `DIAGRAM_WIDE` in
`src/lib/diagrams.ts`, which the page reads too), and writes each diagram as `<n>-<file>.svg` (in the colours of the
modern skin) and `<n>-<file>.txt` to `.profile-check/<entry>/` in wkd (ignored by git). The checked repository is
only read. Exit code 0: valid, every diagram drawn (a wide one is only a warning); 1: the profile is wrong (the build
would fail) or a diagram is missing or cannot be drawn (the build would leave it out); 2: wrong use, such as a name
the registry does not know.

`pnpm test:browser` builds the example repositories in `test/fixtures/profile-repos` (a plugin and an app, each with
a profile, and two web variants, one whose profile asks for the block open and one without a profile) into a folder
of their own and checks both skins, wide, narrow and without script; the plugin has a wide and a narrow diagram, the
app one that is missing and one that cannot be drawn, and the web variants show where their clone line and opening
step stand: in the block open, or in the install block. With the real checkouts under `PLUGINS_DIR` it also checks
every app page whose repository has a profile, in both skins (`test/browser/app-profiles.browser.mjs`): the blocks
in the order the profile asks for, no hidden block, the docs list without the files of `docs.exclude` and led by
`docs.first`, only the commits of `commits.types`. The sheet `wkd.app-profiles` (`TESTS/sheets`) walks three of them.

## Commands

```bash
pnpm install
pnpm dev        # http://127.0.0.1:4321/wkd/
pnpm build      # static output in dist/
pnpm preview
pnpm verify     # biome, legacy scan, astro check, tests, build, size budgets, forbidden words
pnpm lint:css   # every CSS feature is Baseline widely available (.mwgrc) or behind @supports
pnpm test       # node --test over test/*.test.ts (the fight engine, the registry, the app readers)
pnpm test:browser # the built site in a headless Chrome (test/browser/), after pnpm build
pnpm build:wasm # rebuild src/lib/fight-engine/fight-sim.wasm from wasm/fight-sim (Rust)
pnpm profile <repo> # check the .wkd.json and the diagrams of another repository (see the page profile above)
```

Requires Node ≥ 22.22.1 and pnpm ≥ 10 (`pnpm test` runs the TypeScript sources directly; the sitemap needs 22.22.1).
`pnpm build:wasm` additionally needs Rust with the `wasm32-unknown-unknown` target; the
built binary is committed, so nothing else depends on it.

The dev server does not enforce the CSP, the built site does. Anything that loads a script,
worker, worklet or WASM file has to be checked against `pnpm build && pnpm preview`.

`pnpm test:browser` checks what the unit tests cannot see: keys and focus (Escape ends a match
but not from a search result, `:log apps`, `:play`), the filters that are pure CSS, the search
with its area prefix, the page without script, the width on a phone, and that the console stays
free of errors and CSP reports. It serves `dist/` itself and drives the Chrome of this machine
(`CHROME=<path>` for another one; without a Chrome the checks are skipped). It is not part of
`pnpm verify`, which has to run on a machine without a browser, but it is a gate of the deploy:
the workflow runs it against the fresh build, and a red check keeps the site as it is. Against
the live site:
`WKD_BASE=https://wkdsteve.github.io/wkd pnpm test:browser`.

`pnpm build` and the browser checks read the checkouts under `PLUGINS_DIR`. With none there (a worktree, a
fresh clone) the build has no plugin, app or help pages, and the checks of those pages have nothing to look at;
with the real content they run exactly as in the deploy: `bash scripts/pull-demos.sh` (the demo videos, as the
deploy copies them into `public/demos/`), `PLUGINS_DIR=<folder of the checkouts> pnpm build`, then
`WKD_BROWSER_REQUIRED=1 pnpm test:browser` (that variable also makes a missing page kind a failure, and a build
without demos: no demo with a poster).

### Words that must not appear

`scripts/dist-words.mjs` (`pnpm dist-words`, part of `pnpm verify`, and a step of the deploy right after the size
budget) reads every file of `dist/` (HTML, XML, JSON, the unpacked Pagefind index) and fails with the file and line when
one holds a word it lists, without regard to case. The list is `FORBIDDEN` in the script; it holds `casedesk` (a private
project that has no place on the site). The pages are rendered from the texts of the repositories, so the fix for a hit
is in the text of that repository. A pushed commit title cannot be reworded: the loader leaves a commit whose title holds
such a word out of the lists of recent changes (`src/lib/public-commits.ts`, the same `FORBIDDEN`).

### Size budgets

`budgets.json` holds the size budgets of the built site, checked by `scripts/budget.mjs` against `dist/` (`pnpm
budget`, part of `pnpm verify`, and a step of the deploy right after the build). A rule limits every file of some
extensions (`perFile`), all of them together (`total`), or both; `gzip` rules count the compressed size a visitor
downloads, the others the file as it lies in `dist/`. The numbers are measured, not guessed: **the size of the build
with all plugin checkouts (the deploy build, or a local one with `PLUGINS_DIR` set) plus a tenth**. The totals of the
images and of the whole site in the file say with which build and on what day they were taken. To raise a budget,
build with the real content, take the new measurement, put it plus a tenth into `budgets.json` and give the reason
in the commit; a number raised only to make a red check green is the thing the budgets are there to stop. A
build without checkouts is far below the totals, so the check can only fail on the per-file limits there; the deploy
is where it compares for real.

### Test sheets

What a person once checked by hand on the live site and a machine can check as well is a test
sheet: `TESTS/sheets/*.sheet.lua`, run by [testing.nvim](https://github.com/WKDSteve/testing.nvim)
(its `docs/SHEETS.md`) in the Chrome of this machine. A sheet is data: the steps a visitor takes,
and what must be true after each one.

```bash
pnpm build
pnpm --dir tools/sheets install          # once: playwright-core, at a fixed version
testing sheets run --all --engine browser
testing sheets step skin-preference --headed   # one sheet, step by step, in a window
```

The folder holds more sheets than the table below names; some of them:

| Sheet               | Checks                                                                                                                                                                                                                                                                                        |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mobile-views`      | grid, tree, orbit, the stack and a plugin page at 375 and 768 px: the page is never wider than the screen                                                                                                                                                                                     |
| `skin-preference`   | with the TUI skin remembered, a node of the tree and a spoke of the orbit lead into it; with the modern skin remembered, the TUI page shows its hint bar and keeps its layout                                                                                                                 |
| `filter-keyboard`   | a filter pill reached by keyboard gets a new neon colour picked, shows its focus ring and filters                                                                                                                                                                                             |
| `fight-result`      | a match ends with the verdict its health bars show, the record counts it, Space on Rematch starts the next one                                                                                                                                                                                |
| `fight-bad-code`    | a mistyped invitation or reply code is refused as not valid and costs nothing                                                                                                                                                                                                                 |
| `fight-online-pair` | two players in one browser (the play page twice, in frames of a page without the site's CSP) swap their codes, recover from a typo, stay connected for a minute on the fighter cards, fight one match with "You" over their own bar, and Escape on one side is "connection lost" on the other |
| `presences`         | the presence of an art and of a family at 375 and 768 px in both skins: only their repositories, the header controls do not overlap, nothing of the column reaches past the screen                                                                                                            |

`.testing.lua` names the app the sheets open: `scripts/serve-dist.mjs` serves `dist/` under `/wkd`,
as GitHub Pages does, and refuses to start without a build. Pictures of the `shot` steps land in
`TESTS/sheets/out/` (ignored). The sheets are not part of the deploy: its gate stays
`pnpm test:browser`, which needs nothing but a Chrome. `tools/sheets/` holds the one dependency of
the sheets; the site does not read that folder. The folder is `TESTS/sheets` in capitals, because that is
where testing.nvim looks. The node tests live in `test/` (singular), not `tests/`: on Windows and
macOS `tests/` and `TESTS/` would be one folder, and `astro check` refused the file seen under both names.

## Stack and constraints

- **Astro 7**, zero client JS by default. One client bundle (`src/scripts/client.ts`,
  ~15 KB gzipped) carries the preference helper, search UI, view switcher, Vim keys and the
  fight minigame's shell; the Pagefind engine loads only when the search field is focused
  for a search (the TUI command line reuses the field but never loads it).
- **Fight** (modern skin, on the play page `/wkd/play/`): a small 1v1 fighting game.
  `src/scripts/fight.ts` is the shell (canvas, sprites, HUD, input); the rules are a
  deterministic 60 Hz simulation over one `Int32Array` in `src/lib/fight-engine/sim.ts`,
  which is what makes the rest possible:
  - `ai.ts`, `gamepad.ts`: the opponent and controllers as input sources. The opponent has
    four difficulty profiles, picked on the fighter cards and remembered: easy, normal, hard,
    and unwinnable, which reads the state every frame, never throws a swing away and hits
    three times as hard (`test/fight-ai.test.ts` plays thirteen scripted strategies against
    it; none wins a match).
  - Four fighters, each with one special move of its own (`C`, pad `Y`, touch `S`): a ground
    wave that a jump clears, a slow heavy orb, a pistol shot, and a teleport behind the
    opponent. The projectiles are part of the sim state, so they roll back and replay like
    everything else; they are drawn procedurally (the sprite packs have nothing for them).
  - A jump can clear a light swing if it starts ahead of it; the heavy swing reaches high
    and is the answer to a jump.
  - `audio.ts` + `audio.worklet.js`: synthesised music and effects on the audio thread.
  - `particles.ts`: hit sparks and dust as WebGPU compute-shader particles, composited onto
    the 2D canvas; absent without WebGPU or with `prefers-reduced-motion`.
  - `pose.ts`: which sprite frame a fighter shows. The sim stops on the frame of the
    knockout, so the fall and the winner's last swing are played by the view afterwards.
  - `wasm/fight-sim` → `fight-sim.wasm`: the same `step()` in Rust. `?sim=wasm` swaps it in
    for matches against the AI (a match against a friend, or behind `?net=loopback`, always
    runs the TypeScript step); `test/fight-wasm.test.ts` holds both to bit-identical state.
  - `rollback.ts`, `net.ts`, `src/scripts/fight-online.ts`: rollback netcode and a WebRTC
    link between two browsers, set up by swapping two codes by hand (no server, and no STUN
    server configured, so same network only for now). `?net=loopback&lag=100&jitter=30&loss=5`
    plays the AI through the same netcode over a simulated link.

  A match against the AI can be paused (`P` or the Pause button); a match against a friend
  cannot. `Esc` ends a match: back to the fighter cards, or out of an online session. Without
  a match the keys belong to the page. Filtered pictures (the dusk and night arenas, the hue-shifted fighter) are filtered
  once into a bitmap instead of on every frame.

  Online play (`net.ts`, `rollback.ts`, `fight-online.ts`), the particles and the WASM core
  are separate chunks fetched on first use; the AI, gamepad, audio and the frame clock are
  part of the client bundle. The deploy workflow runs `node --test` before it publishes.
- **Search** is Pagefind, built into `dist/pagefind/` after `astro build` by
  `src/integrations/pagefind.ts` (which also serves that bundle in `astro dev` once a build
  exists). Only pages of the modern skin carry `data-pagefind-body` (plugins, their help,
  apps, the play area), so each is indexed once; results are mapped onto whichever skin the
  visitor is in. Every indexed page names its `kind` as a filter (`plugin`, `help`, `app`,
  `web`, `kit`, `play`): a hit says what it is ("app · Tooling"), and `app:` or `plugin:` in
  front of the query keeps the search in one area (`src/lib/areas.ts`). Press `/` anywhere.
- **Vim operation** of the TUI skin (`src/scripts/vim.ts`, progressive — everything is a
  plain link underneath): `j`/`k`/`gg`/`G` move a cursor line over the links in `<main>`,
  `:` opens a command line in the footer that shares the search field (`:help x`, `:e x`,
  `:ls`, `:apps`, `:play`, `:cd`, `:stack`, `:log [plugins|apps]`, `:colorscheme x`, `:set skin=modern|tui`, `:q`; `Tab` / `Shift+Tab` cycle
  through the completions of commands, plugin names and themes; `:help x` on a plugin
  without `doc/*.txt` fails with E149 instead of landing on a 404), `?` opens the key help,
  and the statusline shows NORMAL / INSERT / COMMAND.
- **Vimdoc** (`src/lib/vimdoc.ts`): every `doc/*.txt` is rendered to HTML at `/p/<plugin>/help/`
  (further files at `/p/<plugin>/help/<file>/`, lib.nvim has 17). Line-oriented on the help
  conventions -- `*tag*` anchors, `|tag|` links resolved across all plugins' docs, `>lua … <`
  code blocks, `~` headings, `'option'`, `<Key>`; everything HTML-escaped first. Help pages are
  in the search index (modern skin only, like the plugin pages), so `:help`-style searches
  work site-wide.
- **Stack** (`/nvim/stack`): the `require()` edges between the plugins, read from every file of each
  `lua/` tree (Lua comments excluded); a require inside `pcall` -- `pcall(require, …)` included --
  counts as _optional_, and so does a load through a loader that answers "not installed" instead of
  raising: `probe("x")` (docmap.nvim's `soft_require`), `safe("x")` (`lib.nvim.require`) and
  `package.loaded["x"]`. One plain `require` anywhere makes the edge a hard one
  (`src/lib/lua-requires.ts`). "Depended on" ranking plus a per-plugin tree.
- **Category filter** of the plugin area is pure CSS: radio inputs plus `:has()` rules in
  `src/styles/filter.css`. Adding a category to the registry (`categories` or `appCategories`)
  means adding one rule there; the build and `test/registry.test.ts` fail without it.
- **The statistics of the plugin area** (modern skin) are derived from the checkouts, never typed in, and shown
  as rounded floors ("900+", `approx()` in `src/lib/format.ts`) so they stay true as the family
  grows: _features_ = `##` sections across every `docs/FEATURES/*.md` or a single
  `docs/FEATURES.md` (code fences and the folder's `README.md` excluded), _help topics_ =
  distinct `*tag*` anchors per plugin in `doc/*.txt`, _test files_ = Lua files under `TESTS/`
  (hidden directories skipped, so a local checkout counts like CI). All three are counted by
  the loader (`featureCount`, `helpTagCount`, `testFiles`). Commit counts stay on the plugin
  pages: they say how busy a repository is, not how much it can do.
- **Hover colours** (modern skin): plugin tiles and category pills light up in a loud neon
  colour (`--neon-0…4` in `src/styles/modern.css`). `src/scripts/hue.ts` picks a random one per
  hover through a `data-hue` attribute (so it works under the strict CSP); without script the
  colour just cycles by position. The label text stays at least 4.5:1 on every one of them.
- **Preferences** (all optional, all `localStorage`): skin, TUI colorscheme
  (`src/styles/themes.css`: tokyonight, gruvbox, catppuccin, kanagawa, nord) and the modern
  skin's light/dark override. A one-line inline bootstrap (`src/lib/boot.ts`, emitted
  verbatim by `Base.astro`) applies theme and mode before first paint and marks `<html>`
  with `data-js`, which is what hides the search field and the two selects when scripting
  is off. Astro does not hash `is:inline` scripts, so `astro.config.ts` computes the
  SHA-256 of that string itself and adds it to `script-src`.
- **Prefetch** is opt-in per link (`data-astro-prefetch` on cards, table rows, nav and
  commit links, hover strategy) rather than site-wide: the 38-link TUI sidebar sits on every
  page, and a keyboard pass over it would otherwise fetch every plugin page.
- **Accessibility** is part of the design, not a pass afterwards: skip links, visible focus
  rings in both skins (the acid accent is 1.03:1 on light paper, so focus uses ink there),
  decorative ASCII and generated text hidden from assistive tech (`aria-hidden`,
  `content: "# " / ""`), the ticker's loop copy `inert`, a pause control for the marquee,
  and the TUI sidebar moved below the content on phones.
- **Native CSS**: cascade layers, `light-dark()`, container/scroll-driven animations,
  cross-document view transitions (`@view-transition`, no client router).
- **Fonts** via Astro's Fonts API from the pinned `@fontsource-variable/*` packages (local
  provider, wght-only latin files: 35 KB + 40 KB), self-hosted, preloaded. Nothing is fetched
  from a CDN at build time, so a CDN outage cannot fail a scheduled deploy.
- **CSP** is generated by Astro as a hashed `<meta http-equiv>` — the only form GitHub Pages
  can serve. Consequences: no `<ClientRouter />`, no Shiki inline styles, no external
  scripts. `script-src` additionally allows `'wasm-unsafe-eval'`, for Pagefind's search core
  and the fight engine's WASM sim step.
  `frame-ancestors`, COOP/COEP and `Permissions-Policy` need real headers and will come with
  a move to Cloudflare Pages.
- **Base path** is `/wkd`. Every internal URL goes through `href()` in `src/lib/site.ts`;
  moving to a custom domain is `base: '/'` in `astro.config.ts` and nothing else.
- **Lint/format**: Biome. `.astro` templates are not analysed for unused imports (Biome does
  not read the template part yet). `demos/init.lua` is checked like the
  plugins it drives: `stylua --check demos/init.lua` and `luacheck demos/init.lua` from the
  repository root (`.stylua.toml` and `.luacheckrc` here copy the family's settings).
- **Browser target in CSS**: Biome's `useBaseline` checks the stylesheets against Baseline
  widely available, the target in `.mwgrc`. A newer feature stands inside `@supports`, with
  the page working without it; the few exceptions (a `-webkit-` prefix right before a property,
  a selector or at-rule a browser just skips) and their reasons are in the head of
  `test/baseline.test.ts`, which checks the fallbacks and that the rule finds a probe.

## Demos

`demos/<plugin>.tape` is a [VHS](https://github.com/charmbracelet/vhs) script that drives a
clean Neovim (`demos/init.lua`: only lib.nvim, ui.nvim, the demoed plugin and the tokyonight colorscheme on the
runtimepath, read from `$PLUGINS_DIR`) over a fixture in `demos/fixtures/`. Two recording
aids come from that config: `:Demo <text>` shows a title float (top right) naming the feature
currently demonstrated, and ui.nvim's screenkey HUD (bottom right) shows the keys behind
every action. The
`Record demos` workflow records every tape in its own job (a matrix read from `demos/demos.json`,
so a run takes about as long as the slowest tape, roughly five minutes, instead of the sum of
all of them), turns each recording into `<plugin>.webm` + `.mp4` + a `.webp` poster and, once
every job succeeded, force-pushes them as the single-commit orphan branch `demo-assets` -- weekly, on `workflow_dispatch`, and whenever
`demos/**` or `scripts/tape-chapters.mjs` changes. The deploy workflow copies that branch into `public/demos/` (a branch that
does not exist yet means a build without demos; an origin that cannot be queried fails the run
rather than deploying a demo-less site over a good one); the loader
turns whatever it finds there into a `<video>` on the plugin page (both skins). Recordings
are therefore reproducible, never stale, and never part of main's history. For a local build
with videos: `scripts/pull-demos.sh`. A tape recorded locally (`vhs demos/<tape>.tape` from the
repository root) lands in `out/`, which is ignored. Each tape's chapters (the second at which each feature starts) are computed from the tape by
`scripts/tape-chapters.mjs` (VHS's own clock: typing speed per character and per key repeat,
sleeps, nothing while hidden, nothing for a `Ctrl+`/`Alt+`/`Shift+` combination) and
published as `<tape>.chapters.json`; the page lists them under the player as jump marks. The
recording aids in `demos/init.lua`: `<C-t>` shows the next title from `$DEMO_TITLES` with a
`$DEMO_COUNTDOWN`-second countdown (default 3) before the feature's keys, and past the last
title the "loops from here" card. A plugin may have more than one tape: an
entry with its own `tape` name (`hover-media` for `demos/hover-media.tape`), a `title`, a `needs`
list (plugins of the family the shown feature depends on, linked from the caption) and a `note`.
`plugin` and every `needs` entry must be a registry slug: the build fails on a typo instead of
linking a 404.
Adding a demo = one tape + one line in
`demos/demos.json` (which checkouts it needs; a bare slug is one of the family, `owner/repo@sha`
a third-party dependency such as telescope, pinned to a commit because its code runs in the
container that produces what the site serves) + a `setup()` entry in `demos/init.lua` if the
plugin needs one. External tools a plugin shells out to (ripgrep, fd, curl) are downloaded by the
workflow (version and checksum pinned) and mounted into the container. The publish step
refuses anything but `.webm`/`.mp4`/`.webp`/`.chapters.json`, since the deploy copies the branch
verbatim under the site origin. The record job's checkout carries no token and is mounted into the
container as the tapes' working directory, with `.git` hidden behind an empty read-only tmpfs
(actions/checkout's post step runs git in that checkout on the host); the chapters are computed
before the container runs and copied next to the recording only afterwards, and a symlink among
the outputs fails the job instead of being followed by the upload. lib.nvim's first-run panel for missing external tools is switched off in that
config (`vim.g.lib_nvim_deps_disable_first_run`): in the container it would open on every
recording and, being entered, become the window the demoed command runs from -- which is how
the diff.nvim tape once recorded a diff of the panel's float. A third aid, `:DemoDump [label]`, appends the window/option state to
`demos/out/_dump-<plugin>.txt`, which the workflow prints into the job log and drops before
publishing -- for a recording that looks wrong in CI but right locally. VHS runs in its official container image, pinned to v0.11.0 by tag and digest: v0.12.0 exits 0
without writing any file ([charmbracelet/vhs#787](https://github.com/charmbracelet/vhs/issues/787)).

### Screenshots

What a recording cannot show -- an image drawn into a float, a rendered PDF page, anything that
needs a graphics-capable terminal -- goes on the plugin page as a screenshot: `public/shots/<slug>/`
holds the files plus a `shots.json` (an ordered list of `{ file, width, height, caption }`). The
loader reads the manifest and fails the build on a missing file or on anything that is not a plain
image file name; both skins render the list under the demo. Keep them to the editor area and free of personal data, the page is public.

The pictures of the desktop apps (tasks-desktop, rules-desktop, testing-desktop, docmap-desktop)
are taken by a script, so they can be taken again after an interface changed:

```bash
REPOS_DIR=<folder of the checkouts> node scripts/shots/shot-app.mjs tasks-desktop
```

It starts the built hub of the app with a config folder of its own and invented data (a plugin
"lumen.nvim" that does not exist), drives it in a headless Chrome through the steps of
`scripts/shots/apps/<slug>.json` and writes each picture as PNG and WebP to `out/shots/<slug>/`.
Only invented data gets into a picture: no real vault, no real rule set, no results of a real
repository. What each app needs, the fields of an app file and how to find the steps to a view
are in [`scripts/shots/README.md`](scripts/shots/README.md).

## Deployment

`.github/workflows/deploy.yml` builds and publishes to GitHub Pages on push, on a 6-hour
schedule, on manual dispatch, after a successful run of `Record demos`, and on
`repository_dispatch` events of type `plugin-push`.
It clones every registry entry treeless (`--filter=tree:0`, six in parallel) so commit
history is complete without downloading blobs. No token, no API rate limits. Clone failures
are classified: a private or missing repository is skipped with a warning (the site is
simply missing it), anything else -- 5xx, timeout, RPC failure -- is retried once and then
fails the run, and the loader refuses to build an empty site under `CI`, so a degraded
GitHub never replaces a good deployment with a partial one. Queued runs wait for the running
one instead of cancelling it (a cancelled `deploy-pages` leaves the environment red).

GitHub Pages serves the site through the CDN of Fastly, which the Green Web Foundation lists as a green host
(Greencheck API v3 for GitHub Pages hosts such as `pages.github.com`: `green: true`, `hosted_by: Fastly`, evidence
[Fastly 2025 Sustainability Report](https://investors.fastly.com/static-files/f978f9d2-b38f-49ef-9797-cc8a5174895d),
checked 7 Dec 2026). There is no `carbon.txt`: it belongs at the root of a domain, and the site has no figures of its own.

To rebuild the site on every plugin push, add this to each plugin repo's CI:

```yaml
- name: Notify wkd
  if: github.ref == 'refs/heads/main'
  run: |
    gh api repos/WKDSteve/wkd/dispatches \
      -f event_type=plugin-push -f 'client_payload[repo]=${{ github.repository }}'
  env:
    GH_TOKEN: ${{ secrets.WKD_DISPATCH_TOKEN }}
```

(`WKD_DISPATCH_TOKEN`: a fine-grained PAT with `contents: write` on this repo only.)

## Roadmap

| Phase | Scope                                                                                                                                                                                                       | State                                                                                                                                                                                                                    |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 0     | Scaffold, both skins, all plugin pages, activity stream from git                                                                                                                                            | **done**                                                                                                                                                                                                                 |
| 1     | Category filter, search (Pagefind), colorscheme presets in the TUI skin, light/dark in modern                                                                                                               | **done**                                                                                                                                                                                                                 |
| 2     | `repository_dispatch` hooks in the plugin repos, GitHub Pages live                                                                                                                                          | Pages live; hooks open                                                                                                                                                                                                   |
| 3     | Demo pipeline: VHS `.tape` scripts recorded in CI → webm/mp4 + poster on the plugin pages                                                                                                                   | **pipeline done**; tapes: cascade, emojis, replacer, spotlight, data, diff, markdown, color_my_ascii, hover, insights, fileops, buffer-ctx, recommender, sessions, ui, gopath, runtime-analysis, docmap, pickers, cmdlog |
| 4     | TUI skin: vim motions (`j`/`k`/`gg`/`G`), `:` command line with completion, `?` help                                                                                                                        | **done**                                                                                                                                                                                                                 |
| 5     | Vimdoc renderer (`doc/*.txt` → HTML with `\|tag\|` links; `:help` opens it), `/stack` dependency graph                                                                                                      | **done**                                                                                                                                                                                                                 |
| 6     | From the site of the plugins to the site of the workshop: kinds and families in the registry, the plugin area at `/nvim/`, an area and pages for the apps, a new start page, the fight on a page of its own | **done**; open: screenshots of the apps                                                                                                                                                                                  |
