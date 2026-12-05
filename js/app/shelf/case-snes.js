/* shelf/case-snes.js: the SNES floor's cartridge stand (look: "snes" with
   case: "stand"), as the STOW entry for "snes" in App.cases. The stand holds
   the carts standing face out in stepped tiers (css/shelf-case.css). The
   figure (the cart in an SNES, shelf/looks.js) stays on its tile; picking an
   entry plays a show with its cart instead of flying the figure:
     1. the console waits with its slot empty, its power light off and its
        sway held at its start;
     2. the cart is lifted straight up out of its tier, carried out over the
        front of the stand, and flies over to the console in one arc (arc()
        in case-show.js, clear of the console), growing to the console's
        scale and turning to the console's angle;
     3. it drops into the slot, where the figure's own cart takes over: the
        light comes on and the figure's loop (sway, pulls) starts over.
   Picking another entry: the console goes with its tile, and the cart comes
   back out of the slot and goes home the same way, faster.
   The flying cart (.shelf-snes__fly) is built into the console's box
   (.shelf-snes, positioned, set back on the tile), not its turning part, so it
   moves in the figure's frame; the slot is worked out from the turning part
   held at its sway's start. It's only there while it flies, so the figure is
   its usual self once the cart is in. */
(() => {
  const { esc } = App;
  const { STOW, px, arc, entryOf, offsetIn } = App.cases;
  const { LOOKS } = App.looks;

  // The show's timeline, in ms: lifted out of the tier, out over the stand's
  // front, over to above the slot, down into it (the end: the hand-over)
  const T = { total: 1330, up: 260, ahead: 480, over: 1100 };
  const BACK = 2.2; // going home: the same way backward, this much faster
  const CLEAR = 200; // how long the next cart holds back meanwhile

  const css = (v) => v.map((n) => `${n.toFixed(1)}px`).join(" ");
  const s3 = (n) => `${n.toFixed(3)} ${n.toFixed(3)} ${n.toFixed(3)}`;
  // Where an element's CSS sway starts (deg, its first rotateY keyframe)
  const swayStart = (el) => {
    const a = el.getAnimations().find((x) => x instanceof CSSAnimation);
    const m = /rotateY\((-?[\d.]+)deg\)/.exec(a?.effect.getKeyframes()[0]?.transform || "");
    return m ? +m[1] : 0;
  };

  const load = (ctx) => {
    const { item, tile, icon } = ctx;
    const host = icon.querySelector(".shelf-snes");
    const turn = host?.querySelector(".shelf-snes__turn");
    const inSlot = host?.querySelector(".shelf-snes__cart");
    const led = host?.querySelector(".shelf-snes__led");
    if (!host || !turn || !inSlot) return null;
    const f = (ms) => ms / T.total;

    // wait -> load -> idle (the cart in the console) -> leave -> over
    let phase = "wait";
    let timers = [];
    let fly = null;
    let anim = null;
    let keys = null;
    let liftAt = 0;

    const loops = () => host.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);
    // The console waiting for its cart: slot empty, light off, held still at
    // its sway's start (which the cart's way is aimed at)
    const empty = () => {
      inSlot.style.visibility = "hidden";
      led?.style.setProperty("visibility", "hidden");
      loops().forEach((a) => { a.pause(); a.currentTime = 0; });
    };
    // ...and with it in: its loop starts over
    const full = () => {
      inSlot.style.removeProperty("visibility");
      led?.style.removeProperty("visibility");
      loops().forEach((a) => { a.currentTime = 0; a.play(); });
    };

    const build = () => {
      host.insertAdjacentHTML("beforeend", `<span class="shelf-snes__fly" aria-hidden="true">${LOOKS.cart.shape(entryOf(item))}</span>`);
      fly = host.lastElementChild;
      fly.style.setProperty("--lift-at", `${liftAt}px`);
    };
    const drop = () => {
      timers.forEach(clearTimeout);
      timers = [];
      if (anim) { anim.onfinish = null; anim.cancel(); anim = null; }
      fly?.remove();
      fly = null;
    };

    // The cart is home: everything goes
    const over = () => {
      if (phase === "over") return;
      const left = phase === "leave";
      phase = "over";
      drop();
      full();
      host.classList.remove("is-away");
      if (left) {
        tile.classList.remove("is-returning");
        tile.style.removeProperty("--lift");
        if (!tile.classList.contains("is-selected")) icon.textContent = "";
      }
      ctx.done();
    };

    // The cart is in: the figure's own takes over
    const idle = () => {
      if (phase !== "load") return;
      phase = "idle";
      drop();
      full();
    };

    // Its way, as keyframes for the flying cart in the console's frame
    const plan = () => {
      liftAt = px(tile, "--lift-to");
      const p = ctx.places(liftAt);
      // The console's top-left corner and set-back in the figure's frame (whose
      // origin is the figure's middle), to move the floor's points into it
      const pop = icon.closest(".shelf-pop");
      const a = offsetIn(host, pop);
      const b = offsetIn(icon, pop);
      const back = parseFloat(getComputedStyle(host).translate.split(" ")[2]) || 0;
      const origin = [a.x - b.x - icon.offsetWidth / 2, a.y - b.y - icon.offsetHeight / 2, back];
      const inHost = (q) => p.vec(q).map((n, k) => n - origin[k]);

      // At the stand: its size there (it's drawn in proportion), face out
      // (the stand isn't turned to the camera, the figure's frame is)
      const cw = inSlot.offsetWidth;
      const ch = inSlot.offsetHeight;
      const s0 = item.offsetWidth / cw;
      const r0 = -p.tz;
      // lifted clear of its tier's lip (the tiers above stand behind it, the
      // ones below are lower), then out past the stand's front at that height
      const up = { ...p.slot, z: p.slot.z + item.offsetHeight * 0.8 };
      const ahead = { ...p.out, z: up.z };

      // The slot, in the console's frame: the cart's place in the turning part
      // (its middle, and its depth: translateZ), turned by the sway's start
      // round the box's middle (the turning part fills the box)
      const W = host.offsetWidth;
      const ang = swayStart(turn);
      const ar = (ang * Math.PI) / 180;
      const [co, si] = [Math.cos(ar), Math.sin(ar)];
      const st = getComputedStyle(inSlot).transform;
      const sz = st && st !== "none" ? new DOMMatrix(st).m43 : 0;
      const cx = inSlot.offsetLeft + cw / 2 - W / 2;
      const into = [W / 2 + cx * co + sz * si, inSlot.offsetTop + ch / 2, -cx * si + sz * co];
      const above = [into[0], into[1] - ch * 0.6, into[2]];

      // What it mustn't fly through: the console's body, turned (its depth is
      // 1.21 x its width), a little bigger all round
      const body = turn.querySelector(".shelf-snes__body");
      const bw = body.offsetWidth;
      const bd = bw * 1.21;
      const pad = bw * 0.06;
      const hx = (bw / 2) * Math.abs(co) + (bd / 2) * Math.abs(si) + pad;
      const hz = (bw / 2) * Math.abs(si) + (bd / 2) * Math.abs(co) + pad;
      const boxes = [{ l: W / 2 - hx, r: W / 2 + hx, t: body.offsetTop - pad, b: body.offsetTop + body.offsetHeight, z0: -hz, z1: hz }];
      const grow = (t) => s0 + (1 - s0) * t;
      // (as it turns, its width may face any way: as deep as it's wide)
      const way = arc(inHost(ahead), above, (t) => [(cw / 2) * grow(t), (ch / 2) * grow(t), (cw / 2) * grow(t)], boxes, W);

      const at = (q, r, s) => ({ translate: css(q), rotate: `y ${r.toFixed(1)}deg`, scale: s3(s) });
      keys = [
        { offset: 0, ...at(inHost(p.slot), r0, s0), easing: "ease-out" },
        { offset: f(T.up), ...at(inHost(up), r0, s0), easing: "ease-in-out" },
        { offset: f(T.ahead), ...at(inHost(ahead), r0, s0) },
      ];
      // one smooth arc over (smoothstep), growing and turning as it goes
      const N = 10;
      for (let k = 1; k <= N; k++) {
        const u = k / N;
        const t = u * u * (3 - 2 * u);
        keys.push({ offset: f(T.ahead + (T.over - T.ahead) * u), ...at(way(t), r0 + (ang - r0) * t, grow(t)) });
      }
      // ...and down into the slot, with a click at the bottom
      keys[keys.length - 1].easing = "cubic-bezier(0.5, 0, 0.75, 0.6)";
      keys.push({ offset: 1, ...at(into, ang, 1) });
    };

    const start = () => {
      phase = "load";
      plan();
      build();
      anim = fly.animate(keys, { duration: T.total, fill: "both" });
      item.classList.add("is-out");
      anim.onfinish = idle;
    };

    empty();
    if (ctx.wait) timers.push(setTimeout(start, ctx.wait));
    else start();

    return {
      // Another entry was picked: the console goes with its tile (held up, as
      // the other floors' figures are), and the cart goes home the way it came,
      // from wherever it is: out of the slot if it was in
      leave() {
        if (phase === "wait") return void over();
        if (phase !== "load" && phase !== "idle") return 0;
        if (phase === "idle") {
          build();
          anim = fly.animate(keys, { duration: T.total, fill: "both" });
          // (held at its end, paused, so no finish event comes of it)
          anim.pause();
          anim.currentTime = T.total;
        }
        anim.onfinish = null;
        phase = "leave";
        tile.classList.add("is-returning");
        tile.style.setProperty("--lift", `${px(tile, "--lift")}px`);
        host.classList.add("is-away");
        if (App.reduceMotion()) return void over();
        anim.updatePlaybackRate(-BACK);
        anim.play();
        anim.onfinish = over;
        return CLEAR;
      },
      // stop(true): as if played out (the smoke test); stop(false): dropped,
      // the cart straight back in the stand
      stop(done) {
        if (!done || phase === "leave") return over();
        if (phase === "wait") { timers.forEach(clearTimeout); timers = []; start(); }
        idle();
      },
    };
  };

  STOW.snes = {
    // a cart standing face out: its label (the box art, the red strip; the
    // grooves and grip are the item's own background) and, hidden, the title
    item: (e) => `<span class="shelf-case__label">${e.image
      ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />`
      : ""}</span><span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load,
  };
})();
