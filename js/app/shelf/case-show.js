/* shelf/case-show.js: the shared parts of a furniture item's own show (a STOW
   entry with load(), see prop() in case.js), for kinds whose figure stays on
   its tile while something comes out of the furniture for it.
     stage(ctx, kind)  the life of any such show (wait -> load -> idle -> leave
             -> over), returning the { leave(), stop(done) } prop() expects; the
             SNES cart (case-snes.js) runs on it directly.
     show(ctx, spec)   a case's show on it: a DVD case (case-dvd.js), a DS case
             (case-ds.js), and through discShow() the disc figures' cases (PS1/PS2:
             case-ps1.js, Xbox 360/PS3: case-disc.js).
     discShow(ctx, k)  show() plus discFlight(), the disc's part for the
             figures that float a disc.
   The case comes out of its place in the furniture (in the pose it's stored
   in), stops just in front of the furniture turned to you at the furniture's
   scale, and opens (the lid swings out on the spine to lie flat); the kind
   plays the rest (what the disc does) alongside. The case stays there, open and
   empty, while its entry is picked. Picked away from (leave()), the figure goes
   with its tile (.is-away on the host, and back in its waiting state: empty()),
   the case shuts and goes back to its place from wherever it is.
   show() spec:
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
             frame) out of the figure (see aside()); by default out of the
             figure's box (figureBox())
     empty() optional: puts the figure in its waiting state (no disc yet) at
             once, before any wait (the show may wait for the shelves to stop
             or the last case to clear, and the figure is already built); the
             show itself keeps it so; full() undoes it, however the show ends
     play(g) the kind's part, started with the case's: pushes its animations
             onto g.anims and its timed steps ([ms, fn]) onto g.steps, and may
             return hooks { idle(), leave(), reset() }. g also has C, sF (the
             case's scale there), local(w) (a point in the host's frame as the
             disc's own translate in the case), inHost, f(ms), box, lid, disc,
             p, T.
   The tile springing up or down under it (picked, locked) would carry the case
   along: the CSS takes the tile's rise off it again (--lift-at). */
