/* shelf/screen.js: the "Shelf Select" screen (App.shelf).
   Floors stacked in 3D. 1F = categories; choosing one drops the camera down
   a floor (B1) to its entries, or to its sub-categories if it has `children`
   (e.g. Anime Log -> Anime / Manga on B1 -> entries on B2).
   The tree comes from shelf/model.js, tile markup from shelf/tiles.js, page
   turns from shelf/conveyor.js and the display furniture (the Manga Shelf's bookcase) from shelf/case.js; this file owns the state, the floors, the info
   bar, search/sort/filter and all the input handling. */
(() => {
  const { $, esc, icon, sfx } = App;
  const { shelfArt, tileHTML, slotNumber, emptySlot, CAMERA } = App.tiles;
  const { popArt } = App.looks;
  const { root, isChoice, totalEntries, countText, statusOf, floorsBelow } = App.model;
  App.shelf = { focus: () => {} }; // replaced below once the shelf is built

  const stack = $("#shelfStack");
  if (!stack || !root.children.length) return;

  const top = $("#shelfGrid");
  const ghost = $("#shelfGhost");

  // path[d] = which tile was chosen on floor d. sel[d] = the highlighted tile on floor d.
  // locked = an entry was clicked: it stays selected (and popped out) while the
  // mouse moves elsewhere, e.g. down to its link button.
  const state = { path: [], sel: [-1], page: -1, view: [], locked: false };
  const level = () => state.path.length;
  const nodeAt = (d) => state.path.slice(0, d).reduce((n, i) => n.children[i], root);
  const current = () => nodeAt(level());

  // Read from CSS (it changes with screen width). Works even while the shelf screen is hidden.
  const columns = () => parseInt(getComputedStyle(stack).getPropertyValue("--cols"), 10) || 5;
  const pageSize = () => columns() * 2; // two rows of slots per page
  // The entries currently shown: the floor's list after search, status filter and sort
  const entries = () => state.view;
  // Always show at least one full page, and pad the last page with empty slots
  const slotCount = () => Math.max(1, Math.ceil(entries().length / pageSize())) * pageSize();

  // One DOM floor per depth, each one --gap-z below the last
  const layers = [top];
  for (let d = 1; d <= floorsBelow(root); d++) {
    const el = document.createElement("div");
    el.className = "shelf-grid shelf-layer";
    el.setAttribute("role", "group");
    el.style.setProperty("--d", d);
    el.inert = true;
    stack.append(el);
    layers.push(el);
  }
  const activeGrid = () => layers[level()];

  // The link button's label, from the address
  const SITES = { "myanimelist.net": "MyAnimeList", "anilist.co": "AniList", "letterboxd.com": "Letterboxd", "boxd.it": "Letterboxd", "en.wikipedia.org": "Wikipedia" };
  const siteName = (url) => {
    try {
      const host = new URL(url, location.href).hostname.replace(/^www\./, "");
      return SITES[host] || host;
    } catch (e) {
      return "Link";
    }
  };

  const setInfo = ({ art, name, desc, status, blink, url, photos, volumes }) => {
    $("#shelfPortrait").innerHTML = art;
    // The bar has a fixed shape so the floor above never moves: long names and
    // notes are cut short with "…" (see the CSS), and the full text is a tooltip
    const nm = $("#shelfName");
    nm.textContent = name;
    nm.title = name || "";
    const ds = $("#shelfDesc");
    ds.textContent = desc || "";
    ds.title = desc || "";
    // With no status, the badge is made invisible but keeps its space (on phones it
    // has a row of its own, and removing it would make the bar shorter)
    const st = $("#shelfStatus");
    st.textContent = status || " ";
    st.classList.toggle("is-none", !status);
    st.classList.toggle("is-blink", !!blink);
    // The entry's page (MyAnimeList, Letterboxd...). Like the status, it keeps its
    // space when there's none, so the bar never changes shape.
    const ln = $("#shelfLink");
    if (url) {
      const where = siteName(url);
      ln.href = url;
      ln.innerHTML = `${esc(where)} ${icon("link", 14)}`;
      ln.setAttribute("aria-label", `${name} on ${where} (opens in a new tab)`);
      ln.removeAttribute("aria-hidden");
      ln.tabIndex = 0;
    } else {
      ln.removeAttribute("href");
      ln.textContent = "Link";
      ln.setAttribute("aria-hidden", "true");
      ln.tabIndex = -1;
    }
    ln.classList.toggle("is-none", !url);
    // The entry's photo gallery (see gallery.js), only when it has one
    const gb = $("#shelfGallery");
    const n = photos?.length || 0;
    gb.innerHTML = n ? `${CAMERA} Gallery${n > 1 ? ` ${n}` : ""}` : "";
    gb.setAttribute("aria-label", n ? `Photos of ${name} (${n})` : "");
    gb.classList.toggle("is-none", !n);
    gb.tabIndex = n ? 0 : -1;
    // The volume checklist (see volumes.js), only for series whose volumes are listed
    const vb = $("#shelfVolumes");
    vb.setAttribute("aria-label", volumes ? `Volumes of ${name}: ${volumes.have} owned, ${volumes.lack} missing` : "");
    vb.classList.toggle("is-none", !volumes);
  };
  const infoFor = (n) => ({ art: shelfArt(n), name: n.title, desc: n.description, status: statusOf(n), blink: !totalEntries(n), url: n.url });

  // Lock or unlock the selected entry (the CSS marks it while the floor is locked)
  const setLock = (on) => {
    state.locked = on;
    layers.forEach((el, k) => el.classList.toggle("is-locked", on && k === level()));
  };

  // Choice floors past the top one are centered when they don't fill a row
  const centerFloor = (el, n, d) => {
    el.classList.toggle("is-centered", d > 0 && n < columns());
    el.style.setProperty("--n", n);
  };

  const renderChoices = (d) => {
    const node = nodeAt(d);
    const el = layers[d];
    el.innerHTML = node.children
      .map((c, i) => tileHTML({
        i, label: c.short || c.title, popName: c.short || c.title, art: shelfArt(c),
        ariaLabel: `${c.title}, ${statusOf(c)}. Open`,
      }))
      .join("");
    App.cases.mount(el, node, []);
    centerFloor(el, node.children.length, d);
    if (d > 0) {
      el.dataset.label = node.short || node.title;
      el.setAttribute("aria-label", `${node.title} lists`);
    }
    state.sel[d] = -1;
  };

  const conveyor = App.conveyor({ entries, pageSize });
  let flipDir = 0; // set by flip() so wrapping last → first still turns forward
  const renderPage = (page) => {
    const d = level();
    const node = current();
    const el = layers[d];
    const ps = pageSize();
    const from = state.page;
    const pages = slotCount() / ps;
    const dir = flipDir || Math.sign(page - from);
    flipDir = 0;
    conveyor.turn(el, {
      from, to: page, pages, dir,
      paint: () => {
        const html = [];
        for (let i = page * ps; i < (page + 1) * ps; i++) {
          const e = entries()[i];
          const photos = e?.gallery?.length || 0;
          html.push(e ? tileHTML({ i, label: e.title, popName: e.title, art: shelfArt(e), photos, volumes: e.volumes, ariaLabel: e.title + (photos > 1 ? `, ${photos} photos` : "") + (e.volumes ? `, ${e.volumes.have} volumes owned, ${e.volumes.lack} missing` : "") }) : emptySlot(i));
        }
        el.innerHTML = html.join("");
        App.cases.mount(el, node, entries(), { page, size: ps });
        el.classList.remove("is-centered");
        el.dataset.label = node.short || node.title;
        el.setAttribute("aria-label", `${node.title} entries`);
      },
    });
    state.page = page;
    state.sel[d] = -1;
    $("#shelfPager").hidden = pages < 2;
    $("#shelfPage").textContent = `Page ${page + 1}/${pages}`;
  };

  // Floors you haven't reached yet hold a page of blank slots, so the stage
  // keeps the same height on every floor
  const fillBlank = (d) => {
    layers[d].innerHTML = Array.from({ length: pageSize() }, (_, i) => emptySlot(i)).join("");
    App.cases.mount(layers[d], null, []);
    layers[d].classList.remove("is-centered");
  };

  const updateHeader = () => {
    const d = level();
    const node = current();
    $("#shelfFloor").textContent = d ? `B${d}` : "1F";
    $("#shelfMode").textContent = node.short || node.title;
    $("#shelfBack").hidden = !d;
    $("#shelfMenu").hidden = !!d; // on 1F, "back" means the main menu
    if (isChoice(node)) $("#shelfPager").hidden = true;
    $("#shelfTools").hidden = !d || isChoice(node) || !(node.entries || []).length;
    $("#shelfHint").innerHTML = !d
      ? '<kbd>↵</kbd>:ENTER <span class="select-screen__hint-move">◀▶:MOVE</span>'
      : `<kbd>↵</kbd>:${isChoice(node) ? "ENTER" : "LOCK"} <span class="select-screen__hint-move"><kbd>Esc</kbd>:BACK</span>`;
  };

  // Only the selected tile carries its pop-out figure, built here by pop() (and the
  // one just left keeps its figure while it fades out, until the next change).
  // The rest are emptied, so hidden figures run no animations, and a figure's
  // loops start from the beginning each time its tile is picked. A figure
  // flying back into display furniture (.is-returning, shelf/case.js) is left
  // alone: case.js empties it once it's home, or turns it round if it's picked
  // again on the way.
  const markSelected = (grid, i, pop) =>
    grid.querySelectorAll(":scope > .shelf-tile").forEach((t) => { // not the conveyor's preview tiles
      const on = +t.dataset.i === i;
      const was = t.classList.contains("is-selected");
      t.classList.toggle("is-selected", on);
      t.tabIndex = on ? 0 : -1;
      t.setAttribute("aria-current", on ? "true" : "false");
      const icon = t.querySelector(".shelf-pop__icon");
      if (!icon || t.classList.contains("is-returning")) return; // empty slots have no figure
      if (on && !was) icon.innerHTML = pop();
      else if (!on && !was && icon.firstChild) icon.textContent = "";
    });
  const focusTile = (grid, i) => grid.querySelector(`.shelf-tile[data-i="${i}"]`)?.focus({ preventScroll: true });

  const select = (i, focus = false) => {
    const d = level();
    const node = current();
    const el = layers[d];
    if (isChoice(node)) {
      const n = node.children.length;
      i = (i + n) % n;
      if (i !== state.sel[d]) {
        state.sel[d] = i;
        markSelected(el, i, () => popArt(node.children[i]));
        setInfo(infoFor(node.children[i]));
      }
    } else {
      const total = slotCount();
      i = (i + total) % total;
      const page = Math.floor(i / pageSize());
      if (page !== state.page) renderPage(page);
      if (i !== state.sel[d]) {
        state.sel[d] = i;
        markSelected(el, i, () => popArt(entries()[i], node.look));
        App.cases.pick(el, i);
        const e = entries()[i];
        const filtered = !entries().length && (node.entries || []).length;
        setInfo(
          e
            ? { art: shelfArt(e), name: e.title, desc: e.note, status: e.meta, url: e.url, photos: e.gallery, volumes: e.volumes }
            : filtered
              ? { art: shelfArt({}), name: "No matches", desc: "Nothing in this list matches your search and filter.", status: "0 found", blink: true }
              : { art: slotNumber(i), name: "Empty slot", desc: `Slot ${i + 1} in ${node.title}. Nothing here yet.`, status: "Empty", blink: true }
        );
      }
    }
    if (focus) focusTile(el, i);
  };

  // Wireframe copy of the floor above, shown overhead for depth. The hidden
  // spacer copies the tallest floor so both line up exactly.
  const buildGhost = () => {
    const d = level();
    if (!d) return ghost.classList.remove("is-on");
    const above = nodeAt(d - 1);
    const n = above.children.length;
    const frame = (cls = "") => `<span class="shelf-ghost__tile${cls}"></span>`;
    const centered = d - 1 > 0 && n < columns();
    ghost.innerHTML =
      `<div class="shelf-grid${centered ? " is-centered" : ""}" style="--n:${n}">` +
      above.children.map((_, i) => frame(i === state.path[d - 1] ? " is-from" : "")).join("") +
      `</div><div class="shelf-grid shelf-ghost__spacer">${frame().repeat(pageSize())}</div>`;
    // Snap it out and fade the new ceiling back in once the camera has moved
    ghost.classList.remove("is-on");
    ghost.style.transition = "none";
    void ghost.offsetWidth;
    ghost.style.transition = "";
    ghost.classList.add("is-on");
  };

  // Point the camera at the current floor and make only that floor usable
  // Move the light bands beside the floor to hug the current floor plate's
  // back-right corner (1F is a single row, so its plate sits lower than a
  // two-row floor's). Layout positions ignore the 3D transforms, so these are
  // flat floor coordinates.
  const rails = $("#shelf .shelf-rails");
  // One wall per floor (wall j belongs to floor j), each an L of two arms plus
  // the two risers below them
  rails.innerHTML = layers
    .map((_, j) => `<div class="shelf-step" style="--j:${j}"><i class="arm-back"></i><i class="arm-side"></i><i class="rise-back"></i><i class="rise-side"></i></div>`)
    .join("");
  const fitRails = () => {
    const el = layers[level()];
    if (!stack.offsetWidth) return; // shelf screen hidden
    rails.style.setProperty("--ft", `${el.offsetTop}px`);
    rails.style.setProperty("--fr", `${stack.offsetWidth - el.offsetLeft - el.offsetWidth}px`);
  };
  // Re-fit whenever the stage changes size, including when the shelf screen first shows
  new ResizeObserver(fitRails).observe(stack);

  const moveCamera = () => {
    const d = level();
    stack.style.setProperty("--level", d);
    layers.forEach((el, k) => {
      el.classList.toggle("is-current", k === d);
      el.inert = k !== d;
    });
    buildGhost();
    updateHeader();
    rails.style.setProperty("--rl", d); // one step down per floor down
    fitRails();
  };

  /* ----- Search, sort and status filter for entry floors ----- */
  const search = $("#shelfSearch");
  const sortBy = $("#shelfSort");
  const filter = $("#shelfFilter");
  const fold = (s) => String(s).normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const sorters = {
    status: null, // the list's own order: already grouped by status, best scores first
    "score-desc": (a, b) => (b.score || 0) - (a.score || 0),
    "score-asc": (a, b) => (a.score || 11) - (b.score || 11), // unrated last
    missing: (a, b) => (b.volumes?.lack ?? -1) - (a.volumes?.lack ?? -1), // volumes not listed last
    title: (a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true }),
  };
  // On a list that tracks volumes (the Manga Shelf), the filter also offers these.
  // The "vol:" keeps them apart from real statuses.
  const VOLUME_FILTERS = {
    "vol:missing": ["Missing volumes", (e) => e.volumes?.lack > 0],
    "vol:complete": ["Complete sets", (e) => !!e.volumes && App.volumes.isComplete(e.volumes)],
    "vol:unlisted": ["Volumes not listed", (e) => !e.volumes],
  };
  const buildView = () => {
    const all = current().entries || [];
    const q = fold(search.value.trim());
    const st = filter.value;
    const view = all.filter((e) => (!q || fold(e.title).includes(q)) && (!st || (VOLUME_FILTERS[st] ? VOLUME_FILTERS[st][1](e) : e.status === st)));
    const cmp = sorters[sortBy.value];
    state.view = cmp ? view.sort(cmp) : view; // Array.sort is stable, so ties keep status order
    $("#shelfCount").textContent = view.length === all.length ? `${all.length} titles` : `${view.length} / ${all.length}`;
  };
  // Fresh tools for each list (statuses differ: Watching vs Reading)
  const resetTools = () => {
    const all = current().entries || [];
    const counts = new Map();
    all.forEach((e) => e.status && counts.set(e.status, (counts.get(e.status) || 0) + 1));
    filter.innerHTML =
      `<option value="">All (${all.length})</option>` +
      [...counts].map(([s, n]) => `<option value="${esc(s)}">${esc(s)} (${n})</option>`).join("");
    const tracked = all.some((e) => e.volumes);
    if (tracked) {
      filter.innerHTML += Object.entries(VOLUME_FILTERS)
        .map(([key, [label, test]]) => [key, label, all.filter(test).length])
        .filter(([, , n]) => n)
        .map(([key, label, n]) => `<option value="${key}">${label} (${n})</option>`)
        .join("");
    }
    sortBy.querySelector('[value="missing"]')?.remove();
    if (tracked) sortBy.add(new Option("Most missing volumes", "missing"));
    $("#shelfFilterWrap").hidden = !counts.size;
    search.value = "";
    sortBy.value = "status";
    buildView();
  };
  const applyView = () => {
    if (!level() || isChoice(current())) return;
    setLock(false);
    buildView();
    state.page = -1;
    state.sel[level()] = -1;
    select(0);
  };
  search.addEventListener("input", applyView);
  sortBy.addEventListener("change", applyView);
  filter.addEventListener("change", applyView);
  // Enter in the search box jumps onto the results; Escape clears it
  search.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); select(0, true); }
    else if (e.key === "Escape" && search.value) { e.preventDefault(); search.value = ""; applyView(); }
  });

  const drill = (i, focus) => {
    setLock(false);
    state.path.push(i);
    const d = level();
    state.sel[d] = -1;
    state.page = -1;
    if (isChoice(current())) renderChoices(d);
    else resetTools();
    moveCamera();
    select(0, focus);
  };
  const back = (focus) => {
    if (!level()) return;
    setLock(false);
    const i = state.path.pop();
    state.sel[level()] = -1; // forces the info bar to refresh
    moveCamera();
    select(i, focus);
  };
  const flip = (dir) => {
    const ps = pageSize();
    const pages = slotCount() / ps;
    if (pages > 1) setLock(false);
    flipDir = dir;
    select((((state.page + dir) % pages) + pages) % pages * ps, true);
    flipDir = 0; // only one page: select() didn't render, so don't leave it set
  };

  stack.addEventListener("click", (e) => {
    const t = e.target.closest(".shelf-tile");
    if (!t || !activeGrid().contains(t)) return;
    const i = +t.dataset.i;
    // A floor of choices: drop down to the chosen one. Keyboard "clicks"
    // (Enter/Space) report detail 0: move focus into the new floor for them.
    if (isChoice(current())) {
      select(i);
      return drill(i, e.detail === 0);
    }
    // An entry: lock it (it stays up while the mouse goes elsewhere); clicking
    // the locked one again unlocks it. Its page opens from the link button.
    if (state.locked && i === state.sel[level()]) return setLock(false);
    select(i);
    setLock(true);
  });
  stack.addEventListener("pointerover", (e) => {
    const t = e.target.closest(".shelf-tile");
    if (t && e.pointerType === "mouse" && !state.locked && activeGrid().contains(t)) select(+t.dataset.i);
  });
  // Keyboard focus (Tab) selects a tile. A mouse click focuses it too, but the
  // click handler deals with that (so it can tell a second click on the locked tile)
  stack.addEventListener("focusin", (e) => {
    const t = e.target.closest(".shelf-tile");
    if (t && t.matches(":focus-visible") && activeGrid().contains(t)) select(+t.dataset.i);
  });
  stack.addEventListener("keydown", (e) => {
    const cols = columns();
    const node = current();
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    if (step) {
      e.preventDefault();
      select(state.sel[level()] + step, true);
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      select(e.key === "Home" ? 0 : (isChoice(node) ? node.children.length : slotCount()) - 1, true);
    } else if (state.locked && e.key === "Escape") {
      e.preventDefault(); // first Esc just unlocks; the next one goes up a floor
      setLock(false);
    } else if (level() && (e.key === "Escape" || e.key === "Backspace")) {
      e.preventDefault();
      back(true);
    } else if (!isChoice(node) && (e.key === "PageDown" || e.key === "PageUp")) {
      e.preventDefault();
      flip(e.key === "PageDown" ? 1 : -1);
    } else if (!isChoice(node) && (e.key === "g" || e.key === "G") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openGallery();
    } else if (!isChoice(node) && (e.key === "v" || e.key === "V") && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      openVolumes();
    }
  });
  // Scroll wheel flips pages on an entries floor: down = next page, up = previous.
  // It builds up small trackpad scrolls into one flip and waits briefly after each,
  // so one notch moves one page. It stops at the first and last page.
  let wheelSum = 0;
  let wheelReady = 0;
  $("#shelf").addEventListener("wheel", (e) => {
    if (!level() || isChoice(current()) || e.ctrlKey || e.target.closest(".select-screen__tools")) return;
    const pages = slotCount() / pageSize();
    if (pages < 2) return; // nothing to flip: let the page scroll as normal
    e.preventDefault();
    const now = performance.now();
    if (now < wheelReady) return void (wheelSum = 0); // still settling after a flip
    const dy = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 800 : e.deltaY;
    if (Math.sign(dy) !== Math.sign(wheelSum)) wheelSum = 0; // changed direction
    wheelSum += dy;
    if (Math.abs(wheelSum) < 50) return;
    const to = state.page + Math.sign(wheelSum);
    wheelSum = 0;
    if (to < 0 || to >= pages) return;
    wheelReady = now + 180;
    setLock(false);
    // Keep keyboard focus on the tiles only if it was already there
    select(to * pageSize(), !!document.activeElement?.closest("#shelfStack"));
    sfx.play();
  }, { passive: false });

  // Swiping sideways on a touch screen flips pages too: left = next, right =
  // previous (the previous page peeks out on the left). It stops at the ends,
  // like the wheel. The stage has touch-action: pan-y, so the browser keeps
  // vertical scrolling but leaves sideways moves to us (otherwise it cancels
  // the pointer and pointerup never comes).
  const stage = $("#shelf .select-screen__stage");
  let swipe = null;
  let swiped = false;
  stage.addEventListener("pointerdown", (e) => {
    swipe = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY, id: e.pointerId };
  });
  stage.addEventListener("pointercancel", () => { swipe = null; });
  stage.addEventListener("pointerup", (e) => {
    const s = swipe;
    swipe = null;
    if (!s || s.id !== e.pointerId || !level() || isChoice(current())) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return; // too short, or mostly vertical
    const pages = slotCount() / pageSize();
    const to = state.page + (dx < 0 ? 1 : -1);
    if (pages < 2 || to < 0 || to >= pages) return;
    swiped = true; // the tap that ends a swipe mustn't also lock the tile under it
    setTimeout(() => { swiped = false; }, 400);
    setLock(false);
    select(to * pageSize(), false);
    sfx.play();
  });
  stage.addEventListener("click", (e) => {
    if (!swiped) return;
    swiped = false;
    e.stopPropagation();
    e.preventDefault();
  }, true);

  // The selected entry's photo gallery (GALLERY button or G). Opening it locks
  // the entry, so closing the gallery lands back on the same tile, still up.
  const openGallery = () => {
    const d = level();
    const i = state.sel[d];
    const e = isChoice(current()) ? null : entries()[i];
    if (!e?.gallery?.length) return;
    setLock(true);
    App.gallery.open({ title: e.title, photos: e.gallery, onClose: () => focusTile(layers[d], i) });
  };
  $("#shelfGallery").addEventListener("click", openGallery);

  // The selected series' volume checklist (VOLUMES button or V), locked the same way
  const openVolumes = () => {
    const d = level();
    const i = state.sel[d];
    const e = isChoice(current()) ? null : entries()[i];
    if (!e?.volumes) return;
    setLock(true);
    App.volumes.open({ title: e.title, volumes: e.volumes, onClose: () => focusTile(layers[d], i) });
  };
  $("#shelfVolumes").addEventListener("click", openVolumes);

  $("#shelfBack").addEventListener("click", () => back(true));
  $("#shelfPrev").addEventListener("click", () => flip(-1));
  $("#shelfNext").addEventListener("click", () => flip(1));

  // The column count changes with screen width, which changes the page size
  let lastCols = columns();
  window.addEventListener("resize", () => {
    const cols = columns();
    if (cols === lastCols) return;
    lastCols = cols;
    const d = level();
    for (let k = d + 1; k < layers.length; k++) fillBlank(k);
    for (let k = 1; k < d; k++) centerFloor(layers[k], nodeAt(k).children.length, k);
    if (isChoice(current())) centerFloor(layers[d], current().children.length, d);
    else {
      const keep = state.sel[d];
      state.page = -1;
      state.sel[d] = -1;
      select(Math.min(keep, slotCount() - 1));
    }
    if (d) buildGhost();
  });

  // Puts keyboard focus on the highlighted tile (the router calls it on arrival)
  App.shelf.focus = () => focusTile(activeGrid(), state.sel[level()]);
  renderChoices(0);
  for (let d = 1; d < layers.length; d++) fillBlank(d);
  updateHeader();
  select(0);
})();
