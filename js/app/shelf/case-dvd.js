/* shelf/case-dvd.js: the anime floor's DVD shelf (look: "tv" with case:), as
   the STOW entry for "tv" in App.cases. The shelf holds DVD cases, spine out.
   Unlike the volumes on the manga floors, the figure (the CRT on its DVD
   player, shelf/looks.js) stays on its tile: picking an entry plays a show
   with a case instead (the case's part is case-show.js):
     1. its case is pulled out of the shelf, spine first, and stops just in
        front of it, turned to you at the shelf's scale, while the TV turns to
        face you (its screen on the player's blue NO DISC screen);
     2. the case opens;
     3. the disc flies out of the case in one arc (arc() in case-show.js), just
        high enough to stay clear of the TV, its rabbit ears and the player,
        tipping flat over its last stretch, and lands on the player's drawer,
        which has slid out, where the drawer's own disc takes over (it's in the
        TV's turning frame, the flying one in the case's); the drawer reaches
        far enough that the flat disc's back edge clears the TV's front;
     4. the drawer closes (LOADING), the picture comes on and the TV goes back
        to its sway. The case stays open, empty, in front of the shelf for as
        long as the entry is picked;
     5. picking another one: the TV goes, the case shuts and goes home.
   The case is built into the TV's box (.shelf-tv, positioned) rather than the
   turning part, so it moves in the TV's frame. Styled in css/shelf-case.css
   (.shelf-dvdcase) and css/shelf-looks.css (drawer, discs, screen). */
