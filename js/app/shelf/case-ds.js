/* shelf/case-ds.js: the DS floor's furniture (look: "ds" with case: "rack"),
   as the STOW entry for "ds" in App.cases: set up like the PS1 floor's. The
   rack (the PS1's CD tower) holds the games' DS cases lying in a stack, spines
   out. The figure (the DS Lite, shelf/looks.js) stays on its tile; picking an
   entry plays the PS1's show (case-show.js) with a game card for a disc:
     1. the DS waits shut and standing on its end, the slot in its back edge
        on top (its loop held at that moment, 59% of it, where it would pop
        its own card out); its case slides out of the stack lying flat, stands
        up in front of the rack turned to you, and opens, the card on its tray;
     2. the card flies out in one arc (arc(), clear of the DS), growing to the
        DS's scale and turning to the DS's angle, to just over the slot, and
        drops in (in view: the slot faces the rack while the DS lies open);
     3. the DS's own loop goes on from where its card has gone back in (78%):
        it lies down, opens and sways, and carries on from there. The case stays open, empty, in
        front of the rack for as long as the entry is picked; picking another
        one, the DS goes and the case shuts and goes back.
   The case is built into the figure's box (.shelf-ds, positioned and set back
   on the tile). Styled in css/shelf-case.css (.shelf-case__item--ds,
   .shelf-dvdcase--ds). */
