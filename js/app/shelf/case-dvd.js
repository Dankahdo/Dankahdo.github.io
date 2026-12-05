/* shelf/case-dvd.js: the anime floor's DVD shelf (look: "tv" with case:), as
   the STOW entry for "tv" in App.cases. The shelf holds DVD cases, spine out.
   Unlike the volumes on the manga floors, the figure (the CRT on its DVD
   player, shelf/looks.js) stays on its tile: picking an entry plays a show
   with a case instead.
     1. its case is pulled out of the shelf, spine first, and stops just in
        front of it, turned to you at the shelf's scale, while the TV turns to
        face you (its screen on the player's blue NO DISC screen);
     2. the case opens (the lid swings out on the spine to lie flat);
     3. the disc lifts out, rises straight up (behind the TV, if it's behind
        it), crosses over the TV above its rabbit ears, comes down in front of
        the screen, tips flat over the player's drawer, which has slid out, and
        drops onto it, where the drawer's own disc takes over (it's in the TV's
        turning frame, the flying one in the case's); the path stays clear of
        the TV: the disc only comes down once it's in front of it, and the
        drawer reaches far enough that the flat disc's back edge clears the
        TV's front;
     4. the drawer closes (LOADING), the picture comes on and the TV goes back
        to its sway. The case stays open, empty, in front of the shelf for as
        long as the entry is picked;
     5. picking another one (leave()): the TV goes, the case shuts and goes
        back into its place, from wherever it is.
   Each stage is a set of Web Animations, so stop() can cancel or finish them;
   the screen's messages are timed steps.
   The case is built into the TV's box (.shelf-tv, positioned) rather than the
   turning part, so it moves in the TV's frame: places() from case.js gives
   the shelf points in the figure's frame (relative to its middle), which is
   moved to the TV box's top-left corner and its set-back. The tile springing
   up or down under it (picked, locked) would carry it along: the CSS takes
   the tile's rise off it again (--lift-at). Styled in css/shelf-case.css
   (.shelf-dvdcase) and css/shelf-looks.css (drawer, discs, screen). */
