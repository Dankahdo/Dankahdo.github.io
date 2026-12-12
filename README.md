# About Me Website

A personal "about me" site styled like a PS1 game: a main menu that opens a Profile screen and a Shelf screen (anime, manga, movies, model kits and more). Built with plain HTML, CSS and JavaScript, with no build step and no dependencies.

## Preview locally

```bash
npm start
```

Then open http://localhost:3000. You can also double-click `index.html` to open it straight in your browser.

## Dev Console (for you only)

```bash
npm run dev
```

Then open http://localhost:3001/dev/. It runs on this computer only and does the file editing and script running for you:

- **Lists:** edit `model-kits.txt`, `games.txt`, `events.txt` and `manga-shelf.txt` in the browser. The "Add a line" form writes a correctly bracketed line, so you don't have to remember the format. **Save & import** saves and runs that list's import script. Ctrl+S saves.
- **Pictures:** pick a list to see every entry with its picture (yours, a remote cover, or none; tick "Only entries without a picture" to find the gaps). Drop an image on an entry, or use Set picture, and it's saved in the right folder named after the entry, replacing its old picture. For model kits and events, drop several (or use Add photos) to build a gallery; Caption renames a gallery photo. Tick "Remove white background" for `.cutout`. With "Import after each change" on, the right import script runs after every change.
- **Run:** buttons for every import script and the tests. Everything they print shows under Output as it happens.

The site itself is served at http://localhost:3001/ too, so you can check the result straight away. Nothing here is needed by the public site.

## Edit your content

Your name, profile text, stat sheet, links and shelf categories live in **`js/content.js`**. Change that file and refresh the page.

- **Photo:** put an image in `assets/` (e.g. `assets/me.jpg`) and set `avatar: "assets/me.jpg"`.
- **Shelf images:** the "What's on my shelf" tiles use small PS1-style textures. To make one, put the original image in `assets/shelf/source/` and run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/ps1-texture.ps1 -In assets/shelf/source/models.png -Out assets/shelf/models.png
  ```
  The script removes a plain white background, shrinks the image, adds low-poly facets and 15-bit dithered color. Then set `image: "assets/shelf/models.png"` on the item in `content.js`. Optional settings: `-Facet` (0 to 1, how strongly faceted), `-Size` (texture size, default 96), and `-WhiteThreshold` (lower it if background is left behind, raise it if parts of the subject get cut out).
- **Anime / manga lists:** the Anime Log is filled from AniList. In AniList go to Settings → Apps and export both lists (MyAnimeList XML). Save them over the files in `MISC/anilist exports/`, then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/anilist-import.ps1
  ```
  This rewrites `js/data/anilist.js`. Entries are sorted watching/reading first, then completed by score, then on hold, planned and dropped. Each one links to its MyAnimeList page.
- **Movies:** the Movies floor is filled from Letterboxd. In Letterboxd go to Settings → Data → Export your data, and unzip the export into `MISC/letterbox exports/` (the newest folder there is used). Then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/letterboxd-import.ps1
  ```
  This rewrites `js/data/letterboxd.js`. Every film you've watched or put on your watchlist becomes an entry. Your star rating shows as a score out of 10 (4½★ = 9/10), and the info bar shows the year, when you watched it, rewatches, likes and the start of your review. Each entry links to its Letterboxd page. Posters come from Wikipedia, looked up by title and year and remembered in `MISC/letterbox exports/posters.json`. The first run takes a few minutes, because Wikipedia allows about one lookup a second. Your own pictures go in `assets/shelf/source/movies/`, named like the anime ones (`Perfect Blue.png`, `Spider-Man+.png`). `-NoPosters` and `-RefreshPosters` work like the cover options.
- **Model kits:** keep your list in `MISC/model-kits.txt`, one kit per line: `[build grade] [name] [date] [thoughts]`, e.g. `[RG] [Zaku II] [2024-08-14] [The inner frame is wild for the price.]`. Leave the date empty (`[]`) for kits in progress or in the backlog. Then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/models-import.ps1
  ```
  This rewrites `js/data/models.js`. Kits are listed newest first. The grade is the big 3D block on kits without a picture, and visitors can filter by grade. Pictures go in `assets/shelf/source/models/`, named after the kit (same rules as the anime pictures).
