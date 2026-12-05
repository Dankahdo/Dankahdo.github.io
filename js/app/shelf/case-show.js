/* shelf/case-show.js: the shared part of a furniture item's own show (a STOW
   entry with load(), see prop() in case.js), for kinds whose figure stays on
   its tile while a case comes out for it: a DVD case (case-dvd.js), a PS1
   jewel case or PS2 case (case-ps1.js), an Xbox 360 or PS3 case
   (case-disc.js). discFlight() is the disc's part for the figures that float
   a disc (all but the TV).
   The case comes out of its place in the furniture (in the pose it's stored
   in), stops just in front of the furniture turned to you at the furniture's
   scale, and opens (the lid swings out on the spine to lie flat); the kind
   plays the rest (what the disc does) alongside. The case stays there, open and
   empty, while its entry is picked. Picked away from (leave()), the figure goes
   with its tile (.is-away on the host), the case shuts and goes back to its
   place from wherever it is.
   App.cases.show(ctx, spec) returns the { leave(), stop(done) } prop() expects.
   spec:
     host    the element in the figure the case is built into. It must be
             positioned: the case moves in its frame (the shelf points are moved
             to its top-left corner and its set-back, its translate's z).
     html    the case's markup (caseHTML(entry, mod, spine?))
     T       { total, out, front, open: [from, to] } in ms: pulled out, in front,
             the lid
     stored(dims, p)  its pose in the furniture: { rotate, transform?, scale }
             and front, its even scale in front of the furniture (dims: the
             case's kw, kh, kd and the item's iw, ih; p: places())
     ahead   optional: how far in front of the furniture it stops, as a share of
             the furniture's depth past pulled out (0.6)
     clear(C, half)   optional: moves C (its place in front, in the host's
             frame) out of the figure (see aside())
     empty() optional: puts the figure in its waiting state (no disc yet) at
             once, before any wait (the show may wait for the shelves to stop
             or the last case to clear, and the figure is already built); the
             show itself keeps it so; full() undoes it, however the show ends
     play(g) the kind's part, started with the case's: pushes its animations
             onto g.anims and its timed steps ([ms, fn]) onto g.steps, and
             returns hooks { idle(), leave(), reset() }. g also has C, sF (the
             case's scale there), local(w) (a point in the host's frame as the
             disc's own translate in the case), inHost, f(ms), css, s, box, lid,
             disc, p, T.
   The tile springing up or down under it (picked, locked) would carry the case
   along: the CSS takes the tile's rise off it again (--lift-at). */