(() => {
  const { esc } = App;
  const { STOW, show, aside, caseHTML, entryOf, arc, lying } = App.cases;

  // The show's timeline, in ms
  const T = {
    total: 1650,
    out: 300, front: 600, // the case: slid out, then up in front of the rack
    open: [600, 800], // the lid
    card: [800, 1350], // the card's flight, to over the slot
    slot: 1600, // ...and down into it, by
  };
  // Where in the DS's loop (shelf-looks.css, ss-ds-*) it waits (shut, standing
  // on its end, its card still in) and where it goes on from (its card back in,
  // about to lie down)
  const WAIT = 0.59;
  const GO = 0.78;

  const ds = (ctx) => {
    const { item, icon } = ctx;
    const host = icon.querySelector(".shelf-ds");
    const turn = host?.querySelector(".shelf-ds__turn");
    const flip = host?.querySelector(".shelf-ds__flip");
    const base = host?.querySelector(".shelf-ds__base");
    const card = base?.querySelector(".shelf-ds__card");
    if (!host || !turn || !flip || !card) return null;

    const loops = () => host.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);
    const at = (a, share) => { a.currentTime = a.effect.getTiming().duration * share; };
    // The DS goes on from where it lies down (only once: the card's landing and the
    // show's end both call it)
    let held = false;
    const wake = () => {
      if (!held) return;
      held = false;
      loops().forEach((a) => { at(a, GO); a.play(); });
    };

    return show(ctx, {
      // the DS standing shut until its card is in, from the moment it's picked
      empty: () => { held = true; loops().forEach((a) => { a.pause(); at(a, WAIT); }); },
      full: wake,
      host,
      html: caseHTML(entryOf(item, host), "ds"),
      T,
      stored: lying,
      // (the rack is as deep as a case: just clear of it)
      ahead: 0.15,
      // On the back row the DS lies right in front of the rack: its box here
      clear: (C, half) => {
        const w = host.offsetWidth;
        const gap = w * 0.06;
        aside(C, half, { l: -gap, r: w + gap, t: -gap, b: host.offsetHeight, z: w * 0.4 + gap });
      },
      play: (g) => {
        const { f, local, disc, sF, C, s } = g;
        // The DS as it waits (held, so its computed transforms are that
        // moment's): a point in the flip's box (its bottom half's frame: the
        // half is a slab at its foot) through the flip and the turn, each about
        // its own origin, into the host's frame (the turn fills the host)
        const through = (el, p) => {
          const cs = getComputedStyle(el);
          const o = cs.transformOrigin.split(" ").map(parseFloat);
          while (o.length < 3) o.push(0);
          const q = new DOMMatrix(cs.transform).transformPoint(new DOMPoint(p[0] - o[0], p[1] - o[1], p[2] - o[2]));
          return [q.x + o[0], q.y + o[1], q.z + o[2]];
        };
        const placed = (p) => through(turn, through(flip, p));
        const M = new DOMMatrix(getComputedStyle(turn).transform);
        const ang = (Math.atan2(M.m31, M.m11) * 180) / Math.PI;
        // The card's place in the slot (its middle; its translate z is how far
        // in it is: the slot's toward -z, the back edge, on top while it stands)
        // and just over the slot, all of it out
        const cw = card.offsetWidth;
        const ch = card.offsetHeight;
        const dd = base.querySelector(".shelf-ds__top").offsetHeight;
        const cx = base.offsetLeft + card.offsetLeft + cw / 2;
        const cy = base.offsetTop + card.offsetTop + ch / 2;
        const inZ = parseFloat(getComputedStyle(card).translate.split(" ")[2]) || 0;
        const into = placed([cx, cy, inZ]);
        const over = placed([cx, cy, -dd / 2 - ch * 0.8]);

        // What it mustn't fly through: the DS standing shut (both halves: its
        // corners through the flip and the turn), a little bigger all round
        const bw = base.offsetWidth;
        const bt = base.offsetHeight;
        const pad = bw * 0.03;
        const pts = [];
        for (const x of [0, bw]) for (const y of [base.offsetTop - bt, base.offsetTop + bt]) for (const z of [-dd / 2, dd / 2]) pts.push(placed([x, y, z]));
        const lo = (k) => Math.min(...pts.map((q) => q[k])) - pad;
        const hi = (k) => Math.max(...pts.map((q) => q[k])) + pad;
        const boxes = [{ l: lo(0), r: hi(0), t: lo(1), b: hi(1), z0: lo(2), z1: hi(2) }];

        // Its size: drawn in the case at full size, the case at sF
        const big = 1 / sF;
        const grow = (t) => 1 + (big - 1) * t;
        // its half sizes in the host's frame (it stays upright, facing you, as
        // the standing DS's card does: as deep as it's wide while it turns)
        const half = (t) => { const k = sF * grow(t); return [(cw / 2) * k, (ch / 2) * k, (cw / 2) * k * Math.abs(Math.sin((ang * t * Math.PI) / 180)) + 1]; };
        const way = arc(C, over, half, boxes, host.offsetWidth);
        // (its place in the case is a little in front of the tray)
        const dt = getComputedStyle(disc).transform;
        const z0 = dt && dt !== "none" ? new DOMMatrix(dt).m43 : 0;
        const pose = (t, q) => ({
          translate: local(q), rotate: `y ${(ang * t).toFixed(1)}deg`, scale: s(grow(t)),
          transform: `translateZ(${z0.toFixed(1)}px)`, visibility: "visible",
        });
        const [F0, F1] = T.card;
        const keys = [{ offset: 0, ...pose(0, C) }];
        const N = 10;
        for (let k = 0; k <= N; k++) {
          const u = k / N;
          const t = u * u * (3 - 2 * u);
          keys.push({ offset: f(F0 + (F1 - F0) * u), ...pose(t, way(t)) });
        }
        // ...and down into the slot, with a click at the bottom
        keys[keys.length - 1].easing = "cubic-bezier(0.5, 0, 0.75, 0.6)";
        keys.push({ offset: f(T.slot), ...pose(1, into) });
        const end = keys[keys.length - 1];
        keys.push({ ...end, offset: f(T.slot) + 0.001, visibility: "hidden" }, { ...end, offset: 1, visibility: "hidden" });
        g.anims.push(disc.animate(keys, { duration: T.total, fill: "forwards" }));
        // in: the DS lies down, opens and carries on
        g.steps.push([T.slot, wake]);
        return {};
      },
    });
  };

  STOW.ds = {
    // a DS case's spine, lying: the white strip, the DS logo block at its left
    // end, the title along it in black
    item: (e) => `<span class="shelf-case__logo">DS</span><span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load: ds,
  };
})();