- **Photo galleries (model kits and events):** for several photos of one kit or event, make a folder named after it in `assets/shelf/source/models/` (or `events/`) and put the photos in it, e.g. `God Gundam/01 Front.jpg`, `02 Back view.jpg`. Run the import script again. On the site the tile gets a camera badge with the photo count, and the info bar a **GALLERY** button (or press G) that opens a full-screen stage select: the photo in focus is sharp in a glowing frame, its neighbours tilt away as PS1 textures, and the arrow keys, wheel, swipes, side frames or thumbnails turn it. Photos show in file-name order; the words after the number become the caption. The first photo is the tile picture unless there is also a single picture named after the entry.
- **Events:** keep the list in `MISC/events.txt`, one per line: `[date] [name] [where] [thoughts]`, e.g. `[2024-11] [Gundam Base Tokyo] [Odaiba, Tokyo] [the life-size Unicorn at night]`. Then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/events-import.ps1
  ```
  This rewrites `js/data/events.js`, newest first. The year is the 3D block on events without a photo, and visitors can filter by year. Photos go in `assets/shelf/source/events/` (one picture named after the event, or a gallery folder).
- **Manga shelf (the volumes you own):** keep the list in `MISC/manga-shelf.txt`, one series per line: `[title] [volumes] [thoughts]`, e.g. `[Chainsaw Man] [1-11] [the covers alone are worth it]`. Write the title as it appears on the Manga floor (or its MyAnimeList ID). Each series takes its picture, score and link from your manga list, so there's nothing else to add. Then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/manga-shelf-import.ps1
  ```
  This rewrites `js/data/manga-shelf.js`, in the order of your list. It warns about titles it can't find on the Manga list or that could mean several manga. The AniList import runs this too, so the shelf picks up new covers and scores.
  - **Owned and missing volumes:** write what you own as `1-11`, `1-3, 5, 7` or `all`, and the site works out what's missing. Tiles show a count (`12/39`), the Status filter has **Missing volumes** / **Complete sets** / **Volumes not listed**, you can sort by most missing, and the **VOLUMES** button (or V) opens a checklist of every volume.
  - Finished series already know their total from the AniList export (the Japanese edition). For a series still running, or an edition with a different count, add it yourself: `[1-12 of 39]`. Raise that number when a new volume comes out. Series with empty brackets aren't tracked; the import lists them.
