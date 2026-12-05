/* shelf/bookcase.js: the bookcase on floors with bookcase: true (App.bookcase),
   e.g. the Manga Shelf. A wooden bookcase stands at the back of the floor with a
   spine for every volume in the list (all pages, in the list's current order).
   Picking a volume pulls its book out of the bookcase and flies it to the tile,
   where it lands as the pop-out figure; its slot stays empty meanwhile, and the
   book slides back in when another is picked. Styled in css/shelf-bookcase.css.

   The flight is worked out in the floor's own flat space: the bookcase and the
   tiles both sit on the floor, so offsetLeft/offsetTop give their places there
   (transforms don't change them), and the figure's frame (turned upright to
   face the camera, see .shelf-pop) is undone by hand to aim at the slot.
   screen.js calls mount() whenever it repaints a floor (innerHTML wipes it) and
   pick() when the selection changes. */
(() => {
  const { esc } = App;

  // Most books on one shelf before another shelf is added (there are always two)
  const PER_ROW = 14;
  // The selected tile's --lift in shelf-tiles.css: the figure stands that high
  // once it has risen (it's still rising when the flight starts)
  const LIFT = 30;
  const FLIGHT = 1000; // ms

  const cases = new WeakMap(); // floor element -> { el, key, books, out }

  // Small, steady differences between volumes (same title, same book)
  const hash = (s) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);

  const bookHTML = (e) => {
    const h = hash(e.title || "");
    const v = 0.82 + (h % 40) / 100; // thickness
    const ht = 0.8 + ((h >> 6) % 17) / 100; // height, as a share of the shelf
    const art = e.cover && e.image ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />` : "";
    return `<span class="shelf-case__book" style="--v:${v.toFixed(2)};--ht:${ht.toFixed(2)};--c:var(--case-spine-${(h >> 3) % 4 + 1})">${art}<span class="shelf-case__title">${esc(e.title || "?")}</span></span>`;
  };

  const build = (list) => {
    const rows = Math.max(2, Math.ceil(list.length / PER_ROW));
    const per = Math.max(1, Math.ceil(list.length / rows));
    let html = "";
    for (let r = 0; r < rows; r++) html += `<span class="shelf-case__row">${list.slice(r * per, (r + 1) * per).map(bookHTML).join("")}</span>`;
    const el = document.createElement("div");
    el.className = "shelf-case";
    el.setAttribute("aria-hidden", "true");
    el.style.setProperty("--rows", rows);
    el.innerHTML = `<span class="shelf-case__back"></span>
      <span class="shelf-case__side"></span><span class="shelf-case__side shelf-case__side--r"></span>
      <span class="shelf-case__top"></span>
      <span class="shelf-case__rows">${html}</span>`;
    return { el, books: [...el.querySelectorAll(".shelf-case__book")], out: -1 };
  };

  // Everything in the bookcase is sized from its width in px, --cw (depth
  // included, which % can't do): a share of the floor's width, kept up to date
  // as the screen resizes. It watches the floor, not itself: its own height
  // follows --cw, and watching that would set off another resize every time.
  const WIDTH = 0.36;
  const sizer = new ResizeObserver((all) => all.forEach(({ target }) => {
    const c = cases.get(target);
    if (c) c.el.style.setProperty("--cw", `${(target.offsetWidth * WIDTH).toFixed(1)}px`);
  }));

  const px = (el, prop) => parseFloat(getComputedStyle(el).getPropertyValue(prop)) || 0;

  // Put the book that's out back on its shelf
  const putBack = (c) => {
    const book = c.books[c.out];
    c.out = -1;
    if (!book) return;
    book.classList.remove("is-out");
    if (!App.reduceMotion()) book.animate([{ translate: `0 0 ${px(c.el, "--case-d")}px` }, { translate: "0 0 0" }], { duration: 350, easing: "ease-out" });
  };

  // Called after a floor is repainted: puts the bookcase (back) on it, rebuilt
  // only when the list has changed (search, filter, sort)
  const mount = (floor, node, list) => {
    floor.classList.toggle("has-bookcase", !!node?.bookcase);
    if (!node?.bookcase) {
      sizer.unobserve(floor);
      return void cases.delete(floor);
    }
    const key = list.map((e) => e.title).join("\n");
    let c = cases.get(floor);
    if (!c || c.key !== key) {
      c?.el.remove();
      c = { ...build(list), key };
      cases.set(floor, c);
      c.el.style.setProperty("--cw", `${(floor.offsetWidth * WIDTH).toFixed(1)}px`);
      sizer.observe(floor);
    } else if (c.out >= 0) putBack(c);
    floor.append(c.el);
  };

  // Where an element sits inside one of its positioned ancestors
  const offsetIn = (el, top) => {
    let x = 0, y = 0;
    for (; el && el !== top; el = el.offsetParent) { x += el.offsetLeft; y += el.offsetTop; }
    return { x, y };
  };

  // Fly book i of the floor's bookcase to tile i's figure
  const fly = (c, book, tile, icon) => {
    const fig = icon.querySelector(".shelf-book") || icon.firstElementChild;
    if (!fig) return;
    const cs = c.el;
    // The slot: the book's middle, in the floor's space (x across, y toward the
    // front, z up). The bookcase stands up from its bottom edge, so its local y
    // (down) becomes height and its local z (out) becomes y.
    const b = offsetIn(book, cs);
    const slot = {
      x: cs.offsetLeft - cs.offsetWidth / 2 + b.x + book.offsetWidth / 2,
      y: cs.offsetTop + cs.offsetHeight - px(cs, "--case-in"),
      z: cs.offsetHeight - (b.y + book.offsetHeight / 2),
    };
    // The figure at rest: standing on the middle of the raised tile
    const pop = icon.closest(".shelf-pop");
    const rest = {
      x: tile.offsetLeft + tile.offsetWidth / 2,
      y: tile.offsetTop + tile.offsetHeight / 2,
      z: LIFT + 1 + pop.offsetHeight - (icon.offsetTop + icon.offsetHeight / 2),
    };
    // A move in the floor's space, as the figure's own translate: the figure is
    // turned by -tz on the floor and stood up (rotateX(-90deg)), so undo both
    const tz = (px(document.getElementById("shelfStack"), "--tz") * Math.PI) / 180;
    const [co, si] = [Math.cos(tz), Math.sin(tz)];
    const at = (p) => {
      const v = { x: p.x - rest.x, y: p.y - rest.y, z: p.z - rest.z };
      return `${(v.x * co - v.y * si).toFixed(1)}px ${(-v.z).toFixed(1)}px ${(v.x * si + v.y * co).toFixed(1)}px`;
    };
    const pull = px(cs, "--case-d");
    const out = { ...slot, y: slot.y + pull };
    // a low arc: higher, and the flight off the back row runs up under the toolbar
    const up = Math.hypot(out.x - rest.x, out.y - rest.y) * 0.18;
    const mid = { x: (out.x + rest.x) / 2, y: (out.y + rest.y) / 2, z: (out.z + rest.z) / 2 + up };
    // It leaves the shelf the size of its spine there: as tall, and as thick (the
    // figure is thinner for its height than the spines are drawn, so an even
    // scale would make a card of it), then grows into the figure's proportions.
    // Its width (into the shelf) keeps the cover's shape, like the height.
    const spine = icon.querySelector(".shelf-book__spine");
    const sy = Math.min(1, book.offsetHeight / (fig.offsetHeight || book.offsetHeight));
    const sz = spine ? book.offsetWidth / spine.offsetWidth : sy;
    const scale = (k) => `${(sy + (1 - sy) * k).toFixed(3)} ${(sy + (1 - sy) * k).toFixed(3)} ${(sz + (1 - sz) * k).toFixed(3)}`;
    // Spine first: the figure's spine is on its right, so turn it a quarter left,
    // and by tz more, as the figure is turned to the camera and the shelf isn't
    const deg = (tz * 180) / Math.PI;
    // The figure's own sway would turn it edge-on mid-flight (and turn the uneven
    // scale with it), so it holds still until the book lands, which ends at the
    // angle the sway starts from (-38deg, ss-book-sway) for a seamless hand-over
    icon.classList.add("is-flying");
    const flight = icon.animate([
      { translate: at(slot), scale: scale(0), rotate: `y ${-90 - deg}deg`, easing: "ease-out" },
      { offset: 0.28, translate: at(out), scale: scale(0), rotate: `y ${-90 - deg}deg`, easing: "ease-in-out" },
      { offset: 0.62, translate: at(mid), scale: scale(0.5), rotate: "y -64deg", easing: "ease-out" },
      { translate: "0px 0px 0px", scale: scale(1), rotate: "y -38deg" },
    ], { duration: FLIGHT });
    flight.finished.catch(() => {}).then(() => icon.classList.remove("is-flying"));
    // The 1P tag and the name appear once the book has landed
    tile.querySelectorAll(".shelf-pop__tag, .shelf-pop__name").forEach((el) =>
      el.animate([{ opacity: 0 }, { offset: 0.8, opacity: 0 }, { opacity: 1 }], { duration: FLIGHT }));
  };

  // The selection on a floor moved to tile i (an index into the floor's list)
  const pick = (floor, i) => {
    const c = cases.get(floor);
    if (!c || c.out === i) return;
    if (c.out >= 0) putBack(c);
    const book = c.books[i];
    const tile = floor.querySelector(`:scope > .shelf-tile[data-i="${i}"]`);
    const icon = tile?.querySelector(".shelf-pop__icon");
    if (!book || !icon) return;
    c.out = i;
    book.classList.add("is-out");
    if (!App.reduceMotion()) fly(c, book, tile, icon);
  };

  App.bookcase = { mount, pick };
})();
