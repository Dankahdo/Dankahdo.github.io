/* shelf/case.js: display furniture on floors with case: "<style>" (App.cases),
   e.g. the manga floors' wooden bookcase. It stands at the back of the floor
   holding every entry of the list (all pages, in the list's current order), or
   for a list longer than it holds, the stretch of whole pages around the page
   shown, refilled when you page past it.
   Picking an entry pulls its item out and flies it to the tile, where it lands
   as the pop-out figure; its place stays empty meanwhile, and the item slides
   back in when another is picked. Styled in css/shelf-case.css.

   Two things vary, separately:
   - the furniture (case: "wood", ...): all CSS, .shelf-case--<style>, which
     also says how wide it is, how many items go on a shelf and how many
     shelves there are at least and at most (--case-share, --case-per-row,
     --case-min-rows, --case-max-rows);
   - what stands in it, and how it comes out: chosen by the floor's look, from
     STOW below, styled by .shelf-case__item--<look> and the case's
     [data-look] (depth and shelf height to fit it).
   Adding a stored kind: a STOW entry here, its CSS in shelf-case.css (item,
   [data-look] sizes, and what holds still while it flies), colours in every
   theme. A new furniture style: a .shelf-case--<style> block in shelf-case.css.

   The flight is worked out in the floor's own flat space: the furniture and
   the tiles both sit on the floor, so offsetLeft/offsetTop give their places
   there (transforms don't change them), and the figure's frame (turned upright
   to face the camera, see .shelf-pop) is undone by hand to aim at the slot.
   screen.js calls mount() whenever it repaints a floor (innerHTML wipes it) and
   pick() when the selection changes. */
