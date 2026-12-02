# CLAUDE.md

A personal "about me" site styled as a PS1-era Gundam game UI (reference: Gundam Battle Assault 2).
Plain HTML/CSS/JS, **no build step, no dependencies**. Not a portfolio: there are no skills/projects/contact sections, so don't add any back.

## Running it

- `npm start` → http://localhost:3000 (`server.js`, a tiny static server that supports Range requests, which the looping music needs).
- `npm run dev` → http://localhost:3001 (`tools/dev-server.js`): the site plus the **Dev Console** at `/dev/` (`dev/index.html`, `dev.js`, `dev.css`), for the owner only. Its `/api/*` edits the MISC lists (`LISTS`), uploads/deletes/renames pictures under `assets/shelf/source/<kind>/` (`KINDS`; gallery folders via `?folder=`), and runs the importers and tests (`TASKS`, one at a time, output streamed). Safety: listens on 127.0.0.1, requires `X-Dev: 1` (forces a CORS preflight it never answers) and a localhost `Host` (DNS rebinding), and `safeName` refuses anything path-like rather than cleaning it. New lists/importers: add them to `LISTS`/`TASKS` and to `FORMS`/`PICS`/`TASK_INFO` in `dev/dev.js`. `server.js` exports `serveStatic` and only listens when run directly.
- Opening `index.html` straight from disk also works. Sound falls back to plain `<audio>` there, and `fetch` doesn't work.

## Layout

