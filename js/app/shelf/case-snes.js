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
   back out of the slot and goes home the same way, faster. The show's life
   (waiting, resting, going home) is stage() in case-show.js.
   The flying cart (.shelf-snes__fly) is built into the console's box
   (.shelf-snes, positioned, set back on the tile), not its turning part, so it
   moves in the figure's frame; the slot is worked out from the turning part
   held at its sway's start. It's only there while it flies, so the figure is
   its usual self once the cart is in. */
(() => {
  const { esc } = App;
  const { STOW, stage, arc, glide, boxOf, turnY, zOf, entryOf, itemArt, swayStart, holdLoops, css, s3 } = App.cases;
  const { LOOKS } = App.looks;

  // The show's timeline, in ms: lifted out of the tier, out over the stand's
  // front, over to above the slot, down into it (the end: the hand-over)
  const T = { total: 1330, up: 260, ahead: 480, over: 1100 };
  const BACK = 2.2; // going home: the same way backward, this much faster

  const load = (ctx) => {
    const { item, icon } = ctx;
    const host = icon.querySelector(".shelf-snes");
    const turn = host?.querySelector(".shelf-snes__turn");
    const inSlot = host?.querySelector(".shelf-snes__cart");
    const led = host?.querySelector(".shelf-snes__led");
    if (!host || !turn || !inSlot) return null;
    const f = (ms) => ms / T.total;
    // The console waiting for its cart: held still at its sway's start (which
    // the cart's way is aimed at); with it in, its loop starts over
    const loops = holdLoops(host);
    let fly = null;
    let keys = null;
    let liftAt = 0;

    const build = () => {
      host.insertAdjacentHTML("beforeend", `<span class="shelf-snes__fly" aria-hidden="true">${LOOKS.cart.shape(entryOf(item))}</span>`);
      fly = host.lastElementChild;
      fly.style.setProperty("--lift-at", `${liftAt}px`);
    };
    const drop = () => {
      fly?.remove();
      fly = null;
    };

    // Its way, as keyframes for the flying cart in the console's frame
    const plan = ({ p, inHost }) => {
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
      const turned = turnY(W / 2, ang);
      const into = turned([inSlot.offsetLeft + cw / 2, inSlot.offsetTop + ch / 2, zOf(inSlot)]);
      const above = [into[0], into[1] - ch * 0.6, into[2]];

      // What it mustn't fly through: the console's body, turned (its depth is
      // 1.21 x its width), a little bigger all round
      const body = turn.querySelector(".shelf-snes__body");
      const bw = body.offsetWidth;
      const bd = bw * 1.21;
      const pts = [];
      for (const x of [W / 2 - bw / 2, W / 2 + bw / 2]) {
        for (const y of [body.offsetTop, body.offsetTop + body.offsetHeight]) {
          for (const z of [-bd / 2, bd / 2]) pts.push(turned([x, y, z]));
        }
      }
      const grow = (t) => s0 + (1 - s0) * t;
      // (as it turns, its width may face any way: as deep as it's wide)
      const way = arc(inHost(ahead), above, (t) => [(cw / 2) * grow(t), (ch / 2) * grow(t), (cw / 2) * grow(t)], [boxOf(pts, bw * 0.06)], W);

      const at = (q, r, k) => ({ translate: css(q), rotate: `y ${r.toFixed(1)}deg`, scale: s3(k) });
      keys = [
        { offset: 0, ...at(inHost(p.slot), r0, s0), easing: "ease-out" },
        { offset: f(T.up), ...at(inHost(up), r0, s0), easing: "ease-in-out" },
        // out over the front, then one smooth arc over, growing and turning
        ...glide(f, T.ahead, T.over, (t) => at(way(t), r0 + (ang - r0) * t, grow(t))),
      ];
      // ...and down into the slot, with a click at the bottom
      keys[keys.length - 1].easing = "cubic-bezier(0.5, 0, 0.75, 0.6)";
      keys.push({ offset: 1, ...at(into, ang, 1) });
    };
    const fling = () => fly.animate(keys, { duration: T.total, fill: "both" });

    return stage(ctx, {
      host,
      // the slot empty and the light off from the moment it's picked
      empty: () => {
        inSlot.style.visibility = "hidden";
        led?.style.setProperty("visibility", "hidden");
        loops.hold();
      },
      full: () => {
        inSlot.style.removeProperty("visibility");
        led?.style.removeProperty("visibility");
        loops.wake();
      },
      start: (g, frame, lift) => {
        liftAt = lift;
        plan(frame);
        build();
        g.anims.push(fling());
      },
      // The cart is in: the figure's own takes over
      idle: drop,
      // It goes home the way it came, from wherever it is: out of the slot if
      // it was in (played backward, rebuilt and held at its end)
      leave: (g, was) => {
        let anim = g.anims[0];
        if (was === "idle") {
          build();
          anim = fling();
          anim.pause();
          anim.currentTime = T.total;
          g.anims.push(anim);
        }
        anim.updatePlaybackRate(-BACK);
        anim.play();
        return anim;
      },
      reset: drop,
    });
  };

  STOW.snes = {
    // a cart standing face out: its label (the box art, the red strip; the
    // grooves and grip are the item's own background) and, hidden, the title
    item: (e) => `<span class="shelf-case__label">${itemArt(e)}</span><span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load,
  };
})();
