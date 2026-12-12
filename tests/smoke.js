/* Smoke test, run by tools/smoke-test.js (npm test) inside a temporary copy of
   index.html in headless Chrome. It drives the site like a visitor would
   (clicks, hovers, page flips) and writes a JSON report into
   <pre id="smoke-report">, which the runner reads back.

   What it checks:
   - no script errors or shelf warnings (e.g. an unknown `source` in content.js)
   - every local picture named in content.js and js/data/ loads
   - every floor of the shelf: it opens, shows the right number of tiles, the
     info bar and floor don't move while hovering, the mouse lands on the tile
     under it, pages flip and settle cleanly, and pop-out figures have the
     floor's look and leave the tile's title and their name clear
   - the menu and profile screens open
   Add a check by adding a step to `run` below. */
(() => {
  const report = { checks: [], log: window.__smoke.log };
  const check = (name, ok, detail = "") => report.checks.push({ name, ok: !!ok, detail: ok ? "" : String(detail) });
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s) => document.querySelector(s);
  const layer = () => $("#shelfStack .is-current");
  const tiles = () => [...layer().querySelectorAll(":scope > .shelf-tile")];
  const hover = (t) => t.querySelector(".shelf-tile__hit").dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  const STEP = 1300; // longer than a floor change or page turn

  // Every local picture in the content: tile art, kit pictures, generated textures
  const pictures = () => {
    const seen = new Set();
    const walk = (n) => {
      if (n.image && !/^https?:/.test(n.image)) seen.add(n.image);
      (n.children || []).forEach(walk);
      (n.entries || []).forEach(walk);
    };
    App.model.root.children.forEach(walk);
    return [...seen];
  };
  const loads = (src) => new Promise((r) => {
    const img = new Image();
    img.onload = () => r(true);
    img.onerror = () => r(false);
    img.src = src;
  });

  // Every floor below 1F, as the list of tile indexes that leads to it
  const floorPaths = () => {
    const out = [];
    const walk = (n, path) => (n.children || []).forEach((c, i) => {
      out.push([...path, i]);
      walk(c, [...path, i]);
    });
    walk(App.model.root, []);
    return out;
  };

  // Pop-out figures. Only the selected tile has one (screen.js builds it on
  // selection), so each tile with a picture is hovered first. On a floor with a
  // look, the figure must have that look's shape (App.looks.LOOKS[look].test);
  // elsewhere it stays a plain picture.
  // And no solid part of a figure may cover its tile's title or the figure's own
  // name above it: the big 3D looks kept doing that while they were being sized.
  // Boxes can't tell (a face's bounding box is far bigger than its shape, and
  // knows nothing of depth), so the check asks the browser: for the length of
  // the check only the figure's solid parts, the title and the name take the
  // mouse, and elementFromPoint at points over the title's and the name's text
  // returns whatever is really in front there. A freshly built figure is at the
  // start of its animations, so this measures the same pose every run; the score
  // half of a picture/score swap is hidden then, so it's left out. So is a DVD
  // case (case-dvd.js): it's built into the TV but stands in front of the shelf,
  // far behind the figure.
  const COVER_LIMIT = 0;
  const SOLID = '[class*="__face"], .ps1-tex, .shelf-3d__face, .shelf-ps1__lid, .shelf-proj__reel';
  const coverStyle = `.shelf-pop, .shelf-pop * { pointer-events: none !important; }
    .shelf-pop__icon :is(${SOLID}), .shelf-pop__name, .shelf-tile__label { pointer-events: auto !important; }
    .shelf-holo__b, .shelf-holo__b *, .shelf-pop__icon .shelf-dvdcase * { pointer-events: none !important; }`;
  // The share of points over el's text where a part of fig is in front
  const coveredShare = (el, fig) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const r = range.getBoundingClientRect();
    let hits = 0, n = 0;
    for (let x = 0.1; x < 0.95; x += 0.2) {
      for (let y = 0.25; y < 0.8; y += 0.25) {
        n++;
        if (fig.contains(document.elementFromPoint(r.left + r.width * x, r.top + r.height * y))) hits++;
      }
    }
    return hits / n;
  };
  const checkLook = async (name, node) => {
    const look = (node.look || "").split(" ")[0];
    const def = App.looks.LOOKS[look];
    const roots = Object.values(App.looks.LOOKS).map((l) => l.test[0]).join(", ");
    const withPic = tiles().filter((t) => t.querySelector(".shelf-tile__art img"));
    const style = document.createElement("style");
    style.textContent = coverStyle;
    let wrong = 0;
    let worst = { share: 0 };
    for (const t of withPic) {
      hover(t);
      await sleep(20);
      const fig = t.querySelector(".shelf-pop__icon");
      // figures flying in or home (display furniture) land first; headless Chrome
      // doesn't reliably fire their finish events, so settle() lands them by hand
      App.cases.settle(layer());
      fig.getAnimations().forEach((a) => a.finish());
      const shaped = def ? fig.querySelectorAll(`${def.test[0]} ${def.test[1]}`).length === def.test[2] : !fig.querySelector(roots);
      if (!shaped) wrong++;
      document.head.append(style);
      for (const [what, el] of [["title", t.querySelector(".shelf-tile__label")], ["name", t.querySelector(".shelf-pop__name")]]) {
        const share = coveredShare(el, fig);
        if (share > worst.share) worst = { share, tile: t.dataset.i, what };
      }
      style.remove();
    }
    check(def ? `${name}: pictures pop out in the ${look} look` : `${name}: plain pop-outs`, !wrong, `${wrong} of ${withPic.length} wrong`);
    // A floor with display furniture: an item per entry (or, for a long list, a
    // run of them taking in every tile on the page), and only the picked one is out
    // (a list with nothing in it yet, e.g. a console with no games: the
    // furniture stands there empty)
    if (node.case && !(node.entries || []).length) {
      check(`${name}: the case stands empty`, !!layer().querySelector(".shelf-case") && !layer().querySelector(".shelf-case__item"));
    } else if (node.case) {
      // (not the glimpses of the shelves before and after a long list's stretch)
      const items = [...layer().querySelectorAll(".shelf-case__row:not(.shelf-case__row--peek) > .shelf-case__item")];
      const at = items.map((b) => +b.dataset.i);
      const want = (node.entries || []).length;
      const run = at.every((n, k) => n === at[0] + k);
      const onPage = tiles().filter((t) => !t.classList.contains("is-empty")).every((t) => at.includes(+t.dataset.i));
      check(`${name}: the case holds the entries`, items.length && run && onPage && (items.length === want || at[0] % tiles().length === 0),
        `${items.length} items (from ${at[0]}) for ${want} entries`);
      const out = items.filter((b) => b.classList.contains("is-out"));
      const picked = withPic[withPic.length - 1];
      check(`${name}: only the picked item is out of the case`, out.length === 1 && out[0].dataset.i === picked?.dataset.i, `${out.length} out`);
    }
    check(`${name}: pop-outs leave the title and name clear`, worst.share <= COVER_LIMIT,
      `tile ${worst.tile}: the figure covers ${Math.round(worst.share * 100)}% of the ${worst.what}`);
  };
  const checkFloor = async (name, expected) => {
    const ts = tiles();
    check(`${name}: shows ${expected} tiles`, ts.length === expected, `found ${ts.length}`);
    // Hovering each tile selects it, and nothing around the floor moves
    const barHeights = new Set();
    const floorTops = new Set();
    let wrongPick = null;
    let missed = null;
    for (const t of ts) {
      hover(t);
      await sleep(20);
      if (!t.classList.contains("is-selected") && !wrongPick) wrongPick = t.dataset.i;
      barHeights.add($("#shelf .select-screen__info").offsetHeight);
      floorTops.add(Math.round(layer().getBoundingClientRect().top));
      // The mouse lands on this tile at the centre of its flat hit square
      const r = t.querySelector(".shelf-tile__hit").getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const under = hit?.closest(".shelf-tile");
      if (under !== t && !missed) {
        const what = under ? `tile ${under.dataset.i}` : hit ? `${hit.tagName.toLowerCase()}${hit.id ? "#" + hit.id : ""}.${[...hit.classList].join(".")}` : "nothing";
        missed = `${t.dataset.i} at ${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)} (got ${what})`;
      }
    }
    check(`${name}: hovering selects each tile`, !wrongPick, `tile ${wrongPick} didn't select`);
    check(`${name}: info bar keeps its height`, barHeights.size <= 1, [...barHeights].join(" / "));
    check(`${name}: floor stays put while hovering`, floorTops.size <= 1, [...floorTops].join(" / "));
    check(`${name}: mouse hits the tile under it`, !missed, `tile ${missed}`);
  };

  const checkPaging = async (name) => {
    const pager = $("#shelfPager");
    if (pager.hidden) return;
    const pageText = () => $("#shelfPage").textContent;
    const pages = +pageText().split("/")[1];
    const settled = () => {
      const el = layer();
      const belts = el.querySelectorAll(":scope > .shelf-belt").length;
      const hidden = getComputedStyle(tiles()[0]).visibility !== "visible";
      return belts === 2 && !el.classList.contains("is-belting") && !hidden;
    };
    $("#shelfNext").click();
    await sleep(STEP);
    check(`${name}: next page`, pageText() === `Page 2/${pages}`, pageText());
    check(`${name}: page turn settles`, settled(), "conveyor copies left behind or tiles still hidden");
    $("#shelfPrev").click();
    await sleep(STEP);
    check(`${name}: previous page`, pageText() === `Page 1/${pages}`, pageText());
    check(`${name}: page turn back settles`, settled(), "conveyor copies left behind or tiles still hidden");
    // A touch swipe sideways flips too, and the tap ending it doesn't lock a tile
    const swipe = async (dx) => {
      const r = tiles()[0].getBoundingClientRect();
      const at = (x) => ({ bubbles: true, pointerId: 7, pointerType: "touch", clientX: x, clientY: r.top + 5 });
      const x0 = r.left + r.width / 2;
      tiles()[0].dispatchEvent(new PointerEvent("pointerdown", at(x0)));
      tiles()[0].dispatchEvent(new PointerEvent("pointerup", at(x0 + dx)));
      tiles()[0].click();
      await sleep(STEP);
    };
    await swipe(-80);
    check(`${name}: swipe left = next page`, pageText() === `Page 2/${pages}`, pageText());
    check(`${name}: swipe doesn't lock a tile`, !layer().classList.contains("is-locked"));
    await swipe(80);
    check(`${name}: swipe right = previous page`, pageText() === `Page 1/${pages}`, pageText());
  };

  // On the first entries floor that has links: click to lock, hover elsewhere,
  // the link button, clicking again / Esc to unlock
  const checkLocking = async () => {
    const path = floorPaths().find((p) => {
      const n = p.reduce((x, i) => x.children[i], App.model.root);
      return !n.children && (n.entries || []).slice(0, 2).every((e) => e.url);
    });
    if (!path) return;
    for (const i of path) {
      tiles()[i].click();
      await sleep(STEP);
    }
    const name = `B${path.length} ${$("#shelfMode").textContent}`;
    const sel = () => layer().querySelector(":scope > .shelf-tile.is-selected")?.dataset.i;
    const locked = () => layer().classList.contains("is-locked");
    const link = $("#shelfLink");
    const bar = () => $("#shelf .select-screen__info").offsetHeight;
    const barBefore = bar();

    tiles()[1].click();
    check(`${name}: clicking an entry locks it`, locked() && sel() === "1", `locked ${locked()}, selected ${sel()}`);
    check(`${name}: and doesn't leave the page`, location.hash === "#shelf", location.hash);
    hover(tiles()[3]);
    check(`${name}: hovering another tile keeps the lock`, sel() === "1", `selected ${sel()}`);
    const entry = (n) => n.entries[1];
    const want = entry(path.reduce((x, i) => x.children[i], App.model.root)).url;
    check(`${name}: link button points at the entry's page`, link.getAttribute("href") === want && !link.classList.contains("is-none") && link.target === "_blank", `${link.getAttribute("href")} vs ${want}`);
    check(`${name}: info bar keeps its height with the link`, bar() === barBefore, `${barBefore} -> ${bar()}`);
    tiles()[1].click();
    check(`${name}: clicking it again unlocks`, !locked());
    tiles()[2].click();
    tiles()[4].click();
    check(`${name}: clicking another entry moves the lock`, locked() && sel() === "4", `locked ${locked()}, selected ${sel()}`);
    tiles()[4].dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    check(`${name}: Esc unlocks first`, !locked() && $("#shelfFloor").textContent === `B${path.length}`, `locked ${locked()}, floor ${$("#shelfFloor").textContent}`);
    for (let k = 0; k < path.length; k++) {
      $("#shelfBack").click();
      await sleep(STEP);
    }
    // 1F's categories have no link: the button keeps its space, invisibly
    hover(tiles()[1]);
    check("1F: no link, no button", link.classList.contains("is-none") && !link.hasAttribute("href") && link.tabIndex === -1);
  };

  // The full-screen gallery. Opened directly with photos made from the site's own
  // textures, so it's tested even before any real gallery exists; then, if an
  // entry has one, through its GALLERY button.
  const checkGallery = async () => {
    const g = $("#gallery");
    const cur = () => g.querySelector(".gallery__frame.is-current")?.dataset.i;
    const key = (k) => document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
    const pics = pictures().slice(0, 5);
    if (pics.length < 3) return;
    App.gallery.open({ title: "Test", photos: pics.map((p, i) => ({ tex: p, src: p, caption: `Caption ${i + 1}` })) });
    await sleep(100);
    check("gallery: opens full screen", !g.hidden && g.getBoundingClientRect().width >= innerWidth - 1, `hidden ${g.hidden}`);
    check("gallery: one frame per photo, the first in focus", g.querySelectorAll(".gallery__frame").length === pics.length && cur() === "0", `focus ${cur()}`);
    check("gallery: the page behind is out of reach", $("#main").inert === true);
    $("#galleryNext").click();
    await sleep(700);
    check("gallery: next photo", cur() === "1" && $("#galleryCount").textContent === `PHOTO 2 / ${pics.length}`, $("#galleryCount").textContent);
    check("gallery: caption follows", $("#galleryCaption").textContent === "Caption 2", $("#galleryCaption").textContent);
    key("ArrowLeft");
    key("ArrowLeft");
    await sleep(700);
    check("gallery: arrow keys turn it, wrapping round", cur() === String(pics.length - 1), `focus ${cur()}`);
    g.querySelector(`.gallery__thumb[data-i="2"]`).click();
    await sleep(700);
    check("gallery: a thumbnail jumps to its photo", cur() === "2", `focus ${cur()}`);
    const sides = [...g.querySelectorAll(".gallery__frame")].filter((f) => Math.abs(+f.dataset.o) === 1).length;
    check("gallery: a neighbour on each side", sides === 2, `${sides} side frames`);
    key("Escape");
    await sleep(150);
    check("gallery: closing plays the static wipe first", !g.hidden && g.classList.contains("is-leaving"));
    await sleep(800); // the static wipe
    check("gallery: Esc closes it, and the page is usable again", g.hidden && $("#main").inert === false && location.hash === "#shelf", `hidden ${g.hidden}, hash ${location.hash}`);

    // A real gallery, if any entry has one: badge on its tile, button in the info bar
    const path = floorPaths().find((p) => {
      const n = p.reduce((x, i) => x.children[i], App.model.root);
      return !n.children && (n.entries || []).some((e) => e.gallery?.length > 1);
    });
    if (!path) return;
    for (const i of path) {
      tiles()[i].click();
      await sleep(STEP);
    }
    const node = path.reduce((x, i) => x.children[i], App.model.root);
    const i = node.entries.findIndex((e) => e.gallery?.length > 1);
    // Search for it, so it's the first tile whatever page it's on
    const search = $("#shelfSearch");
    search.value = node.entries[i].title;
    search.dispatchEvent(new Event("input"));
    await sleep(100);
    const tile = tiles().find((t) => t.getAttribute("aria-label").startsWith(node.entries[i].title));
    if (!tile) return check(`${node.title}: entry with a gallery found by search`, false, node.entries[i].title);
    check(`${node.title}: tile with a gallery has the photo badge`, !!tile.querySelector(".shelf-tile__photos"));
    tile.click();
    check(`${node.title}: GALLERY button in the info bar`, !$("#shelfGallery").classList.contains("is-none"));
    $("#shelfGallery").click();
    await sleep(100);
    check(`${node.title}: GALLERY opens its photos`, !g.hidden && g.querySelectorAll(".gallery__frame").length === node.entries[i].gallery.length);
    $("#galleryClose").click();
    await sleep(800); // the static wipe
    check(`${node.title}: closing returns to the locked tile`, g.hidden && layer().classList.contains("is-locked") && document.activeElement === tile, `focus on ${document.activeElement?.className}`);
    for (let k = 0; k < path.length; k++) {
      $("#shelfBack").click();
      await sleep(STEP);
    }
  };
  // The Manga Shelf's volume tracking: badges, the missing filter and the checklist
  const checkVolumes = async () => {
    const path = floorPaths().find((p) => {
      const n = p.reduce((x, i) => x.children[i], App.model.root);
      return !n.children && (n.entries || []).some((e) => e.volumes?.lack);
    });
    if (!path) return;
    for (const i of path) {
      tiles()[i].click();
      await sleep(STEP);
    }
    const list = path.reduce((x, i) => x.children[i], App.model.root).entries;
    const short = list.filter((e) => e.volumes?.lack).sort((a, b) => b.volumes.lack - a.volumes.lack);
    const set = async (id, value) => {
      $(id).value = value;
      $(id).dispatchEvent(new Event("change"));
      await sleep(100);
    };
    await set("#shelfFilter", "vol:missing");
    await set("#shelfSort", "missing");
    const shown = tiles().filter((t) => !t.classList.contains("is-empty"));
    check("volumes: the filter keeps only series with missing volumes", $("#shelfCount").textContent === `${short.length} / ${list.length}`, $("#shelfCount").textContent);
    check("volumes: most missing first", shown[0].getAttribute("aria-label").startsWith(short[0].title), shown[0].getAttribute("aria-label"));
    check("volumes: tiles have the count badge", shown.every((t) => t.querySelector(".shelf-tile__vols")));
    const v = short[0].volumes;
    const panel = $("#volumes");
    const bar = $("#shelf .select-screen__info").offsetHeight;
    shown[0].click();
    $("#shelfVolumes").click();
    check("volumes: VOLUMES opens the checklist", !panel.hidden && $("#main").inert === true);
    check("volumes: a slot per volume, owned ones lit", panel.querySelectorAll(".volumes__vol").length === v.have + v.lack && panel.querySelectorAll(".is-owned").length === v.have);
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
    check("volumes: Esc returns to the locked tile", panel.hidden && !$("#main").inert && layer().classList.contains("is-locked") && document.activeElement === shown[0]);
    check("volumes: info bar keeps its height", $("#shelf .select-screen__info").offsetHeight === bar);
    for (let k = 0; k < path.length; k++) {
      $("#shelfBack").click();
      await sleep(STEP);
    }
    check("volumes: no VOLUMES button elsewhere", $("#shelfVolumes").classList.contains("is-none"));
  };
  const pageSize = () => parseInt(getComputedStyle($("#shelfStack")).getPropertyValue("--cols"), 10) * 2;

  // Themes: a test theme (tests/fixtures) recolours the accent, changes a
  // timing and swaps css/menu.css for its own; switching back restores all of it
  const checkThemes = async () => {
    const before = App.theme.current.id;
    const accentOf = () => getComputedStyle($(".select-screen__hint kbd")).color; // amber (--c-accent);
    const menuLink = () => document.querySelector('link[data-part="menu"]').getAttribute("href");
    const original = { accent: accentOf(), turn: App.theme.ms("--t-page-turn"), menu: menuLink() };
    check("themes: the default theme is on", before === window.THEMES.default && document.documentElement.dataset.theme === before, before);
    check("themes: no theme button with only one theme", $("#themeToggle").hidden === (App.theme.list().length < 2));
    App.theme.register({ id: "smoke", name: "Smoke", css: "tests/fixtures/theme-smoke.css", parts: { menu: "tests/fixtures/theme-smoke-menu.css" }, assets: {} });
    check("themes: the theme button shows once there are two", !$("#themeToggle").hidden);
    let changed = false;
    addEventListener("themechange", () => (changed = true), { once: true });
    App.theme.set("smoke");
    await sleep(600); // the stylesheets load
    check("themes: switching fires themechange and marks <html>", changed && document.documentElement.dataset.theme === "smoke");
    check("themes: the theme's colours apply", accentOf() === "rgb(0, 255, 0)", accentOf());
    check("themes: the theme's timings apply", App.theme.ms("--t-page-turn") === 123, App.theme.ms("--t-page-turn"));
    check("themes: a theme can replace a whole stylesheet", menuLink() === "tests/fixtures/theme-smoke-menu.css" && getComputedStyle($(".menu-screen__title")).outlineColor === "rgb(1, 2, 3)", menuLink());
    check("themes: assets it leaves out come from the default theme", App.theme.asset("bgm.menu") === window.THEMES.list[0].assets.bgm.menu);
    let saved = null;
    try { saved = localStorage.getItem("theme"); } catch (e) {}
    check("themes: the choice is remembered", saved === "smoke", saved);
    App.theme.set(before);
    await sleep(600);
    check("themes: switching back restores the look", accentOf() === original.accent && App.theme.ms("--t-page-turn") === original.turn && menuLink() === original.menu, `${accentOf()} ${menuLink()}`);
    const list = window.THEMES.list;
    list.splice(list.findIndex((t) => t.id === "smoke"), 1);
    try { localStorage.removeItem("theme"); } catch (e) {}
  };

  const run = async () => {
    // Headless Chrome doesn't advance CSS transitions reliably, so positions would
    // be measured mid-move. Turn them off; the page conveyor uses the Web
    // Animations API, so its turns are still tested.
    const still = document.createElement("style");
    still.textContent = "*, *::before, *::after { transition: none !important; }";
    document.head.append(still);

    // Pictures
    const pics = pictures();
    const broken = [];
    for (const p of pics) if (!(await loads(p))) broken.push(p);
    check(`all ${pics.length} local pictures load`, !broken.length, broken.join(", "));

    // Shelf: 1F, then every floor below it
    location.hash = "#shelf";
    await sleep(4500); // the menu's exit plus the warp entrance (about 3.3s)
    check("shelf screen opens", !$("#shelf").hidden);
    const pageSize = parseInt(getComputedStyle($("#shelfStack")).getPropertyValue("--cols"), 10) * 2;
    await checkFloor("1F", App.model.root.children.length);
    for (const path of floorPaths()) {
      // Walk down from 1F, clicking the tile for each step
      let node = App.model.root;
      for (const i of path) {
        node = node.children[i];
        tiles()[i].click();
        await sleep(STEP);
      }
      const name = `B${path.length} ${node.short || node.title}`;
      check(`${name}: opens`, $("#shelfFloor").textContent === `B${path.length}`, $("#shelfFloor").textContent);
      await checkFloor(name, node.children ? node.children.length : pageSize);
      if (!node.children) await checkPaging(name);
      if (!node.children) await checkLook(name, node);
      for (let k = 0; k < path.length; k++) {
        $("#shelfBack").click();
        await sleep(STEP);
      }
      check(`${name}: back to 1F`, $("#shelfFloor").textContent === "1F", $("#shelfFloor").textContent);
    }

    // Clicking an entry locks it, and its page opens from the link button
    await checkLocking();

    // The photo gallery
    await checkGallery();

    // Owned and missing manga volumes
    await checkVolumes();

    // Theme switching
    await checkThemes();

    // The other screens
    location.hash = "#about";
    await sleep(STEP * 2);
    check("profile screen opens", !$("#about").hidden);
    location.hash = "#menu";
    await sleep(STEP * 2);
    check("menu screen opens", !$("#menu").hidden);

    // Anything logged along the way (script errors, shelf warnings)
    check("no script errors or warnings", !report.log.length, report.log.join(" | "));
  };

  run()
    .catch((e) => check("smoke test finished", false, e.stack || e))
    .finally(() => {
      const out = document.createElement("pre");
      out.id = "smoke-report";
      out.textContent = JSON.stringify(report);
      document.body.append(out);
    });
})();
