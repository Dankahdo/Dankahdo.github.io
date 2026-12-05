/* ============================================================
   EDIT THIS FILE to change everything on the site.
   No other file needs to change for content updates.
   ============================================================ */
window.SITE = {
  name: "Daniel", // shown on the menu (1P) and the profile screen
  tagline: "Gorrila with rocket boots.",
  email: "", // shown as a link on the profile; leave "" to hide it
  avatar: "", // e.g. "assets/me.jpg"; leave "" to show your initials

  // Links on the profile screen. type picks the icon: github, linkedin, x, or link
  socials: [
    { type: "github", label: "GitHub", url: "https://github.com/dankahdo" },
  ],

  // Profile text, one string per paragraph
  about: [
    "The only person with opinons that actually matter.",
    "Consider it an honor if you know me.",
  ],

  // The stat sheet on the profile card
  facts: [
    { label: "Based in", value: "United States" },
    { label: "Into", value: "Anime, manga, Gunpla" },
    { label: "Currently", value: "reading" },
    { label: "Fun fact", value: "I lost 15 pounds catching up to one piece in middle shcool" },
  ],

  // "What's on my shelf": the arcade select screen.
  // Top floor (1F) = these categories. Choosing one drops down to its floor (B1),
  // a grid of slots holding its entries. Empty slots fill out the rest of the page.
  //
  // Category fields:
  //   image:   a PS1-style texture made with tools/ps1-texture.ps1 (see README).
  //            Leave it out to show the "?" random-select tile instead.
  //   children: optional sub-categories (same fields as a category). Choosing the
  //            category drops to a floor of these instead, and each one has its
  //            own entries one floor further down. Use this OR entries/source.
  //   source:  the name of an imported list in js/data/ ("anime", "manga", "mangaShelf", "gamesPS2" ..., "events",
  //            "movies", "models"), instead of writing entries here. A new
  //            importer just picks a new name (see Write-ShelfData in
  //            tools/shelf-common.ps1) and its file is added to index.html.
  //   look:    "book" makes a picture pop out as a 3D volume (cover, spine, pages)
  //            instead of a flat picture, e.g. for manga. "disc" makes it a game
  //            disc with the cover on its label; "disc black" / "disc blue" colour
  //            the data side like PS1 / PS2 discs; "ps1" is that black disc floating
  //            over an original PlayStation, "ps2" the blue one over a PS2 slim, "x360" a silver one beside a standing Xbox 360, "ps3" a silver one on its own. "cart" makes it an SNES cartridge,
  //            "snes" that cartridge in an SNES console. "tv" plays it on a CRT,
  //            with the score swapping in on the screen. "projector" keeps the
  //            picture as is and adds a film projector shining onto it. "ds"
  //            shows the cover on an open DS Lite, the score on its touch screen.
  //            The first word picks the look, a second is a variant of it. A
  //            misspelt look shows the plain picture and warns in the console.
  //            The looks are listed in LOOKS in js/app/shelf/looks.js.
  //   case: "wood" puts display furniture at the back of the floor ("wood": a
  //            bookcase; "rack": a CD tower; "stand": a stepped cartridge stand) holding every entry; a picked entry flies out of it to
  //            its tile. What stands in it follows the floor's look (book:
  //            spines; tv, ps2, x360, ps3: cases, whose disc comes out; snes: carts, which go into the console); the
  //            kinds are in STOW in js/app/shelf/case.js (and case-*.js), the
  //            furniture styles in css/shelf-case.css.
  //   entries: the items on that floor. Each entry can have:
  //     { title: "RX-78-2 Gundam (HG)",          // shown on the tile and nameplate
  //       image: "assets/shelf/kits/rx78.png",  // optional PS1 texture
  //       note:  "My first kit. Panel lined.",  // optional description
  //       meta:  "Built 2024",                  // optional badge, e.g. a rating or volume count
  //       url:   "https://..." }               // optional link, opens in a new tab
  shelf: [
    {
      title: "Anime / Manga List",
      short: "Anime Log",
      image: "assets/shelf/anime.png",
      description: "Everything I've watched and read, with ratings and what I'm on right now.",
      children: [
        {
          title: "Anime",
          short: "Anime",
          image: "assets/shelf/anime.png",
          description: "Every series and film I've watched, with ratings and what I'm on right now.",
          // Imported from AniList into js/data/anilist.js (see tools/anilist-import.ps1)
          source: "anime",
          look: "tv", // plays on a little CRT on a DVD player
          case: "wood", // ...whose DVD comes out of a case on a shelf at the back
        },
        {
          title: "Manga",
          short: "Manga",
          image: "assets/shelf/manga.png",
          description: "Every manga I've read or am still reading, with ratings.",
          source: "manga",
          look: "book", // covers pop out as little 3D volumes
          case: "wood", // ...out of a bookcase at the back (a stretch of the list at a time)
        },
        {
          title: "Physical Manga",
          short: "Manga Shelf",
          image: "assets/shelf/manga-shelf.png",
          description: "The volumes actually sitting on my shelf.",
          // From my manga shelf list via js/data/manga-shelf.js (see tools/manga-shelf-import.ps1);
          // pictures and scores come from the Manga list
          source: "mangaShelf",
          look: "book",
          case: "wood", // a bookcase at the back that the volumes come out of
        },
      ],
    },
    {
      title: "Movies / Shows",
      short: "Movies",
      image: "assets/shelf/movies.png",
      description: "Films and series I love, rewatch, or think you should see.",
      // Imported from Letterboxd into js/data/letterboxd.js (see tools/letterboxd-import.ps1)
      source: "movies",
      look: "projector", // the poster is thrown onto the tile by a little film projector
    },
    {
      title: "Model Kit Collection",
      short: "Model Kits",
      image: "assets/shelf/models.png",
      description: "The kits I've built, the ones in progress, and the backlog still in the box.",
      // From my model kit list via js/data/models.js (see tools/models-import.ps1)
      source: "models",
    },
    {
      title: "Games",
      short: "Games",
      image: "assets/shelf/games.png",
      description: "What I'm playing, what I've beaten, and the classics I keep going back to.",
      // B1 = pick a console, B2 = that console's games, from my games list via
      // js/data/games.js (see tools/games-import.ps1). Each console shows its
      // badge as a 3D block until it gets an image.
      children: [
        { title: "PlayStation", short: "PS1", badge: "PS1", image: "assets/shelf/ps1.png", description: "Games on the original PlayStation.", source: "gamesPS1", look: "ps1", case: "rack" },
        { title: "PlayStation 2", short: "PS2", badge: "PS2", image: "assets/shelf/ps2.png", description: "Games on the PlayStation 2.", source: "gamesPS2", look: "ps2", case: "wood" },
        { title: "PlayStation 3", short: "PS3", badge: "PS3", image: "assets/shelf/ps3.png", description: "Games on the PlayStation 3.", source: "gamesPS3", look: "ps3", case: "wood" },
        { title: "Xbox 360", short: "Xbox 360", badge: "360", image: "assets/shelf/xbox360.png", description: "Games on the Xbox 360.", source: "games360", look: "x360", case: "wood" },
        { title: "Super Nintendo", short: "SNES", badge: "SNES", image: "assets/shelf/snes.png", description: "Games on the Super Nintendo.", source: "gamesSNES", look: "snes", case: "stand" },
        { title: "Game Boy", short: "Game Boy", badge: "GB", image: "assets/shelf/gameboy.png", description: "Games on the Game Boy.", source: "gamesGB" },
        { title: "Nintendo DS", short: "DS", badge: "DS", image: "assets/shelf/ds.png", description: "Games on the Nintendo DS.", source: "gamesDS", look: "ds", case: "rack" },
        { title: "Steam", short: "Steam", badge: "PC", image: "assets/shelf/steam.png", description: "Games in my Steam library.", source: "gamesSteam" },
      ],
    },
    {
      title: "Events / Locations",
      short: "Events",
      image: "assets/shelf/events.png",
      description: "Places I've been and events I've gone to: Gundam Base trips, cons, and more.",
      // From my events list via js/data/events.js (see tools/events-import.ps1)
      source: "events",
    },
    {
      title: "Music",
      short: "Music",
      image: "assets/shelf/music.png",
      description: "Albums, artists and soundtracks on repeat.",
      entries: [],
    },
    {
      title: "Misc.",
      short: "Misc.",
      description: "Whatever else ends up on the shelf.",
      entries: [],
    },
  ],
};