| Path | What it is |
|---|---|
| `index.html` | Three "screens" in one page: `#menu`, `#about`, `#shelf`. Only one is shown at a time, chosen by the URL hash. |
| `css/*.css` | Styles split by feature: `base`, `frame` (shared screen frame), `shelf-floor` (3D stage, floors, walls, conveyor), `shelf-tiles`, `shelf-info`, `menu`, `about`, `transitions`, `gallery`, then the theme's sheet, then `motion` (reduced-motion kill switch, last). Loaded in that order by `index.html`, and the cascade depends on it. They use **only theme tokens**: no literal colours, fonts or JS-awaited timings. Each `<link>` has `data-part` so a theme can swap the whole file. Always dark today (`color-scheme` comes from the theme). |
| `themes/` | Themes. `themes/themes.js` (in `<head>`, after the stylesheets) lists them (`id`, `name`, `css`, `parts`, `assets` = bgm per screen, sfx.select, art.menu/art.about) and applies the saved one before first paint (`<html data-theme>`, `#themeCss` href, part hrefs). `themes/ps1-gundam/theme.css` = the original look: every token on `:root` (palette `--c-*` with `-rgb` triplets for alpha use as `rgb(var(--c-x-rgb) / a)`, component tokens `--menu-*`, `--tile-*`, `--wall-*`, fonts `--font-body/head/ui/title`, `--tex-rendering`, timings `--t-*`) plus the Mechsuit @font-face. |
| `js/content.js` | **All editable content** (`window.SITE`): name, profile text, facts, links, and the `shelf` tree. |
| `js/data/*.js` | **Generated** by the import scripts. Never edit by hand. Each registers named lists in `window.SHELF_DATA` (`anime`, `manga`, `movies`, `models`, `mangaShelf`, and `gamesPS1`/`gamesPS2`/`gamesPS3`/`games360`/`gamesSNES`/`gamesGB`/`gamesDS`/`gamesSteam`, `events`). |
| `js/app/theme.js` | `App.theme`: `current`, `list()`, `set(id)` (saves, swaps links, art, fires `themechange`), `register()`, `asset("bgm.menu")` (falls back to the default theme), `ms("--t-x", fallback)`. audio.js takes its tracks/sound from it and re-syncs on `themechange`; router/gallery/conveyor wait `App.theme.ms(--t-*)`; `<img data-theme-art>` gets the theme's art; the menu's `#themeToggle` shows once 2+ themes exist. |
| `js/app/*.js` | The site code. Plain scripts sharing one `window.App` namespace (ES modules don't work on `file://`). Load order, as in `index.html`: `core` → `theme` → `audio` → `profile` → `menu` → `gallery` → `shelf/model` → `shelf/tiles` → `shelf/conveyor` → `shelf/screen` → `router`. A file may only use `App.*` parts from files above it. The map is at the top of `core.js`. |
| `tools/` | PowerShell import/texture scripts (see below), `smoke-test.js` (`npm test`) and `dev-server.js` (`npm run dev`). |
| `dev/` | The Dev Console page (owner-only; needs `npm run dev`). Not part of the public site. |
| `tests/smoke.js` | The smoke test's checks, run inside the page by `tools/smoke-test.js`. |
| `assets/shelf/*.png` | PS1 textures for the 1F category tiles. Originals are in `assets/shelf/source/`. |
| `assets/shelf/entries/` | Generated entry textures. The import scripts create and delete these files. |
| `assets/bgm/`, `assets/sfx/` | Per-screen looping music, and the button sound. |
| `MISC/` | Source data and references, not served: AniList and Letterboxd exports, `model-kits.txt`, lookup caches, reference images/videos. |

## The shelf (the core feature)

- `SITE.shelf` is a tree. A node with `children` is a floor of choices; any other node is a floor of `entries`, given inline or as `source: "<name>"` of a `SHELF_DATA` list (resolved in `js/app/shelf/model.js`, which warns in the console about unknown sources or nodes with both children and entries). 1F is the root, and choosing a tile drops the camera one floor (B1, B2, …).
- Where things live: data/tree helpers in `shelf/model.js`; tile markup (pure HTML builders) in `shelf/tiles.js`; page turns in `shelf/conveyor.js`; state, floors, info bar, search/sort/filter and input in `shelf/screen.js`.
- Entry floors show 2 rows × `--cols` per page. On floors with several pages, flat faded copies of the previous/next pages (`.shelf-belt`) peek out left/below, and flipping turns them like a conveyor (Web Animations API, animating the registered `--belt-*` mask properties).
- Clicking (or Enter on) an entry **locks** it (`state.locked`, `.shelf-layer.is-locked`): it stays selected and popped out, hover no longer moves the selection, and clicking it again / Esc unlocks (Esc goes up a floor only when nothing is locked). Floor changes, page flips and search/sort/filter unlock. Choice tiles still drill down on click. An entry's `url` opens only from the link button in the info bar (`#shelfLink`, labelled by site: MyAnimeList, Letterboxd...), never from the tile. The tile focus handler only reacts to `:focus-visible` (keyboard), because a mouse click also focuses the tile and would break the click-again-to-unlock toggle.
- **Galleries** (model kits, events): a folder named after an entry inside its picture folder (`source/models/God Gundam/`) becomes `entry.gallery = [{ tex, src, caption? }]` via `Set-Gallery` in `shelf-common.ps1`: each photo gets a PS1 texture in `assets/shelf/entries/` and a sharp copy (≤1200 px, PNG if the source is PNG else JPEG) in `assets/shelf/gallery/`; captions come from file names after the number; both are cleaned up by folder prefix like textures. On the site, tiles with 2+ photos get a camera badge (`.shelf-tile__photos`), the info bar a GALLERY button (`#shelfGallery`, or G), which locks the entry and calls `App.gallery.open()`. `js/app/gallery.js` + `css/gallery.css`: a full-screen `.select-screen` dialog over everything (`#main` inert while open), see-through with `backdrop-filter: blur()` so the shelf shows blurred behind it; its entrance (`.is-entering`, removed after 1.7 s or the drop-in would replay on the next photo) assembles it like the warp into the shelf: veil, header dash-ins, a round mecha HUD gauge (`.gallery__port`: tick ring + arcs spinning, cyan ring filling via registered `--gal-p`, centre counting to 100% via the integer `--gal-pct` and a CSS counter) that the centre frame then irises open out of (`clip-path: circle()`, ending at 160% so the glow isn't cut), side frames dash in from their own side (`translate` by `--o`), pointers/bar/thumbnails snap in; closing (`close()`) plays the exit first: `.is-leaving` for 0.56 s (keys swallowed, clicks off), static noise drawn once on a canvas into `--gal-static` rolls over it while the parts tear (`gal-tear`), then `gal-wipe` clips the whole gallery away top to bottom in steps with a scan bar on the cut; `finish()` hides it (and is used directly on hashchange and with reduced motion); frames sit at offset `--o` from the focus (short way round) and CSS transitions on `transform` turn the row; a frame wrapping from one end to the other gets `.is-jumping` (no transition). The focused frame swaps its texture for the sharp copy once it has loaded (`.has-full`); sharp copies load only for the focus and its neighbours. Keys/wheel are stopped inside it, so the shelf and router never see them. In headless Chrome CSS transitions don't finish, so screenshot it with transitions off.
- The bottom info bar has a fixed height (one-line name, three-line description; the link button and status keep their space, invisible, when empty) because the floor is centred in the space left over; anything that changes its height makes the floor jump.
- Entry fields: `title`, `image?`, `cover?` (remote image), `note?`, `meta?`, `score?` (0–10), `badge?` (short label, used for kit grades), `status?` (drives the status filter), `url?`.
- Tile art falls back in this order: image → 3D score block → 3D badge block → "?". An entry with both an image and a score alternates between them with a hologram glitch loop (`.shelf-holo`).
- Floors are real CSS 3D: `--tx/--tz` set the camera, `--level` and `--gap-z` set the depth, and the stairs/walls (`.shelf-rails`) are one wall per floor.
- **3D gotcha:** `filter`, `opacity < 1`, `clip-path` and `mask` on an element flatten `preserve-3d` for its subtree. Put those effects on leaf elements, not on 3D containers.

## Import scripts (run from the site folder, Windows PowerShell 5.1)

```powershell
powershell -ExecutionPolicy Bypass -File tools/anilist-import.ps1      # anime + manga  -> js/data/anilist.js
powershell -ExecutionPolicy Bypass -File tools/letterboxd-import.ps1   # movies         -> js/data/letterboxd.js
powershell -ExecutionPolicy Bypass -File tools/models-import.ps1       # MISC/model-kits.txt -> js/data/models.js
powershell -ExecutionPolicy Bypass -File tools/manga-shelf-import.ps1  # MISC/manga-shelf.txt -> js/data/manga-shelf.js (also run by anilist-import)
powershell -ExecutionPolicy Bypass -File tools/games-import.ps1        # MISC/games.txt -> js/data/games.js (one list per console)
powershell -ExecutionPolicy Bypass -File tools/events-import.ps1       # MISC/events.txt -> js/data/events.js
powershell -ExecutionPolicy Bypass -File tools/ps1-texture.ps1 -In <img> -Out <png> [-Facet 0.35] [-WhiteThreshold 244] [-Size 96]
```

- `tools/shelf-common.ps1` is shared and dot-sourced by the importers. `Write-ShelfData $Out $From ([ordered]@{ name = $entries })` writes a `js/data/` file; a new importer only picks a list name, and the new file goes into `index.html`'s script list. It also holds the picture matching rules: an ID beats an exact title, which beats a `Prefix+` match, and `A & B` puts several names in one file. Adding `.cutout` before the extension removes a white background. Each importer deletes only its own unused textures (by folder prefix).
- `manga-shelf-import.ps1` builds the physical Manga Shelf as a subset of the manga list: it reads `SHELF_DATA.manga` back with `Read-ShelfData` and copies each match's image/cover, score, status and url (no pictures or lookups of its own). Lines match by MAL ID, exact title key, or a unique title prefix; unmatched lines still appear as "?" tiles, with a warning.
- `games-import.ps1` writes one list per console (`games` + code; aliases like PSX/Xbox 360/PC map to the codes, unknown consoles get their own list plus a reminder to add a node in content.js). Box art comes from Wikipedia via the shared `Find-WikiImages` in `shelf-common.ps1` (also used for movie posters): it tries likely article names in batches, then search, and `Test-WikiPage` only accepts a page whose short description matches the importer's kinds regex, whose year (if any) is within 1 of the item's, and whose title matches (equal, prefix either way unless the rest is a number = a sequel, or the part after a colon; accents ignored, Roman numerals = digits). Kinds are checked against the description or the article name. Search results prefer an exact title match. A games.txt title can end in `{Article}` to force the article (`.Wiki`, which skips the title checks). Caches: `MISC/games/covers.json`, `cover-matches.txt`.
- Covers and posters are looked up once and cached in `MISC/*/covers.json` and `posters.json`. The site hotlinks the images; nothing is downloaded. AniList allows about 30 requests/min, and Wikipedia search about 1/s and returns 429s, which the scripts wait out. The first Letterboxd run takes several minutes. `MISC/letterbox exports/poster-matches.txt` lists which Wikipedia article each poster came from.
- `ps1-texture.ps1`: `-WhiteThreshold 256` keeps the background (photos, covers). Lower values remove neutral grey shadows. White enclosed inside a subject isn't removed (the removal fills inward from the edges); key it out first, e.g. `ffmpeg -vf "format=rgba,colorkey=0xFFFFFF:0.12:0.05"`. It falls back to Windows' WIC decoder for WebP, including WebP files misnamed `.png`.
- **PowerShell 5.1 gotcha:** a `.ps1` file without a BOM is read as ANSI, so put non-ASCII characters in as `[char]0x2605` etc., not literally.

## Conventions

- **Theme-ready styling:** in `css/*.css` never write a literal colour, font name or a duration that JS waits for. Use (or add) a token, and define every new token in each theme's `theme.css` (new ones in `themes/ps1-gundam/theme.css` with today's value). Colours used with alpha get a `-rgb` triplet too. If a JS wait must match a CSS animation, add a `--t-*` token and read it with `App.theme.ms()`. Theme-specific pictures, music and sounds go in the theme's `assets`, not in markup or scripts. After restyling shared CSS, `node tools/style-snapshot.js` before/after (`--compare`) proves the look didn't move.
- Match the existing look: Russo One for UI text, Mechsuit (`assets/fonts`) for big titles, purple→orange→purple gradients, chunky PS1 pixels (`.ps1-tex` + `image-rendering: pixelated`), steps()-based glitchy animations.
- Every animation must respect `prefers-reduced-motion`: CSS ones are covered by the kill switch in `css/motion.css`; JS ones (Web Animations, timed waits) must check `App.reduceMotion()`.
- New feature code goes in its own `js/app/` file (and `css/` file) rather than growing `shelf/screen.js`; expose what others need on `App`, add the file to `index.html` in dependency order, and list it in the map at the top of `core.js`.
- Line endings are CRLF throughout.
- Keep keyboard support working everywhere: roving tabindex on tiles, arrows/Home/End/PageUp/PageDown/Esc, focus on screen change.
- Comments explain *why* in plain words. Keep `README.md` in sync when user-facing steps change.

## Testing

**Run `npm test` after every change** (about 3 s). `tools/smoke-test.js` injects an error/warning hook and `tests/smoke.js` into a temporary copy of `index.html`, then runs it in headless Chrome with `--dump-dom`. It checks: no script errors/warnings; all local pictures load; for 1F and every floor below it: it opens, has the right tile count, hovering selects each tile, the info bar and floor don't move, the hit square under each tile hits that tile, and pages flip and settle; and the profile and menu screens open. Add checks to `tests/smoke.js` when adding features. It turns off CSS transitions (headless timing) and waits out the shelf's ~3.3 s warp entrance; `--keep` keeps the temporary page for debugging.

For anything visual, also check by eye with headless Chrome (`C:\Program Files\Google\Chrome\Application\chrome.exe --headless=new --screenshot ...`):
- Write a temporary copy of `index.html` **inside the project folder** (relative paths and `file://` need it), set `location.hash`, script clicks with `setTimeout`, and delete the copy afterwards.
- Headless doesn't advance CSS transitions/animations reliably, so inject `*{transition:none!important}` and pause or offset animations to capture specific frames. For phone widths, render through an `<iframe>` (headless has a minimum window width).
- For logic, use `--dump-dom` with a probe script that writes results into a `<pre>`.
- Audio can't be heard headless; check it by stubbing `HTMLMediaElement.prototype.play`.

## Content notes

- The BGM is the game's actual soundtrack, and the covers/posters are hotlinked from AniList and Wikipedia. Remind the user about copyright and third-party requests before they publish anything.
- **Publishing:** `npm run package` (`tools/package-site.js`) builds `dist/` from an allow-list (`index.html`, `css`, `js`, `themes`, `assets` minus `assets/shelf/source`) and fails if any copied text file contains an account name (read from the AniList XML `user_name` and the Letterboxd export folder name), a `MISC/` path, a profile link, or any line of the owner's `MISC/private-words.txt` (e.g. their town) — never add those words to public files. Only what the site displays may be public: never put export data, usernames or private paths in `js/`, `css/`, `themes/` or `assets/` (that's why generated `js/data` headers name only the script). New public folders must be added to `ALLOW`. `.gitignore` keeps `MISC/`, `assets/shelf/source/` and `dist/` out of git.