- **Games:** keep your list in `MISC/games.txt`, one game per line: `[console] [title] [status] [score] [thoughts]`, e.g. `[PS2] [Shadow of the Colossus] [Beaten] [10] [the best boss fights ever made]`. The console is PS1, PS2, PS3, 360, SNES, GB, DS or Steam, and the game goes on that console's floor. Status and score can be left empty (`[]`). Add the year when a name is shared, e.g. `Doom (1993)`. Then run:
  ```powershell
  powershell -ExecutionPolicy Bypass -File tools/games-import.ps1
  ```
  This rewrites `js/data/games.js`. Each console's games are sorted by status (playing, beaten, on hold, backlog, dropped), then by score. Console games use that console's North American box from the [libretro-thumbnails](https://github.com/libretro-thumbnails) collections (`MISC/games/boxart-matches.txt` lists which), so a PS2 game shows its PS2 box. Games without one there use their cover from Wikipedia, looked up by title (and year) and remembered in `MISC/games/covers.json`. `MISC/games/cover-matches.txt` lists which article each Wikipedia cover came from. If one comes from the wrong article, name the right one in curly brackets after the title, e.g. `[Kingdom Hearts HD 1.5 + 2.5 Remix {Kingdom Hearts HD 1.5 Remix}]`, and run the script again. If one is missing, put your own picture in `assets/shelf/source/games/`, named after the game (same rules as the anime pictures). A game on another console (e.g. `[Switch]`) gets its own list, and the script tells you what to add to `content.js` to show it. `-NoCovers` and `-RefreshCovers` work like the AniList options.
- **AniList covers:** entries you haven't given a picture use their cover art from AniList, looked up by MyAnimeList ID when you run the import script. Lookups are remembered in `MISC/anilist exports/covers.json`, so only new entries are looked up next time. Add `-RefreshCovers` to look everything up again, or `-NoCovers` to turn covers off. The covers load from AniList's image server. If one can't load, that entry shows its score instead.
- **Pictures for anime / manga entries:** put images in `assets/shelf/source/anime/`, `manga/`, or `shared/` (both lists), then run the import script above. The file name says which entries the picture is for. Capitals, spaces and punctuation don't matter.
  - `21.jpg`: the entry with that MyAnimeList ID, which is the number in its link (anime/ and manga/ only)
  - `Sousou no Frieren.png`: the entry with exactly that title
  - `Dragon Ball+.png`: every entry whose title **starts with** "Dragon Ball" (Z, Super, GT, the movies…)
  - `Bleach & Burn the Witch.png`: several names in one file, joined by ` & `

  When more than one picture fits, the most specific wins: an ID beats a title, a title beats a `+` name, and a longer `+` name beats a shorter one. A list's own folder beats `shared/`. Each picture becomes one PS1 texture that all its entries share, and textures nothing uses any more are deleted. The script warns you about any file that matches nothing. Pictures keep their background. Add `.cutout` before the extension (`Dragon Ball+.cutout.png`) to remove a plain white background instead. Entries without a picture show their score as a 3D block.
- **Sound effect:** `assets/sfx/select.mp3` plays whenever something is pressed. Replace that file to change the sound; the volume is `VOLUME` in the sound effects part of `js/app/audio.js`. Visitors can switch it off with the SFX button on the menu.
- **Music:** each screen loops its own track from `assets/bgm/`: `menu.mp3`, `about.mp3` and `shelf.mp3`. Replace a file to change that screen's music; the volume is `VOLUME` in the background music part of `js/app/audio.js`. Browsers only allow music after the visitor's first click or key press, so it starts then. Visitors can switch it off with the BGM button on the menu.
- **Menu options:** the menu bars are links in `index.html` (`#menuList`). Each one opens the screen with the matching `id`.
- **Colors, fonts and the look:** all in the theme, `themes/ps1-gundam/theme.css` (see Themes below).

## Adding to the shelf

- **A new category or floor:** add a node to `shelf` in `js/content.js`. A node with `children` becomes a floor of choices; a node with `entries` (a list written right there) or `source` (an imported list) becomes a floor of slots. Floors can nest as deep as you like.
- **A new imported list:** write an import script in `tools/` like `models-import.ps1`. Dot-source `tools/shelf-common.ps1` and finish with `Write-ShelfData`, giving the list a name (e.g. `games_ps2`). Add the file it writes in `js/data/` to the scripts at the bottom of `index.html`, then use `source: "games_ps2"` on the node in `content.js`.

## Themes

The whole look comes from a theme in `themes/`. Today there is one, `ps1-gundam`. A theme can go as deep as you like:

- **Recolour / re-font:** every colour, font, effect (e.g. the PS1 pixelation) and transition length is a token in the theme's `theme.css`. Change the values and the whole site follows.
- **Restyle:** `theme.css` loads after the site's own styles, so it can restyle any part outright: frames, tiles, menu bars, its own animations.
- **Redesign a part:** a theme can replace a whole stylesheet in `css/` with its own (`parts` in `themes/themes.js`), e.g. a completely different tile or menu design.
- **Its own music, sounds and key art:** `assets` in `themes/themes.js`; anything left out uses the default theme's.

To make a new theme, copy `themes/ps1-gundam/` to a new folder, change it, and add an entry for it to `themes/themes.js`. As soon as there are two, a **Theme** button appears on the main menu next to BGM/SFX; the choice is remembered. To check that a change to the shared styles didn't change the look, take a snapshot before and compare after:

```bash
node tools/style-snapshot.js before.json
# ...make the change...
node tools/style-snapshot.js after.json --compare before.json
```

## Check that everything works

```bash
npm test
```

This opens the site in headless Chrome and goes through it like a visitor: every floor of the shelf, hovering every tile, flipping pages, and the other screens. It also loads every local picture. It prints what passed and what didn't. A mistake in `content.js`, like a `source` name with no matching list, shows up here too. It needs Google Chrome installed; set `CHROME` to its path if it isn't found.

## Features

- Main menu like a PS1 game: arrow keys or hovering move the highlight, Enter or a click opens a screen, and Esc goes back. Each screen has its own address (`#menu`, `#about`, `#shelf`), so links and the browser's back button work.
- Shelf select screen with 3D floors, search, sort and status filter for the anime and manga lists. Hovering previews an entry; clicking locks it in place (click again or press Esc to let go), and its MyAnimeList / Letterboxd page opens from the button in the info bar.
- Works on phones, and respects the reduced-motion setting
- Accessibility basics: skip link, keyboard control throughout, focus outlines
## Hosting

Only what the site displays goes public. Package it first:

```bash
npm run package
```

This copies just the public site (`index.html`, `css/`, `js/`, `themes/`, `assets/` without `assets/shelf/source/`) into `dist/`, and upload **the contents of `dist/`** to your host. Your AniList/Letterboxd exports and lists (`MISC/`), the original pictures, the Dev Console, tools and tests stay on your computer. It then checks every packaged file for your account names (read from your exports), paths into `MISC/` and profile links, and refuses (deleting `dist/`) if it finds any. To block anything else (a place, a real name...), add it to `MISC/private-words.txt`, one per line; packaging refuses if any of them shows up in a public file. Run it again after every change you want to publish.

If you use git, `.gitignore` already keeps `MISC/`, the original pictures and `dist/` out of it. On a free GitHub plan the repository behind GitHub Pages has to be public, so either publish `dist/` from its own repository or use a host that deploys from a private one or from a dropped folder (Netlify, Cloudflare Pages).

Any of these host `dist/` for free:

- **GitHub Pages:** push the repo, then turn on Pages in Settings → Pages.
- **Netlify** or **Cloudflare Pages:** drag and drop the folder, or connect the repo.

When you buy a domain, point it at the host from the host's "custom domain" settings.