(() => {
  const { esc } = App;
  const { STOW, px, show, aside, arc, caseHTML, entryOf } = App.cases;

  // The show's timeline, in ms
  const T = {
    total: 2450,
    out: 300, front: 600, // the case: pulled out, then to its place in front of the shelf
    open: [600, 850], // the lid
    disc: [850, 1450], // the disc's flight, out of the case onto the deck
    drawer: [900, 1200, 1550, 1850], // out, then back in
    faced: 650, loading: 1550, picture: 2050, // the TV turned to you; the screen
  };

  const load = (ctx) => {
    const { item, icon } = ctx;
    const tv = icon.querySelector(".shelf-tv");
    const turn = tv?.querySelector(".shelf-tv__turn");
    const drawer = tv?.querySelector(".shelf-dvd__drawer");
    const deckDisc = drawer?.querySelector(".shelf-dvd__disc");
    const osd = tv?.querySelector(".shelf-tv__osd");
    if (!tv || !turn || !drawer || !deckDisc || !osd) return null;
    let sway = null;
    // (the TV's front: the player's front is a little behind it)
    const front0 = () => px(tv, "--dvd-front-z") + tv.offsetWidth * 0.03;
    const screenOn = () => {
      tv.classList.remove("is-loading");
      osd.textContent = "";
    };

    return show(ctx, {
      // the player's blue NO DISC screen from the moment it's picked (the
      // picture comes on once the disc is in)
      empty: () => {
        drawer.classList.remove("is-full");
        tv.classList.add("is-loading");
        osd.textContent = "NO DISC";
      },
      full: () => screenOn(),
      host: tv,
      html: caseHTML(entryOf(item, tv.querySelector(".shelf-tv__screen")), "dvd"),
      T,
      // Stood spine out (the spine's on its left: a quarter turn right, less the
      // figure's turn to the camera, as the shelf isn't turned), the size of its
      // spine there (an uneven scale, like the volumes on the manga floors: as
      // tall, and as thick)
      stored: ({ kh, kd, iw, ih }, p) => {
        const sy = Math.min(1, ih / kh);
        return { rotate: `y ${(90 - p.tz).toFixed(1)}deg`, scale: `${sy.toFixed(3)} ${sy.toFixed(3)} ${(iw / kd).toFixed(3)}`, front: sy };
      },
      // On the back row the TV stands right in front of the shelf: its box here
      // (the player sticks out at the sides, the rabbit ears go up 3/4 of its
      // height, its front is about the player's)
      clear: (C, half) => {
        const tw = tv.offsetWidth;
        const gap = tw * 0.06;
        aside(C, half, { l: -tw * 0.04 - gap, r: tw * 1.04 + gap, t: -tv.offsetHeight * 0.75, b: tv.offsetHeight + tw * 0.16, z: px(tv, "--dvd-front-z") + gap });
      },
      play: (g) => {
        const { f, C, local, s, disc } = g;
        const td2 = front0(); // the TV's front
        const tw = tv.offsetWidth;
        const th = tv.offsetHeight;
        const front = px(tv, "--dvd-front-z");
        // The drawer slides out far enough that the flat disc on it is clear of
        // the TV's front (just behind the player's), and back in
        const reach = deckDisc.offsetTop + deckDisc.offsetHeight + tw * 0.09;
        g.anims.push(drawer.animate([
          { offset: 0, translate: "0 0 0" },
          { offset: f(T.drawer[0]), translate: "0 0 0", easing: "ease-in-out" },
          { offset: f(T.drawer[1]), translate: `0 0 ${reach.toFixed(1)}px` },
          { offset: f(T.drawer[2]), translate: `0 0 ${reach.toFixed(1)}px`, easing: "ease-in-out" },
          { offset: f(T.drawer[3]), translate: "0 0 0" },
          { offset: 1, translate: "0 0 0" },
        ], { duration: T.total, fill: "forwards" }));
        // The disc's way, in the TV's frame: one arc from the case to lying on
        // the deck, over where the deck's own disc lies, clear of what's in the
        // way: the TV with the player under it (wider than it), and the rabbit
        // ears (up 3/4 of the TV's height, a little behind its middle). It grows
        // to full size (the deck's disc is 0.3 x --tw) as it goes and tips flat
        // over the last stretch (from TIP on), so while upright it's as tall as
        // it's wide and no deeper, and flat it's as deep as it's wide; the
        // drawer reaches far enough that, flat on the deck, its back edge is
        // clear of the TV's front.
        const x = drawer.offsetLeft + drawer.offsetWidth / 2;
        const deckY = drawer.offsetTop;
        const deckZ = front + reach - (deckDisc.offsetTop + deckDisc.offsetHeight / 2);
        const big = 1 / g.sF;
        const r0 = (disc.offsetWidth * g.sF) / 2;
        const TIP = 0.55;
        const tilt = (t) => { const u = Math.max(0, (t - TIP) / (1 - TIP)); return u * u * (3 - 2 * u); };
        const half = (t) => {
          const r = r0 * (1 + (big - 1) * Math.min(1, t / TIP));
          const a = (tilt(t) * Math.PI) / 2;
          return [r, r * Math.cos(a), r * Math.sin(a)];
        };
        const gap = tw * 0.03;
        const boxes = [
          { l: -tw * 0.04 - gap, r: tw * 1.04 + gap, t: -gap, b: th + tw * 0.16, z0: -td2 - gap, z1: td2 + gap },
          { l: tw * 0.05, r: tw * 0.95, t: -th * 0.75 - gap, b: 0, z0: -td2 * 0.6, z1: td2 * 0.3 },
        ];
        const way = arc(C, [x, deckY - 1, deckZ], half, boxes, tw);
        // One smooth flight along it: keyframes along the arc, eased as a whole
        // (smoothstep), the size and the tip going with it
        const [D0, LAND] = T.disc;
        const N = 12;
        const keys = [{ offset: 0, translate: "0 0 0", rotate: "x 0deg", scale: "1", visibility: "visible" }];
        for (let k = 0; k <= N; k++) {
          const u = k / N;
          const t = u * u * (3 - 2 * u);
          keys.push({
            offset: f(D0 + (LAND - D0) * u), translate: local(way(t)), rotate: `x ${(90 * tilt(t)).toFixed(1)}deg`,
            scale: s(1 + (big - 1) * Math.min(1, t / TIP)), visibility: "visible",
          });
        }
        const end = keys[keys.length - 1];
        keys.push({ ...end, offset: f(LAND) + 0.001, visibility: "hidden" }, { ...end, offset: 1, visibility: "hidden" });
        g.anims.push(disc.animate(keys, { duration: T.total, fill: "forwards" }));
        g.anims.push(deckDisc.animate([
          { offset: 0, visibility: "hidden" },
          { offset: f(LAND), visibility: "hidden" },
          { offset: f(LAND) + 0.001, visibility: "visible" },
          { offset: 1, visibility: "visible" },
        ], { duration: T.total, fill: "forwards" }));
        // The TV turns to face you while it loads, its sway held, and turns back
        // to where the sway starts (so it picks up from there without a jump)
        sway = turn.getAnimations().find((x) => x instanceof CSSAnimation);
        const swayFrom = sway?.effect.getKeyframes()[0]?.transform || "none";
        sway?.pause();
        if (sway) sway.currentTime = 0;
        g.anims.push(turn.animate([
          { offset: 0, transform: swayFrom, easing: "ease-in-out" },
          { offset: f(T.faced), transform: "rotateY(0deg)" },
          { offset: f(T.picture), transform: "rotateY(0deg)", easing: "ease-in-out" },
          { offset: 1, transform: swayFrom },
        ], { duration: T.total }));

        // The screen (NO DISC since it was picked: empty())
        g.steps.push(
          [T.loading, () => { osd.textContent = "LOADING"; }],
          [T.picture, screenOn],
        );
        const rest = () => { screenOn(); sway?.play(); };
        return {
          idle: () => { sway?.play(); drawer.classList.add("is-full"); },
          leave: () => { rest(); drawer.classList.remove("is-full"); },
          reset: rest,
        };
      },
    });
  };

  STOW.tv = {
    // a DVD case's spine: black plastic round the insert's strip, the title down it
    item: (e) => (e.image
      ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />`
      : "") + `<span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load,
  };
})();