(() => {
  const { esc } = App;
  const { px, offsetIn, tzOf, cssLoops } = App.cases;
  const { discLabel } = App.looks;
  const OPEN = "y -178deg"; // flat open, on the left
  // Putting it away: quick, and the lid shuts on the way, so it's out of the
  // way of the next case (on a rack every case stops in the same spot in front
  // of it): down to pulled out's height by UP (still standing, so it never
  // dips into the floor while it lies down), back to pulled out by OUT, home by
  // AWAY, the lid shut by SHUT.
  // leave() returns CLEAR, how long the next show should hold back so the two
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
  // A furniture item's picture (its .shelf-case__art: the cover's art, for
  // the kinds that print it on a spine or label), if the entry has one
  const itemArt = (e) => (e.image
    ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />`
    : "");
  // A keep case's spine printed like an NA one, standing (PS2, Xbox 360, PS3):
  // the console's band at the top (its logo, if it prints one, and its name
  // down it), the game's own strip (the cover's art, darkened) with its title,
  // and the code or rating box at the foot. The case that comes out prints the
  // same markup on its spine.
  const spineHTML = (brand, logo = true) => (e) => (logo ? `<span class="shelf-case__logo"></span>` : "") +
    `<span class="shelf-case__brand">${brand}</span>${itemArt(e)}` +
    `<span class="shelf-case__title">${esc(e.title || "?")}</span><span class="shelf-case__code"></span>`;
  // The entry a furniture item stands for, as far as the case needs it (its
  // title and picture), the picture from the figure if the item has none
  const entryOf = (item, fig) => ({
    title: item.querySelector(".shelf-case__title")?.textContent,
    image: item.querySelector(".shelf-case__art")?.getAttribute("src") || fig?.querySelector("img")?.getAttribute("src"),
  });

  // Keyframe values: px for a translate, a number for a scale (s3: even)
  const css = (v) => v.map((n) => `${n.toFixed(1)}px`).join(" ");
  const s = (n) => n.toFixed(3);
  const s3 = (n) => `${s(n)} ${s(n)} ${s(n)}`;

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
  // A figure's box for aside(): its host, the part over it (a floating disc
  // swaying about 0.4 of its width either way) included, a little bigger all
  // round, and widened to take in part (a box { l, r, t, b, z0, z1 } of another
  // part of the figure, e.g. a console beside it), if any
  const figureBox = (host, part) => {
    const w = host.offsetWidth;
    const gap = w * 0.06;
    const box = { l: -gap, r: w + gap, t: -gap, b: host.offsetHeight, z: w * 0.4 + gap };
    if (part) {
      box.l = Math.min(box.l, part.l);
      box.r = Math.max(box.r, part.r);
      box.t = Math.min(box.t, part.t);
      box.z = Math.max(box.z, -part.z0, part.z1);
    }
    return box;
  };
  // The box { l, r, t, b, z0, z1 } round some points (a part's corners, in the
  // host's frame), a little bigger all round, for arc()
  const boxOf = (pts, pad = 0) => {
    const lo = (k) => Math.min(...pts.map((q) => q[k])) - pad;
    const hi = (k) => Math.max(...pts.map((q) => q[k])) + pad;
    return { l: lo(0), r: hi(0), t: lo(1), b: hi(1), z0: lo(2), z1: hi(2) };
  };
  // A point [x, y, z] turned (rotateY, deg) round the upright line at x = cx,
  // as a figure's part turned with it on its tile
  const turnY = (cx, deg) => {
    const a = (deg * Math.PI) / 180;
    const [co, si] = [Math.cos(a), Math.sin(a)];
    return ([x, y, z]) => [cx + (x - cx) * co + z * si, y, -(x - cx) * si + z * co];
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
      // (at h = 0 going round is the same arc)
      if (!around || !h) continue;
      p = [mid[0], mid[1] - h * 0.2, mid[2] + h * 1.5];
      if (clears(p)) break;
    }
    return (t) => at(p, t);
  };
  // Keyframes for one smooth flight from ms `from` to `to` of a show (f(ms):
  // its share of the whole), eased as a whole (smoothstep): pose(t) is the
  // keyframe at t (0 to 1); n + 1 of them
  const glide = (f, from, to, pose, n = 10) => Array.from({ length: n + 1 }, (_, k) => {
    const u = k / n;
    return { offset: f(from + (to - from) * u), ...pose(u * u * (3 - 2 * u)) };
  });
  // ...and gone from ms `at` (handed over to the figure's own): the last
  // keyframe held, hidden, to the end
  const vanish = (keys, f, at) => {
    const end = keys[keys.length - 1];
    keys.push({ ...end, offset: f(at) + 0.001, visibility: "hidden" }, { ...end, offset: 1, visibility: "hidden" });
    return keys;
  };

  // A keep case's pose standing in the furniture, spine out (the spine's on its
  // left: a quarter turn right, less the figure's turn to the camera), as tall
  // and as thick as its spine there; in front of the furniture no bigger than
  // 3/4 of the figure's, or it would hide it. (stored() for the PS2, Xbox 360
  // and PS3 cases.)
  const standing = ({ kh, kd, iw, ih }, p) => {
    const sy = Math.min(1, ih / kh);
    return { rotate: `y ${(90 - p.tz).toFixed(1)}deg`, scale: `${s(sy)} ${s(sy)} ${s(iw / kd)}`, front: Math.min(sy, 0.75) };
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
    return {
      rotate: `y ${(90 - p.tz).toFixed(1)}deg`, transform: "rotateX(90deg)",
      scale: `${s(across)} ${s(ih / kd)} ${s(across)}`, front: Math.min(across, 0.75),
    };
  };

  // Where an element's CSS sway starts (deg, its first rotateY keyframe), so a
  // part flown in lands turned the way the figure's own sets off
  const swayStart = (el) => {
    const a = el?.getAnimations().find((x) => x instanceof CSSAnimation);
    const m = /rotateY\((-?[\d.]+)deg\)/.exec(a?.effect.getKeyframes()[0]?.transform || "");
    return m ? +m[1] : 0;
  };
  // A figure's CSS loops (everything running in el) held while it waits for
  // what's coming out of the furniture: hold() pauses them at `wait` (a share
  // of each loop), wake() plays them on from `go` (once: the hand-over and the
  // show's end may both call it)
  const holdLoops = (el, wait = 0, go = wait) => {
    let held = false;
    const seek = (a, share) => { a.currentTime = a.effect.getTiming().duration * share; };
    return {
      hold: () => { held = true; cssLoops(el).forEach((a) => { a.pause(); seek(a, wait); }); },
      wake: () => {
        if (!held) return;
        held = false;
        cssLoops(el).forEach((a) => { seek(a, go); a.play(); });
      },
    };
  };

  // The shelf's points (places() at the tile's height `lift`) in a figure's
  // host's frame: its top-left corner and set-back (its translate's z), from
  // the figure's frame (whose origin is the figure's middle)
  const hostFrame = (ctx, host, lift) => {
    const { icon } = ctx;
    const p = ctx.places(lift);
    const pop = icon.closest(".shelf-pop");
    const a = offsetIn(host, pop);
    const b = offsetIn(icon, pop);
    const origin = [a.x - b.x - icon.offsetWidth / 2, a.y - b.y - icon.offsetHeight / 2, tzOf(host)];
    return { p, inHost: (q) => p.vec(q).map((n, k) => n - origin[k]) };
  };

  // The life of a show, whatever comes out (wait -> load -> idle -> leave ->
  // over): it waits ctx.wait, starts, rests once its first animation has
  // finished, and when another entry is picked the figure goes with its tile
  // (.is-returning holds the tile up, as a figure flying home would be, so what
  // goes home keeps to its course) while what came out goes home. kind:
  //   host      the figure's element it's built into
  //   empty(), full()   the figure's waiting state and its undoing (see show())
  //   start(g, frame, lift)  builds what comes out and pushes its animations
  //             onto g.anims (the first one's end is the rest) and its timed
  //             steps onto g.steps; frame: hostFrame()
  //   idle()    holds the rest (the animations are gone by then)
  //   leave(g, was)  sets off home from wherever it is (was: "load" or "idle";
  //             g.halt() drops the animations), returning the animation that
  //             ends there (pushed onto g.anims)
  //   reset()   clears it all away
  const stage = (ctx, kind) => {
    const { item, tile, icon } = ctx;
    const { host } = kind;
    let phase = "wait";
    let timers = [];
    const g = { anims: [], steps: [] };
    const unwait = () => {
      timers.forEach(clearTimeout);
      timers = [];
    };
    g.halt = () => {
      unwait();
      g.anims.forEach((a) => { a.onfinish = null; a.cancel(); });
      g.anims = [];
    };

    // Home: everything goes
    const over = () => {
      if (phase === "over") return;
      const left = phase === "leave";
      phase = "over";
      g.halt();
      kind.reset?.();
      kind.full?.();
      host.classList.remove("is-away");
      if (left) {
        tile.classList.remove("is-returning");
        tile.style.removeProperty("--lift");
        if (!tile.classList.contains("is-selected")) icon.textContent = "";
      }
      ctx.done();
    };

    // Played out: held there (with inline styles, so the animations can go)
    const idle = () => {
      if (phase !== "load") return;
      phase = "idle";
      g.steps.forEach(([, fn]) => fn());
      g.steps = [];
      g.halt();
      kind.idle?.();
      kind.full?.();
    };

    const start = () => {
      phase = "load";
      const lift = px(tile, "--lift-to");
      kind.start(g, hostFrame(ctx, host, lift), lift);
      g.anims[0].onfinish = idle;
      item.classList.add("is-out");
      timers = g.steps.map(([ms, fn]) => setTimeout(fn, ms));
    };

    kind.empty?.();
    if (ctx.wait) timers.push(setTimeout(start, ctx.wait));
    else start();

    return {
      leave() {
        if (phase === "wait") return void over();
        if (phase !== "load" && phase !== "idle") return 0;
        const was = phase;
        phase = "leave";
        unwait();
        g.anims.forEach((a) => { a.onfinish = null; });
        const home = kind.leave(g, was);
        tile.classList.add("is-returning");
        tile.style.setProperty("--lift", `${px(tile, "--lift")}px`);
        host.classList.add("is-away");
        kind.empty?.();
        if (App.reduceMotion() || !home) return void over();
        home.onfinish = over;
        return CLEAR;
      },
      // stop(true): as if played out (the smoke test); stop(false): dropped,
      // what came out straight back in its place
      stop(done) {
        if (!done || phase === "leave") return over();
        if (phase === "wait") { g.halt(); start(); }
        idle();
      },
    };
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
  // and a fade would flatten it), and land() runs as it lands (by default the
  // CSS animations inside loop, pic or whatever runs in step with its loop,
  // start over from 0). (around: see arc())
  const discFlight = (g, { host, pic, target, boxes = [], turn = 0, loop = pic, land, from, to, around = false }) => {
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
    // One smooth flight along it, the size and turn going with it
    const keys = vanish([
      { offset: 0, translate: "0 0 0", rotate: "y 0deg", scale: "1", visibility: "visible" },
      ...glide(f, from, to, (t) => ({ translate: local(way(t)), rotate: `y ${(sway * t).toFixed(1)}deg`, scale: s(1 + (big - 1) * t), visibility: "visible" })),
    ], f, to);
    g.anims.push(disc.animate(keys, { duration: T.total, fill: "forwards" }));
    g.anims.push(pic.animate([
      { offset: 0, scale: "0" },
      { offset: f(to), scale: "0" },
      { offset: f(to) + 0.001, scale: "1" },
      { offset: 1, scale: "1" },
    ], { duration: T.total, fill: "forwards" }));
    g.steps.push([to, () => {
      pic.style.removeProperty("scale");
      if (land) land();
      else cssLoops(loop).forEach((a) => { a.currentTime = 0; });
    }]);
  };

  const show = (ctx, spec) => {
    const { item } = ctx;
    const { host, T } = spec;
    const f = (ms) => ms / T.total;
    let hooks = {};
    let box = null; // the case
    let lid = null;
    let disc = null;
    let at = null; // its stops, as its own translate/rotate/transform/scale

    return stage(ctx, {
      host,
      empty: spec.empty,
      full: spec.full,
      start: (g, { p, inHost }, lift) => {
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
        const half = { hw: (dims.kw * sF) / 2, hh: (dims.kh * sF) / 2 };
        if (spec.clear) spec.clear(C, half);
        else aside(C, half, figureBox(host));
        const kept = { rotate: stored.rotate, transform: stored.transform || "none", scale: stored.scale };
        at = {
          slot: { translate: css(inHost(p.slot)), ...kept },
          out: { translate: css(inHost(p.out)), ...kept },
          // pulled out and raised to that height before it turns to stand, so it
          // doesn't swing into the floor on the way
          up: { translate: css(inHost({ ...p.out, z: rise })), ...kept },
          front: { translate: css(C), rotate: "y 0deg", transform: "none", scale: s3(sF) },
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
          C, sF, inHost, f, box, lid, disc, p, T,
          // (the disc's place in the case is its middle; the case is at C, at sF)
          local: (w) => css(w.map((n, k) => (n - C[k]) / sF)),
        });
        hooks = spec.play(g) || {};
      },
      // The disc is in: the case stays open in front of the furniture
      idle: () => {
        Object.assign(box.style, at.front);
        lid.style.rotate = OPEN;
        disc.style.visibility = "hidden";
        hooks.idle?.();
      },
      // The case shuts and goes back into its place from wherever it is
      leave: (g) => {
        const now = getComputedStyle(box);
        const from = { translate: now.translate, rotate: now.rotate, transform: now.transform, scale: now.scale };
        const lidFrom = getComputedStyle(lid).rotate;
        g.halt();
        ["translate", "rotate", "transform", "scale"].forEach((k) => box.style.removeProperty(k));
        lid.style.removeProperty("rotate");
        disc.style.visibility = "hidden";
        hooks.leave?.();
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
        g.anims.push(going);
        return going;
      },
      reset: () => {
        box?.remove();
        hooks.reset?.();
      },
    });
  };

  // The show for figures that float a disc over their own picture (pic, with
  // the .shelf-disc it hands over to): the case (k.mod, k.stored, k.ahead,
  // k.spine: print the item's spine on the case's) comes out on DISC_T, the
  // figure's disc gone meanwhile (scaled to nothing), and the disc flies in
  // (discFlight()). k also takes empty()/full() for more of the figure's
  // waiting state, play(g) for more of its part (returning the boxes the disc
  // must keep clear of), part(host) (another part of the figure in the way, a
  // box: the disc goes round its front), turn (deg: the frame the figure's
  // disc stands in) and loop (a selector, in the host: what runs in step with
  // the disc's loop). That loop is held at its start while the figure waits:
  // the disc shows again on the animations' clock, but the hand-over step runs
  // on a timer, and a loop left running showed the disc for a frame wherever
  // it had got to (mid-spin, on the score) before it was restarted.
  const DISC_T = {
    total: 1400,
    out: 300, front: 600, // the case: out, then in front of the furniture
    open: [600, 800], // the lid
    disc: [800, 1350], // the disc's flight
  };
  const discShow = (ctx, k) => {
    const { item } = ctx;
    const { host, pic } = k;
    const target = pic?.querySelector(".shelf-disc");
    if (!host || !target) return null;
    // (worked out once a show: the open case's place and the disc's way both
    // keep clear of it)
    let part;
    const other = () => (part === undefined ? (part = k.part?.(host) || null) : part);
    const loops = holdLoops((k.loop && host.querySelector(k.loop)) || pic);
    return show(ctx, {
      host,
      html: caseHTML(entryOf(item, pic), k.mod, k.spine ? item.innerHTML : ""),
      T: DISC_T,
      stored: k.stored,
      ahead: k.ahead,
      empty: () => { pic.style.scale = "0"; loops.hold(); k.empty?.(); },
      full: () => { pic.style.removeProperty("scale"); loops.wake(); k.full?.(); },
      clear: (C, half) => aside(C, half, figureBox(host, other())),
      play: (g) => {
        const boxes = k.play?.(g) || [];
        const p = other();
        discFlight(g, {
          host, pic, target, turn: k.turn || 0,
          boxes: p ? [...boxes, p] : boxes, around: !!p,
          land: loops.wake,
          from: DISC_T.disc[0], to: DISC_T.disc[1],
        });
      },
    });
  };

  Object.assign(App.cases, {
    stage, show, discShow, discFlight, arc, glide, vanish, aside, figureBox, boxOf, turnY,
    caseHTML, itemArt, spineHTML, entryOf, standing, lying, swayStart, holdLoops, css, s, s3,
  });
})();