(() => {
  const { esc } = App;
  const { px, offsetIn } = App.cases;
  const { discLabel } = App.looks;
  const OPEN = "y -178deg"; // flat open, on the left
  // Putting it away: quick, and the lid shuts on the way, so it's out of the
  // way of the next case (on a rack every case stops in the same spot in front
  // of it): down to pulled out's height by UP (still standing, so it never
  // dips into the floor while it lies down), back to pulled out by OUT, home by
  // AWAY, the lid shut by SHUT.
  // leave() returns CLEAR, how long the next case should hold back so the two
  // don't cross in front of the furniture.
  const AWAY = 520;
  const UP = 0.3;
  const OUT = 0.55;
  const SHUT = 0.4;
  const CLEAR = 160;

  // A case's markup: back, inside, spine (on its left), edges, the disc lying
  // inside, and the lid (front cover outside, lining inside) hinged on the
  // spine. Its sizes (--kw/--kh/--kd) come from the figure it's built into, per
  // kind (mod: .shelf-dvdcase--<mod>). The insert's art shows on both sides of
  // the lid, so the case open in front of the furniture still says what it is.
  // spine: what's printed on its spine, if the kind draws one (the item's own
  // markup, so it matches the furniture).
  const art = (e) => (e.image ? `<img src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" />` : "");
  const caseHTML = (e, mod = "", spine = "") => `<span class="shelf-dvdcase${mod ? ` shelf-dvdcase--${mod}` : ""}" aria-hidden="true">
      <span class="shelf-dvdcase__face shelf-dvdcase__back"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__inside"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__spine">${spine}</span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--r"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--t"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--b"></span>
      <span class="shelf-dvdcase__disc">${discLabel(e)}</span>
      <span class="shelf-dvdcase__lid">
        <span class="shelf-dvdcase__face shelf-dvdcase__cover">${art(e)}</span>
        <span class="shelf-dvdcase__face shelf-dvdcase__lining">${art(e)}</span>
      </span>
    </span>`;
  // The entry a furniture item stands for, as far as the case needs it (its
  // title and picture), the picture from the figure if the item has none
  const entryOf = (item, fig) => ({
    title: item.querySelector(".shelf-case__title")?.textContent,
    image: item.querySelector(".shelf-case__art")?.getAttribute("src") || fig?.querySelector("img")?.getAttribute("src"),
  });

  const css = (v) => v.map((n) => `${n.toFixed(1)}px`).join(" ");
  const s = (n) => n.toFixed(3);

  // C (the case's middle, in the host's frame) moved aside, along the host's x,
  // to the nearer side of a figure's box { l, r, t, b, z } (z: how far it
  // reaches in front of and behind the host's plane), if the open case (its lid
  // lying open to its left: 3 half widths that way) would stand in it
  const aside = (C, { hw, hh }, box) => {
    const meets = C[0] + hw > box.l && C[0] - hw * 3 < box.r
      && C[1] + hh > box.t && C[1] - hh < box.b
      && Math.abs(C[2]) < box.z;
    if (!meets) return;
    const toLeft = C[0] + hw - box.l;
    const toRight = box.r - (C[0] - hw * 3);
    C[0] += toLeft < toRight ? -toLeft : toRight;
  };

  // A disc's way from its case (a) to where it goes (b), in the host's frame:
  // one arc (a quadratic curve) through a control point above both and in
  // front of both, so it sets off up and toward you and comes down onto its
  // place from above and in front, in one smooth flight rather than legs. It's
  // raised a step at a time (of unit) until no sampled point along it puts the
  // disc (half sizes half(t) = [x, y, z], which change as it grows or tips) in
  // any of the boxes { l, r, t, b, z0, z1, until? } (the figure's parts, in the
  // host's frame; until: a part that's only in the way while t is below it,
  // e.g. a lid still opening), and the lowest arc that clears is used. Returns
  // the point at t.
  // around: also try going round the front of the boxes rather than over them
  // (for a tall part between the case and the disc's place, like the 360
  // standing on end: over it, the arc went up under the toolbar); at each step
  // the arc that's pushed toward you is tried after the raised one.
  const arc = (a, b, half, boxes, unit, around = false) => {
    const at = (p, t) => a.map((n, k) => (1 - t) ** 2 * n + 2 * t * (1 - t) * p[k] + t * t * b[k]);
    const hits = (q, [hx, hy, hz], t) => boxes.some((x) => t < (x.until ?? 2) && q[0] + hx > x.l && q[0] - hx < x.r
      && q[1] + hy > x.t && q[1] - hy < x.b && q[2] + hz > x.z0 && q[2] - hz < x.z1);
    // (not the very end: that's its place, which is clear by design)
    const clears = (p) => {
      for (let k = 1; k < 40; k++) if (hits(at(p, k / 40), half(k / 40), k / 40)) return false;
      return true;
    };
    const mid = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]), Math.max(a[2], b[2]) + unit * 0.35];
    let p = mid;
    for (let h = 0; h <= unit * 3; h += unit * 0.1) {
      p = [mid[0], mid[1] - h, mid[2]];
      if (clears(p)) break;
      if (!around) continue;
      p = [mid[0], mid[1] - h * 0.2, mid[2] + h * 1.5];
      if (clears(p)) break;
    }
    return (t) => at(p, t);
  };

  // A keep case's pose standing in the furniture, spine out (the spine's on its
  // left: a quarter turn right, less the figure's turn to the camera), as tall
  // and as thick as its spine there; in front of the furniture no bigger than
  // 3/4 of the figure's, or it would hide it. (stored() for the PS2, Xbox 360
  // and PS3 cases.)
  const standing = ({ kh, kd, iw, ih }, p) => {
    const sy = Math.min(1, ih / kh);
    return { rotate: `y ${(90 - p.tz).toFixed(1)}deg`, scale: `${sy.toFixed(3)} ${sy.toFixed(3)} ${(iw / kd).toFixed(3)}`, front: Math.min(sy, 0.75) };
  };

  // A case's pose lying flat in a stack, spine out (in a rack: the PS1's jewel
  // cases, the DS cases): stood spine out first (as standing()) and laid on its
  // back (rotateX, applied first, in its own frame). The scale acts between the
  // two, on the laid-down case: its height (kh, the spine's length) runs across
  // the stack, its thickness (kd) up, its width (kw) into the rack. It's the
  // size of its spine there, and in front of the rack no bigger than 3/4 of the
  // figure's, or it would hide it.
  const lying = ({ kh, kd, iw, ih }, p) => {
    const across = iw / kh;
    const thick = ih / kd;
    return {
      rotate: `y ${(90 - p.tz).toFixed(1)}deg`, transform: "rotateX(90deg)",
      scale: `${across.toFixed(3)} ${thick.toFixed(3)} ${across.toFixed(3)}`, front: Math.min(across, 0.75),
    };
  };

  // Where an element's CSS sway starts (deg, its first rotateY keyframe), so a
  // disc flown in lands turned the way the figure's own disc sets off
  const swayStart = (el) => {
    const a = el?.getAnimations().find((x) => x instanceof CSSAnimation);
    const m = /rotateY\((-?[\d.]+)deg\)/.exec(a?.effect.getKeyframes()[0]?.transform || "");
    return m ? +m[1] : 0;
  };

  // For figures that float a disc (the PlayStations, the Xbox 360, the PS3):
  // the disc's flight out of the open case to the figure's own disc (target, a
  // .shelf-disc inside pic, both inside the host), from ms `from` to `to` of
  // the show. One arc (arc() above), just high enough to keep clear of boxes
  // (the figure's parts, in the host's frame), growing from its size in the
  // case to the figure's and turning to where the figure's sway starts (plus
  // turn: the turn of a frame the figure's disc stands in, e.g. the 360's
  // scene). Then the figure's disc takes over: pic is scaled to nothing until
  // it lands (visibility can't hide it: the picture/score swap sets its own,
  // and a fade would flatten it), and the CSS animations inside loop (pic, or
  // whatever runs in step with its loop) start over from 0 as it lands.
  // (around: see arc())
  const discFlight = (g, { host, pic, target, boxes = [], turn = 0, loop = pic, from, to, around = false }) => {
    const { f, local, disc, sF, C, T } = g;
    // Where the figure's disc hovers at the start of its loop, in the host's
    // frame, and its size
    const o = offsetIn(target, host);
    const dd = target.offsetWidth;
    const at = [o.x + dd / 2, o.y + target.offsetHeight / 2, 0];
    const fd = disc.offsetWidth || dd;
    const big = dd / fd / sF; // its scale in the case once it's full size
    // (its radius grows with it, from its size in the case at the furniture's
    // scale; a circle facing you: no depth)
    const r0 = (fd * sF) / 2;
    const way = arc(C, at, (t) => { const r = r0 * (1 + (big - 1) * t); return [r, r, 0]; }, boxes, dd, around);
    const sway = swayStart(target.querySelector(".shelf-disc__spin")) + turn;
    // One smooth flight along it: keyframes along the arc, eased as a whole
    // (smoothstep), the size and turn going with it
    const N = 10;
    const keys = [{ offset: 0, translate: "0 0 0", rotate: "y 0deg", scale: "1", visibility: "visible" }];
    for (let k = 0; k <= N; k++) {
      const u = k / N;
      const t = u * u * (3 - 2 * u);
      keys.push({ offset: f(from + (to - from) * u), translate: local(way(t)), rotate: `y ${(sway * t).toFixed(1)}deg`, scale: s(1 + (big - 1) * t), visibility: "visible" });
    }
    const end = keys[keys.length - 1];
    keys.push({ ...end, offset: f(to) + 0.001, visibility: "hidden" }, { ...end, offset: 1, visibility: "hidden" });
    g.anims.push(disc.animate(keys, { duration: T.total, fill: "forwards" }));
    g.anims.push(pic.animate([
      { offset: 0, scale: "0" },
      { offset: f(to), scale: "0" },
      { offset: f(to) + 0.001, scale: "1" },
      { offset: 1, scale: "1" },
    ], { duration: T.total, fill: "forwards" }));
    g.steps.push([to, () => {
      pic.style.removeProperty("scale");
      loop.getAnimations({ subtree: true }).forEach((a) => {
        if (a instanceof CSSAnimation) a.currentTime = 0;
      });
    }]);
  };

  const show = (ctx, spec) => {
    const { item, tile, icon } = ctx;
    const { host, T } = spec;
    const f = (ms) => ms / T.total;

    // wait -> load -> idle (open in front of the furniture) -> leave -> over
    let phase = "wait";
    let timers = [];
    let hooks = {};
    let box = null; // the case
    let lid = null;
    let disc = null;
    let at = null; // its stops, as its own translate/rotate/transform/scale
    const g = { anims: [], steps: [] };

    const halt = () => {
      timers.forEach(clearTimeout);
      timers = [];
      g.anims.forEach((a) => { a.onfinish = null; a.cancel(); });
      g.anims = [];
    };

    // The case is home: everything goes
    const over = () => {
      if (phase === "over") return;
      const left = phase === "leave";
      phase = "over";
      halt();
      box?.remove();
      hooks.reset?.();
      spec.full?.();
      host.classList.remove("is-away");
      if (left) {
        tile.classList.remove("is-returning");
        tile.style.removeProperty("--lift");
        if (!tile.classList.contains("is-selected")) icon.textContent = "";
      }
      ctx.done();
    };

    // The disc is in: the case stays open in front of the furniture (held with
    // inline styles, so the show's animations can go)
    const idle = () => {
      if (phase !== "load") return;
      phase = "idle";
      g.steps.forEach(([, fn]) => fn());
      halt();
      Object.assign(box.style, at.front);
      lid.style.rotate = OPEN;
      disc.style.visibility = "hidden";
      hooks.idle?.();
      spec.full?.();
    };

    const start = () => {
      phase = "load";
      const lift = px(tile, "--lift-to");
      const p = ctx.places(lift);
      // The host's top-left corner and set-back, in the figure's frame (whose
      // origin is the figure's middle), to move the shelf points into its frame
      const pop = icon.closest(".shelf-pop");
      const a = offsetIn(host, pop);
      const b = offsetIn(icon, pop);
      const back = parseFloat(getComputedStyle(host).translate.split(" ")[2]) || 0;
      const origin = [a.x - b.x - icon.offsetWidth / 2, a.y - b.y - icon.offsetHeight / 2, back];
      const inHost = (q) => p.vec(q).map((n, k) => n - origin[k]);

      host.insertAdjacentHTML("beforeend", spec.html);
      box = host.lastElementChild;
      box.style.setProperty("--lift-at", `${lift}px`);
      lid = box.querySelector(".shelf-dvdcase__lid");
      disc = box.querySelector(".shelf-dvdcase__disc");
      const dims = {
        kw: box.offsetWidth, kh: box.offsetHeight, kd: box.querySelector(".shelf-dvdcase__spine").offsetWidth,
        iw: item.offsetWidth, ih: item.offsetHeight,
      };
      const stored = spec.stored(dims, p);
      const sF = stored.front;
      // In front of the furniture: a little further out than pulled out (by
      // spec.ahead of the furniture's depth), as high as its place, but at
      // least high enough that standing there its foot is clear of the floor
      // (a case from a bottom shelf of a rack lies lower than it stands tall),
      // and not in the figure
      const rise = Math.max(p.slot.z, (dims.kh * sF) / 2 + dims.kh * sF * 0.06);
      const C = inHost({ ...p.slot, y: p.out.y + (p.out.y - p.slot.y) * (spec.ahead ?? 0.6), z: rise });
      spec.clear?.(C, { hw: (dims.kw * sF) / 2, hh: (dims.kh * sF) / 2 });
      const kept = { rotate: stored.rotate, transform: stored.transform || "none", scale: stored.scale };
      at = {
        slot: { translate: css(inHost(p.slot)), ...kept },
        out: { translate: css(inHost(p.out)), ...kept },
        // pulled out and raised to that height before it turns to stand, so it
        // doesn't swing into the floor on the way
        up: { translate: css(inHost({ ...p.out, z: rise })), ...kept },
        front: { translate: css(C), rotate: "y 0deg", transform: "none", scale: `${s(sF)} ${s(sF)} ${s(sF)}` },
      };
      g.anims.push(box.animate([
        { offset: 0, ...at.slot, easing: "ease-out" },
        { offset: f(T.out), ...at.out, easing: "ease-in-out" },
        { offset: f(T.out + (T.front - T.out) * 0.35), ...at.up, easing: "ease-in-out" },
        { offset: f(T.front), ...at.front },
        { offset: 1, ...at.front },
      ], { duration: T.total, fill: "forwards" }));
      // The lid swings open on the spine like a book, all the way round to lie
      // flat on the left (half open, it hides the disc)
      g.anims.push(lid.animate([
        { offset: 0, rotate: "y 0deg" },
        { offset: f(T.open[0]), rotate: "y 0deg", easing: "ease-out" },
        { offset: f(T.open[1]), rotate: OPEN },
        { offset: 1, rotate: OPEN },
      ], { duration: T.total, fill: "forwards" }));

      Object.assign(g, {
        C, sF, inHost, f, css, s, box, lid, disc, p, T,
        // (the disc's place in the case is its middle; the case is at C, at sF)
        local: (w) => css(w.map((n, k) => (n - C[k]) / sF)),
      });
      hooks = spec.play(g) || {};
      g.anims[0].onfinish = idle;
      item.classList.add("is-out");
      timers = g.steps.map(([ms, fn]) => setTimeout(fn, ms));
    };

    spec.empty?.();
    if (ctx.wait) timers.push(setTimeout(start, ctx.wait));
    else start();

    return {
      // Another entry was picked: the figure goes with its tile, the case shuts
      // and goes back into its place from wherever it is (its tile is held up,
      // .is-returning, as a figure flying home would be, so the case keeps to
      // its course)
      leave() {
        if (phase === "wait") return void over();
        if (phase !== "load" && phase !== "idle") return 0;
        const now = getComputedStyle(box);
        const from = { translate: now.translate, rotate: now.rotate, transform: now.transform, scale: now.scale };
        const lidFrom = getComputedStyle(lid).rotate;
        halt();
        ["translate", "rotate", "transform", "scale"].forEach((k) => box.style.removeProperty(k));
        lid.style.removeProperty("rotate");
        phase = "leave";
        disc.style.visibility = "hidden";
        hooks.leave?.();
        tile.classList.add("is-returning");
        tile.style.setProperty("--lift", `${px(tile, "--lift")}px`);
        host.classList.add("is-away");
        if (App.reduceMotion()) return void over();
        g.anims.push(lid.animate([
          { offset: 0, rotate: lidFrom, easing: "ease-in" },
          { offset: SHUT, rotate: "y 0deg" },
          { offset: 1, rotate: "y 0deg" },
        ], { duration: AWAY, fill: "forwards" }));
        const going = box.animate([
          { offset: 0, ...from, easing: "ease-in" },
          { offset: UP, ...at.up, easing: "ease-in-out" },
          { offset: OUT, ...at.out, easing: "ease-out" },
          { offset: 1, ...at.slot },
        ], { duration: AWAY, fill: "forwards" });
        going.onfinish = over;
        g.anims.push(going);
        return CLEAR;
      },
      // stop(true): as if played out (the smoke test); stop(false): dropped,
      // the case straight back in its place
      stop(done) {
        if (!done || phase === "leave") return over();
        if (phase === "wait") { halt(); start(); }
        idle();
      },
    };
  };

  Object.assign(App.cases, { show, aside, arc, caseHTML, entryOf, standing, lying, discFlight });
})();