(() => {
  const { esc } = App;

  const FLIGHT = 1000; // ms

  // How a look's entries are stored, and how one comes out:
  //   item(e): the inside of its .shelf-case__item (which already carries the
  //     small steady differences between entries: --v thickness, --ht height,
  //     data-tone 1-4)
  //   fig: the figure's main box, scaled during the flight
  //   side: the figure's face that shows in the furniture (a book's spine); the
  //     figure leaves at that face's thickness and grows into its own
  //     proportions. Unset: it scales evenly.
  //   edge: the turn (deg, around the upright) that shows `side` to the front
  //   rest: where the figure's own sway starts (deg); the flight ends there, so
  //     the hand-over is seamless (the sway holds still meanwhile, see
  //     .is-flying in shelf-case.css)
  //   sway: the element the figure's sway turns, brought back square as it
  //     flies home
  const STOW = {
    // a volume's spine: its colour, the cover's right-hand strip (darkened, like
    // the figure's spine) and the title down it
    book: {
      item: (e) => (e.cover && e.image
        ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />`
        : "") + `<span class="shelf-case__title">${esc(e.title || "?")}</span>`,
      fig: ".shelf-book", side: ".shelf-book__spine", sway: ".shelf-book__turn", edge: -90, rest: -38,
    },
  };
  // A look with no way of being stored yet: plain blocks, flown in as they are
  const PLAIN = { item: () => "", edge: 0, rest: 0 };
  const warned = new Set();
  const stowOf = (look) => {
    const name = (look || "").split(" ")[0];
    if (STOW[name]) return [name, STOW[name]];
    if (!warned.has(name)) {
      warned.add(name);
      console.warn(`[shelf] case: no way to store look "${name}" (known: ${Object.keys(STOW).join(", ")})`);
    }
    return ["plain", PLAIN];
  };

  const cases = new WeakMap(); // floor element -> { el, key, items, out, stow, flights }

  // Small, steady differences between entries (same title, same item)
  const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  // (a glimpse of a shelf outside the stretch shown has no data-i: it can't be picked)
  const itemHTML = (kind, stow, start, glimpse = false) => (e, k) => {
    const h = hash(e.title || "");
    const v = 0.82 + (h % 40) / 100;
    const ht = 0.8 + ((h >> 6) % 17) / 100;
    return `<span class="shelf-case__item shelf-case__item--${kind}"${glimpse ? "" : ` data-i="${start + k}"`} data-tone="${(h >> 3) % 4 + 1}" style="--v:${v.toFixed(2)};--ht:${ht.toFixed(2)}">${stow.item(e)}</span>`;
  };
  // Entry i's item (i: an index into the whole list), if it's in the furniture
  const itemAt = (c, i) => (i >= c.start && i < c.start + c.items.length ? c.items[i - c.start] : null);

  const px = (el, prop) => parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;
  // How far an element is moved toward you (px): by its transform, or by its
  // translate's z
  const zOf = (el) => {
    const t = getComputedStyle(el).transform;
    return t && t !== "none" ? new DOMMatrix(t).m43 : 0;
  };
  const tzOf = (el) => parseFloat(getComputedStyle(el).translate.split(" ")[2]) || 0;
  // The CSS animations running in an element and everything inside it
  const cssLoops = (el) => el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);

  // Everything in the furniture is sized from its width in px, --cw (depth
  // included, which % can't do): a share of the floor's width, kept up to date
  // as the screen resizes. It watches the floor, not itself: its own height
  // follows --cw, and watching that would set off another resize every time.
  const size = (floor, c) => c.el.style.setProperty("--cw", `${(floor.offsetWidth * c.share).toFixed(1)}px`);
  const sizer = new ResizeObserver((all) => all.forEach(({ target }) => {
    const c = cases.get(target);
    if (!c) return;
    size(target, c);
    if (!c.reveal) fit(c);
  }));

  // Fading shelves out at the ends of the furniture's window (a long list's:
  // .is-long). Nothing in the furniture may be masked or faded as a whole (mask,
  // opacity or clip-path on a 3D container flattens the boards and the items'
  // set-back), so every item and board strip gets its own mask (they're flat
  // leaves), drawn in the CSS from where it is in the window (--fy), and a
  // board's top (a plane running back) its own opacity (--board-a).
  const windowOf = (c) => {
    const fr = px(c.el, "--frame");
    return { fr, h: c.el.offsetHeight - fr * 2, bd: px(c.el, "--board"), p: px(c.el, "--peek") || 1 };
  };
  // where everything sits in its box of shelves (transforms don't move these)
  const measure = (box) => ({
    box,
    top: box.offsetTop,
    rows: [...box.children].map((r) => ({ r, top: r.offsetTop, h: r.offsetHeight, items: [...r.children].map((b) => ({ b, top: b.offsetTop, h: b.offsetHeight })) })),
  });
  // the box moved down by o
  const place = (w, { box, top: bt, rows: rs }, o) => {
    // how much shows at y in the window: fading in from its top over a
    // glimpse's height, cut off at its foot
    const shows = (y) => (y >= w.h ? 0 : Math.max(0, Math.min(1, y / w.p)));
    const out = (y, h) => y + h <= 0 || y >= w.h; // wholly outside it
    box.style.translate = o ? `0 ${o.toFixed(1)}px` : "";
    rs.forEach(({ r, top, h, items }) => {
      const y = bt - w.fr + o + top;
      r.style.setProperty("--fy", `${(y + h - w.bd).toFixed(1)}px`);
      r.style.setProperty("--board-a", shows(y + h - w.bd).toFixed(2));
      items.forEach(({ b, top: it, h: ih }) => {
        b.style.setProperty("--fy", `${(y + it).toFixed(1)}px`);
        b.style.visibility = out(y + it, ih) ? "hidden" : "";
      });
    });
  };
  // a long list's furniture at rest: its glimpses of the shelves before and after faded
  const fit = (c) => {
    const box = c.el.querySelector(".shelf-case__rows");
    if (box && c.el.classList.contains("is-long")) place(windowOf(c), measure(box), 0);
  };

  // Builds the furniture into the floor. It goes in empty first, so its style's
  // numbers can be read from the CSS before the shelves are filled.
  // A list longer than it holds (--case-per-row x --case-max-rows) is shown a
  // stretch at a time: whole pages, the stretch the shown page is in, so every
  // tile on the page has its item in there (view: { page, size } of the floor).
  // Then the shelf before it shows too, fading out at the window's top (.is-long,
  // row --prev): it's one tall piece of
  // furniture seen through a window, and moving on to another stretch scrolls
  // it (reveal()).
  const build = (floor, node, list, view) => {
    const style = node.case === true ? "wood" : node.case;
    const [kind, stow] = stowOf(node.look);
    const el = document.createElement("div");
    el.className = `shelf-case shelf-case--${style}`;
    el.dataset.look = kind;
    el.setAttribute("aria-hidden", "true");
    floor.append(el);
    if (!px(el, "--case-per-row")) console.warn(`[shelf] case: unknown style "${style}" (no .shelf-case--${style} in shelf-case.css)`);
    const perRow = px(el, "--case-per-row") || 12;
    const holds = perRow * (px(el, "--case-max-rows") || Infinity);
    let start = 0;
    let shown = list;
    if (list.length > holds && view) {
      const span = Math.max(1, Math.floor(holds / view.size)) * view.size;
      start = Math.floor((view.page * view.size) / span) * span;
      shown = list.slice(start, start + span);
    }
    const rows = Math.max(px(el, "--case-min-rows") || 1, Math.ceil(shown.length / perRow));
    // (an empty list, e.g. a console with no games in yet: the full width,
    // shelves waiting to be filled, rather than a sliver one item wide)
    const per = shown.length ? Math.ceil(shown.length / rows) : perRow;
    const item = itemHTML(kind, stow, start);
    const long = shown !== list;
    // (each row knows its place from the top, --r, for styles whose shelves
    // differ by height, e.g. the stepped "stand"; the glimpse above is -1)
    const glimpse = (from, side) => `<span class="shelf-case__row shelf-case__row--peek shelf-case__row--${side}" style="--r:-1">${
      list.slice(Math.max(0, from), Math.max(0, from + per)).map(itemHTML(kind, stow, 0, true)).join("")}</span>`;
    let html = long ? glimpse(start - per, "prev") : "";
    for (let r = 0; r < rows; r++) html += `<span class="shelf-case__row" style="--r:${r}">${shown.slice(r * per, (r + 1) * per).map((e, k) => item(e, r * per + k)).join("")}</span>`;
    el.classList.toggle("is-long", long);
    // (the first stretch is the furniture's real top: nothing above it)
    el.classList.toggle("is-first", long && start === 0);
    el.style.setProperty("--rows", rows);
    el.style.setProperty("--per", per);
    el.innerHTML = `<span class="shelf-case__back"></span>
      <span class="shelf-case__side"></span><span class="shelf-case__side shelf-case__side--r"></span>
      <span class="shelf-case__top"></span>
      <span class="shelf-case__rows">${html}</span>`;
    const items = [...el.querySelectorAll(".shelf-case__row:not(.shelf-case__row--peek) > .shelf-case__item")];
    return { el, stow, start, share: px(el, "--case-share") || 0.36, items, out: -1 };
  };

  // How long until the shelves stop scrolling (reveal()), in ms
  const still = (c) => (c.reveal ? Math.max(0, Math.round(c.reveal.until - performance.now())) : 0);

  // Everything that's in the air on a floor: item index -> its flight, out to
  // its tile ("out") or back home ("back"). A figure flying back stays on its
  // tile (.is-returning) until it's home; picked again on the way, it turns round.
  const BACK = 700; // ms

  // Show an item in its place again; slid in from the front when nothing flew it home
  const showItem = (c, i, slide) => {
    const item = itemAt(c, i);
    if (!item || c.out === i) return;
    item.classList.remove("is-out");
    if (slide && !App.reduceMotion()) item.animate([{ translate: `0 0 ${px(c.el, "--case-d")}px` }, { translate: "0 0 0" }], { duration: 350, easing: "ease-out" });
  };

  // Drop every flight (the floor was repainted, so their tiles are gone)
  const ground = (c) => {
    c.flights.forEach((f, i) => {
      f.anim.onfinish = null;
      [f.anim, f.sway, f.lean, f.hide, f.keep, ...f.tags].forEach((a) => a?.cancel());
      f.css?.forEach((a) => a.play());
      if (f.dir === "back") showItem(c, i, false);
    });
    c.flights.clear();
    c.loads.forEach((l) => l.stop(false));
    c.loads.clear();
  };

  // Moving on to another stretch of a long list: as if the furniture were much
  // taller and slid past, the shelves it held move up out of the top of the frame
  // (down, going back) while the new ones come in from the bottom, in time with
  // the page turn, cut to the window frame by frame (place()). Each box of
  // shelves carries glimpses of the shelves next to it, and the two boxes are
  // one stretch apart all the way, so the glimpses on the sides facing each
  // other would lie exactly over the other box's shelves: they're hidden
  // meanwhile (.is-dup). c.reveal.until tells a flight to wait until the
  // shelves are still.
  // The scroll is one tall object being shoved, not a lift arriving at a
  // floor: it sets off at full speed (no ease-in), slows, overshoots a little
  // and springs back (a damped swing, ~7% over, settled by the end; the last
  // frame is placed exactly)
  const launch = (p) => (p >= 1 ? 1 : 1 - Math.exp(-5 * p) * Math.cos(5 * p));
  const reveal = (c, old, dir) => {
    if (!dir) return;
    const rows = c.el.querySelector(".shelf-case__rows");
    const gone = old.el.querySelector(".shelf-case__rows");
    if (!rows || !gone) return;
    old.items.forEach((b) => b.classList.remove("is-out"));
    gone.style.setProperty("--rows", old.el.style.getPropertyValue("--rows"));
    c.el.append(gone);
    c.el.classList.add("is-revealing");
    const dups = [gone.querySelector(dir > 0 ? ".shelf-case__row--next" : ".shelf-case__row--prev"),
      rows.querySelector(dir > 0 ? ".shelf-case__row--prev" : ".shelf-case__row--next")].filter(Boolean);
    dups.forEach((r) => r.classList.add("is-dup"));
    // one stretch: the height of its own shelves
    const H = [...rows.children].filter((r) => !r.classList.contains("shelf-case__row--peek")).reduce((n, r) => n + r.offsetHeight, 0);
    const w = windowOf(c);
    const parts = [gone, rows].map(measure);
    const dur = App.theme.ms("--t-case-launch", 700);
    // ...and the whole piece of furniture heaves with the shove (up going on,
    // down coming back) and settles with a small bounce. (translate on the case
    // is in the floor's space, where z is up; its own transform stands it up.)
    const heave = dir * Math.min(H * 0.04, 8);
    c.el.animate([
      { translate: "0 0 0" },
      { offset: 0.16, translate: `0 0 ${heave.toFixed(1)}px`, easing: "ease-in" },
      { offset: 0.42, translate: `0 0 ${(-heave * 0.25).toFixed(1)}px`, easing: "ease-out" },
      { offset: 0.62, translate: `0 0 ${(heave * 0.08).toFixed(1)}px` },
      { translate: "0 0 0" },
    ], { duration: dur, easing: "ease-out" });
    const t0 = performance.now();
    let raf = 0;
    const end = () => {
      cancelAnimationFrame(raf);
      if (c.reveal !== state) return;
      c.reveal = null;
      gone.remove();
      c.el.classList.remove("is-revealing");
      dups.forEach((r) => r.classList.remove("is-dup"));
      place(w, parts[1], 0);
    };
    const state = { until: t0 + dur, end };
    c.reveal = state;
    const frame = (now) => {
      const e = launch(Math.min(1, (now - t0) / dur));
      place(w, parts[0], -dir * H * e);
      place(w, parts[1], dir * H * (1 - e));
      if (now - t0 < dur) raf = requestAnimationFrame(frame);
      else end();
    };
    frame(t0);
  };

  // Called after a floor is repainted: puts the furniture (back) on it, rebuilt
  // only when the list has changed (search, filter, sort) or the page shown is
  // past the stretch of a long list it holds
  const mount = (floor, node, list, view) => {
    floor.classList.toggle("has-case", !!node?.case);
    if (!node?.case) {
      sizer.unobserve(floor);
      return void cases.delete(floor);
    }
    const key = `${node.case}|${node.look}|${list.map((e) => e.title).join("\n")}`;
    let c = cases.get(floor);
    const first = view ? view.page * view.size : 0;
    if (!c || c.key !== key || (list.length && !itemAt(c, Math.min(first, list.length - 1)))) {
      const old = c;
      if (old) { ground(old); old.reveal?.end(); }
      c = { ...build(floor, node, list, view), key, flights: new Map(), loads: new Map() };
      cases.set(floor, c);
      size(floor, c);
      sizer.observe(floor);
      // the same list, paged past the stretch it held: scroll on to the next one
      if (old?.key === key && !App.reduceMotion()) reveal(c, old, Math.sign(c.start - old.start));
      if (!c.reveal) fit(c);
      old?.el.remove();
    } else {
      ground(c);
      const was = c.out;
      c.out = -1;
      showItem(c, was, true);
    }
    floor.append(c.el);
  };

  // Where an element sits inside one of its positioned ancestors
  const offsetIn = (el, top) => {
    let x = 0, y = 0;
    for (; el && el !== top; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
    return { x, y };
  };

  // The points along the way between item i's place in the furniture and tile
  // i's figure, in the floor's space, with the tile at height `lift`: the slot,
  // pulled out of it, the top of the arc, and the figure at rest; at() turns one
  // into the figure's own translate (relative to its middle; vec() gives it as
  // [x, y, z] numbers), tz is the figure's
  // turn to the camera in degrees. (Also used by props, e.g. case-dvd.js.)
  const places = (c, item, tile, icon, lift) => {
    const cs = c.el;
    // The slot: the item's middle, in the floor's space (x across, y toward the
    // front, z up). The furniture stands up from its bottom edge, so its local y
    // (down) becomes height and its local z (out) becomes y.
    const b = offsetIn(item, cs);
    // (a shelf may stand back from the front, as the stand's upper tiers do:
    // its translateZ)
    const back = zOf(item.parentElement);
    const slot = {
      x: cs.offsetLeft - cs.offsetWidth / 2 + b.x + item.offsetWidth / 2,
      y: cs.offsetTop + cs.offsetHeight - px(cs, "--case-in") + back,
      z: cs.offsetHeight - (b.y + item.offsetHeight / 2),
    };
    // The figure at rest: standing on the middle of the raised tile
    const pop = icon.closest(".shelf-pop");
    const rest = {
      x: tile.offsetLeft + tile.offsetWidth / 2,
      y: tile.offsetTop + tile.offsetHeight / 2,
      z: lift + 1 + pop.offsetHeight - (icon.offsetTop + icon.offsetHeight / 2),
    };
    // A move in the floor's space, as the figure's own translate: the figure is
    // turned by -tz on the floor and stood up (rotateX(-90deg)), so undo both
    const tz = (px(document.getElementById("shelfStack"), "--tz") * Math.PI) / 180;
    const [co, si] = [Math.cos(tz), Math.sin(tz)];
    const vec = (p) => {
      const v = { x: p.x - rest.x, y: p.y - rest.y, z: p.z - rest.z };
      return [v.x * co - v.y * si, -v.z, v.x * si + v.y * co];
    };
    const at = (p) => vec(p).map((n) => `${n.toFixed(1)}px`).join(" ");
    const out = { ...slot, y: slot.y + px(cs, "--case-d") };
    // a low arc: higher, and the flight off the back row runs up under the toolbar
    const up = Math.hypot(out.x - rest.x, out.y - rest.y) * 0.18;
    const mid = { x: (out.x + rest.x) / 2, y: (out.y + rest.y) / 2, z: (out.z + rest.z) / 2 + up };
    return { slot, out, mid, rest, at, vec, tz: (tz * 180) / Math.PI };
  };

  // The way for the figure itself: the stops (as its own translate) and its size
  // along the way
  const route = (c, item, tile, icon, lift) => {
    const { stow } = c;
    const fig = (stow.fig && icon.querySelector(stow.fig)) || icon.firstElementChild;
    if (!fig) return null;
    const { slot, out, mid, at, tz } = places(c, item, tile, icon, lift);
    // It's in the furniture at the size it has there: as tall, and as thick as
    // its side (an even scale would make a card of a book, as the figure is
    // thinner for its height than the spines are drawn), and grows into the
    // figure's proportions on the way. Its width (into the furniture) keeps
    // the figure's shape, like the height.
    const side = stow.side && icon.querySelector(stow.side);
    const sy = Math.min(1, item.offsetHeight / (fig.offsetHeight || item.offsetHeight));
    const sz = side ? item.offsetWidth / side.offsetWidth : sy;
    const scale = (k) => `${(sy + (1 - sy) * k).toFixed(3)} ${(sy + (1 - sy) * k).toFixed(3)} ${(sz + (1 - sz) * k).toFixed(3)}`;
    // Side first, then turning toward the camera: the figure is turned to the
    // camera (by tz) and the furniture isn't, so the turn takes tz off too
    const away = stow.edge - tz;
    return {
      slot: { translate: at(slot), scale: scale(0), rotate: `y ${away}deg` },
      out: { translate: at(out), scale: scale(0), rotate: `y ${away}deg` },
      mid: { translate: at(mid), scale: scale(0.5), rotate: `y ${(stow.edge + stow.rest) / 2}deg` },
    };
  };

  // The 1P tag and the name: shown only while the figure stands on its tile
  const tagsOf = (tile) => [...tile.querySelectorAll(".shelf-pop__tag, .shelf-pop__name")];
  const fadeTags = (f, show, delay = 0) => {
    // (clears any fade still holding them hidden from an earlier flight home)
    tagsOf(f.tile).forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
    f.tags = tagsOf(f.tile).map((el) => el.animate(show
      ? [{ opacity: 0 }, { offset: 0.8, opacity: 0 }, { opacity: 1 }]
      : [{ opacity: 1 }, { opacity: 0 }], { duration: show ? FLIGHT : 150, delay, fill: show ? "backwards" : "forwards" }));
  };

  // Hold the tile at its height while its figure flies home (it would sink as
  // soon as it's no longer selected, and take the figure off course)
  const hold = (f, on) => {
    f.tile.classList.toggle("is-returning", on);
    if (on) f.tile.style.setProperty("--lift", `${f.lift}px`);
    else f.tile.style.removeProperty("--lift");
  };

  // A flight has ended: on the tile (stand and sway), or home (back in its place).
  // Its animation is dropped either way, as its last frame may still be held.
  const landed = (c, i, f) => {
    c.flights.delete(i);
    [f.anim, f.hide, f.keep].forEach((a) => a?.cancel());
    f.icon.classList.remove("is-flying");
    if (f.dir === "out") {
      f.sway?.cancel();
      f.css?.forEach((a) => a.play());
      return;
    }
    // (the tag fades stay, holding them hidden while the emptied figure fades
    // out with its tile; the next flight out clears them)
    hold(f, false);
    if (!f.tile.classList.contains("is-selected")) f.icon.textContent = "";
    showItem(c, i, false);
  };

  const track = (c, i, f) => {
    c.flights.set(i, f);
    f.anim.onfinish = () => landed(c, i, f);
  };

  // Anything carried by a tile that's still springing up to `lift` (the route is
  // worked out with it already there): the same rise, the other way, added to
  // the element's translate meanwhile (up is -y in the figure's frame), so it
  // keeps to its course
  const lean = (el, tile, lift) => {
    const from = px(tile, "--lift");
    if (Math.abs(from - lift) <= 0.5) return null;
    const root = getComputedStyle(document.documentElement);
    return el.animate([{ translate: `0px ${(from - lift).toFixed(1)}px 0px` }, { translate: "0px 0px 0px" }], {
      duration: App.theme.ms("--t-lift", 300),
      easing: root.getPropertyValue("--ease-lift").trim() || "ease",
      composite: "add",
    });
  };

  // Fly item i out to its tile's figure
  const flyOut = (c, i, item, tile, icon) => {
    const lift = px(tile, "--lift-to"); // the height it's rising to (--lift is on its way)
    const r = route(c, item, tile, icon, lift);
    if (!r) return;
    // The figure's own sway would turn it edge-on mid-flight (and turn the uneven
    // scale with it), so it holds still (.is-flying) until it lands, which ends
    // at the angle the sway starts from, for a seamless hand-over
    icon.classList.add("is-flying");
    const f = { dir: "out", tile, icon, lift, tags: [] };
    // Picked while the shelves are scrolling to another stretch (reveal()): its
    // slot is still moving, so it waits there, in its place, until they're still
    const wait = still(c);
    if (wait) {
      f.hide = icon.animate([{ visibility: "hidden" }, { visibility: "hidden" }], { duration: wait });
      f.keep = item.animate([{ visibility: "visible" }, { visibility: "visible" }], { duration: wait });
    }
    f.anim = icon.animate([
      { ...r.slot, easing: "ease-out" },
      { offset: 0.28, ...r.out, easing: "ease-in-out" },
      { offset: 0.62, ...r.mid, easing: "ease-out" },
      { translate: "0px 0px 0px", scale: r.slot.scale.replace(/[\d.]+/g, "1"), rotate: `y ${c.stow.rest}deg` },
    ], { duration: FLIGHT, delay: wait, fill: "backwards" });
    // The route is worked out with the tile already risen (to --lift-to), but it
    // springs up over --t-lift, carrying the figure with it: starting low, off
    // its slot, and bobbing. So the same rise, the other way, is added to the
    // figure's translate meanwhile (up is -y in its frame), and the two cancel.
    f.lean = lean(icon, tile, lift);
    fadeTags(f, true, wait);
    track(c, i, f);
  };

  // Send item i's figure home from its tile
  const flyBack = (c, i, tile, icon) => {
    const f = c.flights.get(i);
    if (f?.dir === "out") {
      // still on its way out: just turn it round, from wherever it is
      f.dir = "back";
      hold(f, true);
      fadeTags(f, false);
      // held at the far end, so it doesn't flash back on its tile before it's emptied
      f.anim.effect.updateTiming({ fill: "both" });
      return void f.anim.reverse();
    }
    const item = itemAt(c, i);
    const lift = px(tile, "--lift"); // where it stands now (it's only just started to sink)
    const r = !App.reduceMotion() && icon?.firstElementChild && route(c, item, tile, icon, lift);
    if (!r) return showItem(c, i, true);
    // From standing (mid-sway) to its place: the sway is paused where it is and
    // brought square on the way, so the uneven scale lines up with the figure
    const sw = c.stow.sway && icon.querySelector(c.stow.sway);
    const g = { dir: "back", tile, icon, lift, tags: [] };
    if (sw) {
      g.css = sw.getAnimations().filter((a) => a instanceof CSSAnimation);
      g.css.forEach((a) => a.pause());
      g.sway = sw.animate([{ transform: getComputedStyle(sw).transform }, { offset: 0.4, transform: "none" }, { transform: "none" }], { duration: BACK, fill: "forwards" });
    }
    hold(g, true);
    fadeTags(g, false);
    g.anim = icon.animate([
      { translate: "0px 0px 0px", scale: r.slot.scale.replace(/[\d.]+/g, "1"), rotate: "y 0deg", easing: "ease-in" },
      { offset: 0.4, ...r.mid, easing: "ease-in-out" },
      { offset: 0.75, ...r.out, easing: "ease-out" },
      r.slot,
    ], { duration: BACK, fill: "forwards" });
    track(c, i, g);
  };

  // A kind whose figure stays on its tile while something else comes out of the
  // furniture for it (a STOW entry with load(), e.g. the anime floor's DVD
  // cases, case-dvd.js) runs its own show: load(ctx) starts it and returns
  // { leave(), stop(done) }. leave() is called when another entry is picked (it
  // puts its item away in its own time, and returns how long the next one should
  // hold back so they don't cross; without it, stop(false)); stop(true)
  // brings it at once to where it rests while picked, or home if it was
  // leaving (settle); stop(false) drops it and puts its item straight back. It
  // calls ctx.done() when its item is home again.
  const prop = (c, prev, i, tile) => {
    const old = prev >= 0 && c.loads.get(prev);
    const clear = old ? (old.leave ? old.leave() || 0 : old.stop(false) || 0) : 0;
    // picked again while it's being put away: home first, then out again
    c.loads.get(i)?.stop(true);
    const item = itemAt(c, i);
    const icon = tile?.querySelector(".shelf-pop__icon");
    if (!item || !icon || App.reduceMotion()) return;
    const show = c.stow.load({
      item, tile, icon, wait: Math.max(still(c), clear),
      places: (lift) => places(c, item, tile, icon, lift),
      lean: (el, lift) => lean(el, tile, lift),
      done: () => {
        if (c.loads.get(i) === show) c.loads.delete(i);
        item.classList.remove("is-out");
      },
    });
    if (show) c.loads.set(i, show);
  };

  // The selection on a floor moved to tile i (an index into the floor's list)
  const pick = (floor, i) => {
    const c = cases.get(floor);
    if (!c || c.out === i) return;
    const tileOf = (k) => floor.querySelector(`:scope > .shelf-tile[data-i="${k}"]`);
    const prev = c.out;
    c.out = i;
    if (c.stow.load) return void prop(c, prev, i, tileOf(i));
    if (prev >= 0) {
      const t = tileOf(prev);
      flyBack(c, prev, t, t?.querySelector(".shelf-pop__icon"));
    }
    const item = itemAt(c, i);
    const tile = tileOf(i);
    const icon = tile?.querySelector(".shelf-pop__icon");
    if (!item || !icon) return void (c.out = -1);
    item.classList.add("is-out");
    const f = c.flights.get(i);
    if (f?.dir === "back") {
      // picked again on its way home: turn it round
      f.dir = "out";
      hold(f, false);
      fadeTags(f, true);
      f.anim.reverse();
      f.sway?.reverse();
      return;
    }
    if (!App.reduceMotion()) flyOut(c, i, item, tile, icon);
  };

  // Land every flight on a floor now, and stop any scroll (for the smoke test:
  // headless Chrome doesn't reliably fire the finish events or the animation
  // frames that normally do this)
  const settle = (floor) => {
    const c = cases.get(floor);
    c?.reveal?.end();
    c?.flights.forEach((f, i) => {
      f.anim.onfinish = null;
      f.anim.finish();
      landed(c, i, f);
    });
    c?.loads.forEach((l) => l.stop(true));
  };

  App.cases = { STOW, mount, pick, settle, px, offsetIn, zOf, tzOf, cssLoops };
})();