(() => {
  const { esc } = App;
  const { STOW, px, offsetIn } = App.cases;
  const { discLabel } = App.looks;

  // The show's timeline, in ms
  const TOTAL = 2750;
  const T = {
    out: 300, front: 650, // the case: pulled out, then to its place in front of the shelf
    open: [650, 950], // the lid
    disc: [950, 1050, 1200, 1350, 1500, 1650, 1750], // out of the case, up, over the TV, down in front, flat, on the deck
    drawer: [1150, 1450, 1800, 2100], // out, then back in
    faced: 700, loading: 1800, picture: 2350, // the TV turned to you; the screen
  };
  const f = (ms) => ms / TOTAL;
  // Putting it away: the lid shuts, then the case goes back in
  const AWAY = 1100;
  const SHUT = 300;

  // The case's markup (its sizes come from the TV's --tw, as it's inside it)
  // (the insert's art shows through the clear sleeve on both sides of the lid,
  // so the case open in front of the shelf still says what it is)
  const art = (e) => (e.image ? `<img src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" />` : "");
  const caseHTML = (e) => `<span class="shelf-dvdcase" aria-hidden="true">
      <span class="shelf-dvdcase__face shelf-dvdcase__back"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__inside"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__spine"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--r"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--t"></span>
      <span class="shelf-dvdcase__face shelf-dvdcase__edge--b"></span>
      <span class="shelf-dvdcase__disc">${discLabel(e)}</span>
      <span class="shelf-dvdcase__lid">
        <span class="shelf-dvdcase__face shelf-dvdcase__cover">${art(e)}</span>
        <span class="shelf-dvdcase__face shelf-dvdcase__lining">${art(e)}</span>
      </span>
    </span>`;

  const css = (v) => v.map((n) => `${n.toFixed(1)}px`).join(" ");

  const load = (ctx) => {
    const { item, tile, icon } = ctx;
    const tv = icon.querySelector(".shelf-tv");
    const turn = tv?.querySelector(".shelf-tv__turn");
    const drawer = tv?.querySelector(".shelf-dvd__drawer");
    const deckDisc = drawer?.querySelector(".shelf-dvd__disc");
    const osd = tv?.querySelector(".shelf-tv__osd");
    if (!tv || !turn || !drawer || !deckDisc || !osd) return null;
    const entry = { title: item.querySelector(".shelf-case__title")?.textContent, image: item.querySelector(".shelf-case__art")?.getAttribute("src") || tv.querySelector(".shelf-tv__screen img")?.getAttribute("src") };

    // wait -> load -> idle (open in front of the shelf) -> leave -> over
    let phase = "wait";
    let anims = [];
    let timers = [];
    let steps = [];
    let sway = null;
    let box = null; // the case
    let lid = null;
    let disc = null;
    let at = null; // its stops, as its own translate/rotate/scale

    const halt = () => {
      timers.forEach(clearTimeout);
      timers = [];
      anims.forEach((a) => { a.onfinish = null; a.cancel(); });
      anims = [];
    };
    const screenOn = () => {
      tv.classList.remove("is-loading");
      osd.textContent = "";
    };

    // The case is home: everything goes
    const over = () => {
      if (phase === "over") return;
      const left = phase === "leave";
      phase = "over";
      halt();
      box?.remove();
      screenOn();
      sway?.play();
      tv.classList.remove("is-away");
      if (left) {
        tile.classList.remove("is-returning");
        tile.style.removeProperty("--lift");
        if (!tile.classList.contains("is-selected")) icon.textContent = "";
      }
      ctx.done();
    };

    // The disc is in: the case stays open in front of the shelf (held with
    // inline styles, so the show's animations can go)
    const idle = () => {
      if (phase !== "load") return;
      phase = "idle";
      steps.forEach(([, fn]) => fn());
      halt();
      sway?.play();
      Object.assign(box.style, at.front);
      lid.style.rotate = "y -178deg";
      disc.style.visibility = "hidden";
      drawer.classList.add("is-full");
    };

    const start = () => {
      phase = "load";
      const lift = px(tile, "--lift-to");
      const p = ctx.places(lift);
      // The TV box's top-left corner and set-back, in the figure's frame (whose
      // origin is the figure's middle), to move the shelf points into its frame
      const pop = icon.closest(".shelf-pop");
      const a = offsetIn(tv, pop);
      const b = offsetIn(icon, pop);
      const back = parseFloat(getComputedStyle(tv).translate.split(" ")[2]) || 0;
      const origin = [a.x - b.x - icon.offsetWidth / 2, a.y - b.y - icon.offsetHeight / 2, back];
      const inTv = (q) => p.vec(q).map((n, k) => n - origin[k]);
      const tw = tv.offsetWidth;
      const th = tv.offsetHeight;
      const front = px(tv, "--dvd-front-z");

      tv.insertAdjacentHTML("beforeend", caseHTML(entry));
      box = tv.lastElementChild;
      box.style.setProperty("--lift-at", `${lift}px`);
      lid = box.querySelector(".shelf-dvdcase__lid");
      disc = box.querySelector(".shelf-dvdcase__disc");
      const kh = box.offsetHeight;
      const kd = box.querySelector(".shelf-dvdcase__spine").offsetWidth;

      // It's the size of its spine in the shelf (an uneven scale, like the
      // volumes on the manga floors: as tall, and as thick), and keeps the
      // shelf's scale in front of it
      const sy = Math.min(1, item.offsetHeight / kh);
      const sz = item.offsetWidth / kd;
      const s = (n) => n.toFixed(3);
      // Spine first: the spine's on its left, so a quarter turn right, less the
      // figure's turn to the camera (the shelf isn't turned)
      const away = `y ${(90 - p.tz).toFixed(1)}deg`;
      // In front of the shelf: a little further out than pulled out, as high
      // as its place
      const ahead = { ...p.slot, y: p.out.y + (p.out.y - p.slot.y) * 0.6 };
      const C = inTv(ahead);
      // ...unless that's in the TV: on the back row the TV stands right in front
      // of the shelf, and the case (with its lid lying open to its left) would
      // stand in it. Then it moves aside, along the TV's front, to the nearer
      // side of it (its frame is turned to the camera, so that's square to you).
      // The TV's box here: the player sticks out at the sides, the rabbit ears
      // go up 3/4 of its height, and its front is about the player's.
      const hw = (box.offsetWidth * sy) / 2;
      const hh = (kh * sy) / 2;
      const gap = tw * 0.06;
      const [L, R] = [-tw * 0.04 - gap, tw * 1.04 + gap];
      const meets = C[0] + hw > L && C[0] - hw * 3 < R
        && C[1] + hh > -th * 0.75 && C[1] - hh < th + tw * 0.16
        && Math.abs(C[2]) < front + gap;
      if (meets) {
        const toLeft = C[0] + hw - L;
        const toRight = R - (C[0] - hw * 3);
        C[0] += toLeft < toRight ? -toLeft : toRight;
      }
      at = {
        slot: { translate: css(inTv(p.slot)), rotate: away, scale: `${s(sy)} ${s(sy)} ${s(sz)}` },
        out: { translate: css(inTv(p.out)), rotate: away, scale: `${s(sy)} ${s(sy)} ${s(sz)}` },
        front: { translate: css(C), rotate: "y 0deg", scale: `${s(sy)} ${s(sy)} ${s(sy)}` },
      };
      anims.push(box.animate([
        { offset: 0, ...at.slot, easing: "ease-out" },
        { offset: f(T.out), ...at.out, easing: "ease-in-out" },
        { offset: f(T.front), ...at.front },
        { offset: 1, ...at.front },
      ], { duration: TOTAL, fill: "forwards" }));
      // The lid swings open on the spine like a book, all the way round to lie
      // flat on the left
      anims.push(lid.animate([
        { offset: 0, rotate: "y 0deg" },
        { offset: f(T.open[0]), rotate: "y 0deg", easing: "ease-out" },
        { offset: f(T.open[1]), rotate: "y -178deg" },
        { offset: 1, rotate: "y -178deg" },
      ], { duration: TOTAL, fill: "forwards" }));
      // The drawer slides out far enough that the flat disc on it is clear of the
      // TV's front (just behind the player's), and back in
      const reach = deckDisc.offsetTop + deckDisc.offsetHeight + tw * 0.09;
      anims.push(drawer.animate([
        { offset: 0, translate: "0 0 0" },
        { offset: f(T.drawer[0]), translate: "0 0 0", easing: "ease-in-out" },
        { offset: f(T.drawer[1]), translate: `0 0 ${reach.toFixed(1)}px` },
        { offset: f(T.drawer[2]), translate: `0 0 ${reach.toFixed(1)}px`, easing: "ease-in-out" },
        { offset: f(T.drawer[3]), translate: "0 0 0" },
        { offset: 1, translate: "0 0 0" },
      ], { duration: TOTAL, fill: "forwards" }));
      // The disc's way, in the TV's frame: every leg is a straight line, so it's
      // enough that each stop is clear of the TV and the leg between them too.
      // Up from the case to above the rabbit ears (they reach 3/4 of the TV's
      // height above it), across, down in front of the screen, tipping flat
      // only once it's out in front, over where the deck's own disc lies.
      const r = tw * 0.15; // its radius (the deck's disc is 0.3 x --tw)
      const x = drawer.offsetLeft + drawer.offsetWidth / 2;
      const deckY = drawer.offsetTop;
      const deckZ = front + reach - (deckDisc.offsetTop + deckDisc.offsetHeight / 2);
      const top = Math.min(C[1], -(th * 0.75 + r + tw * 0.12));
      const W = [
        C,
        [C[0], C[1], C[2] + tw * 0.15],
        [C[0], top, C[2] + tw * 0.15],
        [x, top, front + tw * 0.25],
        [x, th * 0.35, front + tw * 0.45],
        [x, deckY - tw * 0.12, deckZ],
        [x, deckY - 1, deckZ],
      ];
      // (as the disc's own translate in the case, which is at C at the shelf's
      // scale; it grows back to full size on its way up)
      const local = (w) => css(w.map((n, k) => (n - C[k]) / sy));
      const big = s(1 / sy);
      const D = T.disc;
      anims.push(disc.animate([
        { offset: 0, translate: "0 0 0", rotate: "x 0deg", scale: "1", visibility: "visible" },
        { offset: f(D[0]), translate: local(W[0]), rotate: "x 0deg", scale: "1", easing: "ease-out" },
        { offset: f(D[1]), translate: local(W[1]), rotate: "x 0deg", scale: "1", easing: "ease-in-out" },
        { offset: f(D[2]), translate: local(W[2]), rotate: "x 0deg", scale: big, easing: "ease-in-out" },
        { offset: f(D[3]), translate: local(W[3]), rotate: "x 0deg", scale: big, easing: "ease-in-out" },
        { offset: f(D[4]), translate: local(W[4]), rotate: "x 0deg", scale: big, easing: "ease-in-out" },
        { offset: f(D[5]), translate: local(W[5]), rotate: "x 90deg", scale: big, easing: "ease-in" },
        { offset: f(D[6]), translate: local(W[6]), rotate: "x 90deg", scale: big, visibility: "visible" },
        { offset: f(D[6]) + 0.001, translate: local(W[6]), rotate: "x 90deg", scale: big, visibility: "hidden" },
        { offset: 1, translate: local(W[6]), rotate: "x 90deg", scale: big, visibility: "hidden" },
      ], { duration: TOTAL, fill: "forwards" }));
      anims.push(deckDisc.animate([
        { offset: 0, visibility: "hidden" },
        { offset: f(D[6]), visibility: "hidden" },
        { offset: f(D[6]) + 0.001, visibility: "visible" },
        { offset: 1, visibility: "visible" },
      ], { duration: TOTAL, fill: "forwards" }));
      // The TV turns to face you while it loads, its sway held, and turns back to
      // where the sway starts (so it picks up from there without a jump)
      sway = turn.getAnimations().find((x) => x instanceof CSSAnimation);
      const swayFrom = sway?.effect.getKeyframes()[0]?.transform || "none";
      sway?.pause();
      if (sway) sway.currentTime = 0;
      anims.push(turn.animate([
        { offset: 0, transform: swayFrom, easing: "ease-in-out" },
        { offset: f(T.faced), transform: "rotateY(0deg)" },
        { offset: f(T.picture), transform: "rotateY(0deg)", easing: "ease-in-out" },
        { offset: 1, transform: swayFrom },
      ], { duration: TOTAL }));
      anims[0].onfinish = idle;

      // The screen
      drawer.classList.remove("is-full");
      tv.classList.add("is-loading");
      osd.textContent = "NO DISC";
      item.classList.add("is-out");
      steps = [
        [T.loading, () => { osd.textContent = "LOADING"; }],
        [T.picture, screenOn],
      ];
      timers = steps.map(([ms, fn]) => setTimeout(fn, ms));
    };

    if (ctx.wait) timers.push(setTimeout(start, ctx.wait));
    else start();

    return {
      // Another entry was picked: the TV goes with its tile, the case shuts and
      // goes back into its place from wherever it is (its tile is held up,
      // .is-returning, as its figure would be, so the case keeps to its course)
      leave() {
        if (phase === "wait") return over();
        if (phase !== "load" && phase !== "idle") return;
        const now = getComputedStyle(box);
        const from = { translate: now.translate, rotate: now.rotate, scale: now.scale };
        const lidFrom = getComputedStyle(lid).rotate;
        halt();
        ["translate", "rotate", "scale"].forEach((k) => box.style.removeProperty(k));
        lid.style.removeProperty("rotate");
        phase = "leave";
        screenOn();
        sway?.play();
        disc.style.visibility = "hidden";
        drawer.classList.remove("is-full");
        tile.classList.add("is-returning");
        tile.style.setProperty("--lift", `${px(tile, "--lift")}px`);
        tv.classList.add("is-away");
        if (App.reduceMotion()) return over();
        const k = SHUT / AWAY;
        anims.push(lid.animate([
          { offset: 0, rotate: lidFrom, easing: "ease-in" },
          { offset: k, rotate: "y 0deg" },
          { offset: 1, rotate: "y 0deg" },
        ], { duration: AWAY, fill: "forwards" }));
        const going = box.animate([
          { offset: 0, ...from },
          { offset: k, ...from, easing: "ease-in-out" },
          { offset: 0.7, ...at.out, easing: "ease-out" },
          { offset: 1, ...at.slot },
        ], { duration: AWAY, fill: "forwards" });
        going.onfinish = over;
        anims.push(going);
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

  STOW.tv = {
    // a DVD case's spine: black plastic round the insert's strip, the title down it
    item: (e) => (e.image
      ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />`
      : "") + `<span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load,
  };
})();
