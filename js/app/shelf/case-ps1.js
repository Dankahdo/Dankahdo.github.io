/* shelf/case-ps1.js: the PlayStation floors' furniture, as the STOW entries
   for "ps1" and "ps2" in App.cases. One show for both, as their figures are
   the same set-up (a disc floating over the console, shelf/looks.js):
     - PS1 (look: "ps1" with case: "rack"): the rack holds the games' jewel
       cases lying in a stack, spines out, like a stack of real ones;
     - PS2 (look: "ps2" with case: "wood"): the bookcase holds their black DVD-
       size keep cases standing, spines out, like the anime floor's DVDs.
   The figure stays on its tile and keeps its own loop; picking an entry plays
   a show with its case (the case's part is case-show.js):
     1. its case comes out (the jewel case slides out of the stack lying flat,
        then stands up; the PS2 case is pulled out spine first) and stands in
        front of the furniture, turned to you at its scale, and opens, while
        the disc over the console is gone; the console's lid shuts as the
        entry is picked;
     2. the disc flies out of the case in one arc, the lid swinging open
        meanwhile (open well before the disc comes near, fully by the time it
        lands), in one arc just high enough to clear the
        console and its open lid (arc() in case-show.js), and lands from above and in front
        where the floating disc hovers, turning to where its sway starts,
        growing to its size on the way;
     3. it hands over to the figure's own disc, whose loop (sway, then into the
        drive and out again) starts over from the beginning, so it carries on
        from there. The case stays open, empty, in front of the rack for as long
        as the entry is picked; picking another one, the console goes and the
        case shuts and goes back.
   The case is built into the figure's box (.shelf-ps1, positioned and set back
   on the tile; the PS2 slim is the same box with .shelf-ps1--slim). Styled in
   css/shelf-case.css (.shelf-dvdcase--jewel, --ps2, the rack). */
(() => {
  const { esc } = App;
  const { STOW, show, aside, arc, caseHTML, entryOf, offsetIn } = App.cases;

  // The show's timeline, in ms
  const T = {
    total: 1400,
    out: 300, front: 600, // the case: slid out, then up in front of the rack
    open: [600, 800], // the lid
    disc: [800, 1350], // the disc's flight
  };


  // kind: { mod (the case's look), stored (its pose in the furniture), ahead?,
  // spine? (print the item's spine on the case's) }
  const playstation = (kind) => (ctx) => {
    const { item, icon } = ctx;
    const host = icon.querySelector(".shelf-ps1");
    const pic = host?.querySelector(".shelf-ps1__pic");
    const target = pic?.querySelector(".shelf-disc");
    const lid = host?.querySelector(".shelf-ps1__lid");
    if (!host || !target || !lid) return null;
    // The lid shut, as it is before a disc goes in (a degree up, so it doesn't
    // fight the drive under it for the same plane), and open (shelf-looks.css)
    const SHUT = "rotateX(1deg)";
    const OPEN = "rotateX(100deg)";

    return show(ctx, {
      // the figure's disc is gone until its own comes (scaled to nothing: see
      // below), from the moment it's picked
      empty: () => { pic.style.scale = "0"; lid.style.transform = SHUT; },
      full: () => { pic.style.removeProperty("scale"); lid.style.removeProperty("transform"); },
      host,
      html: caseHTML(entryOf(item, pic), kind.mod, kind.spine ? item.innerHTML : ""),
      T,
      stored: kind.stored,
      ahead: kind.ahead,
      // On the back row the console stands right in front of the furniture: its box
      // here (the disc over it, the console about as deep as it is wide)
      clear: (C, half) => {
        const w = host.offsetWidth;
        const gap = w * 0.06;
        aside(C, half, { l: -gap, r: w + gap, t: -gap, b: host.offsetHeight, z: w * 0.4 + gap });
      },
      play: (g) => {
        const { f, C, local, s, disc, css } = g;
        // Where the figure's disc hovers at the start of its loop (its sway at
        // its start, nothing else moved yet), in the host's frame, and its size
        const o = offsetIn(target, host);
        const dd = target.offsetWidth;
        const at = [o.x + dd / 2, o.y + target.offsetHeight / 2, 0];
        const fd = disc.offsetWidth || dd;
        const big = dd / fd / g.sF; // its scale in the case once it's full size
        // What it must not touch: the console's body, and its lid standing open
        // (hinged at its back edge, leaning back past upright: 100deg), each a
        // little bigger all round for the console's turn on the tile. The lid's
        // place is read off it, as the PS1's (the drive's size, in the middle)
        // and the slim's (the right part of the top) differ; the top's local y
        // runs from the back (-xd/2) to the front. The slim is also moved back
        // a little (translate z).
        const con = host.querySelector(".shelf-ps1__console");
        const cp = offsetIn(con, host);
        const xw = con.offsetWidth;
        const xd = xw * (parseFloat(getComputedStyle(host).getPropertyValue("--x-deep")) || 0.7);
        const cz = parseFloat(getComputedStyle(con).translate.split(" ")[2]) || 0;
        const pad = xw * 0.15;
        const ll = cp.x + lid.offsetLeft;
        const lr = ll + lid.offsetWidth;
        const lh = lid.offsetHeight; // its depth lying shut, its height open
        const hz = cz - xd / 2 + lid.offsetTop; // its hinge
        const lean = lh * 0.18; // how far back of the hinge it leans
        // The lid opens from when the case does to 60% of the disc's flight
        // (eased), so it's well up by the time the disc comes near; while it's
        // still low (under ~70deg, about 2/3 of its swing in time), it sweeps
        // the space over the front of the top, which the disc mustn't be in
        // then (t: the arc's own measure, the flight's eased time)
        const [D0, LAND] = T.disc;
        const lidTo = D0 + (LAND - D0) * 0.6;
        const lowUntil = Math.min(1, Math.max(0, (T.open[0] + (lidTo - T.open[0]) * 0.66 - D0) / (LAND - D0)));
        g.anims.push(lid.animate([
          { offset: 0, transform: SHUT },
          { offset: f(T.open[0]), transform: SHUT, easing: "ease-in-out" },
          { offset: f(lidTo), transform: OPEN },
          { offset: 1, transform: OPEN },
        ], { duration: T.total, fill: "forwards" }));
        const boxes = [
          { l: ll - pad, r: lr + pad, t: cp.y - lh - pad, b: cp.y, z0: hz - lean - pad, z1: hz + lh + pad,
            until: lowUntil * lowUntil * (3 - 2 * lowUntil) },
          { l: cp.x - pad, r: cp.x + xw + pad, t: cp.y, b: cp.y + con.offsetHeight, z0: cz - xd / 2 - pad, z1: cz + xd / 2 + pad },
          { l: ll - pad, r: lr + pad, t: cp.y - lh, b: cp.y, z0: hz - lean - pad, z1: hz + pad },
        ];
        // (its radius grows with it, from its size in the case at the rack's scale)
        const r0 = (fd * g.sF) / 2;
        // (a circle facing you: no depth)
        const way = arc(C, at, (t) => { const r = r0 * (1 + (big - 1) * t); return [r, r, 0]; }, boxes, dd);
        const sway = getComputedStyle(target.querySelector(".shelf-disc__spin") || target).animationName === "none" ? 0 : -24;
        // One smooth flight along it: keyframes along the arc, eased as a whole
        // (smoothstep), the size and turn going with it
        const N = 10;
        const keys = [{ offset: 0, translate: "0 0 0", rotate: "y 0deg", scale: "1", visibility: "visible" }];
        for (let k = 0; k <= N; k++) {
          const u = k / N;
          const t = u * u * (3 - 2 * u);
          keys.push({ offset: f(D0 + (LAND - D0) * u), translate: local(way(t)), rotate: `y ${(sway * t).toFixed(1)}deg`, scale: s(1 + (big - 1) * t), visibility: "visible" });
        }
        const end = keys[keys.length - 1];
        keys.push({ ...end, offset: f(LAND) + 0.001, visibility: "hidden" }, { ...end, offset: 1, visibility: "hidden" });
        g.anims.push(disc.animate(keys, { duration: T.total, fill: "forwards" }));
        // The figure's disc (and its score swap) is gone until it lands: scaled
        // to nothing, as visibility can't hide it (the swap's own flicker sets it)
        // and a fade would flatten it
        g.anims.push(pic.animate([
          { offset: 0, scale: "0" },
          { offset: f(LAND), scale: "0" },
          { offset: f(LAND) + 0.001, scale: "1" },
          { offset: 1, scale: "1" },
        ], { duration: T.total, fill: "forwards" }));
        // ...and its loop starts over as it lands, from the pose it landed in
        g.steps.push([LAND, () => {
          pic.style.removeProperty("scale");
          pic.getAnimations({ subtree: true }).forEach((a) => {
            if (a instanceof CSSAnimation) a.currentTime = 0;
          });
        }]);
        return {};
      },
    });
  };

  STOW.ps1 = {
    // a jewel case's spine: the black PlayStation strip, its logo block at the
    // left end, the title along it
    item: (e) => `<span class="shelf-case__logo"></span><span class="shelf-case__title">${esc(e.title || "?")}</span>`,
    load: playstation({
      mod: "jewel",
      // Lying flat in the stack, spine out: stood spine out first (the spine's
      // on its left: a quarter turn right, less the figure's turn to the camera)
      // and laid on its back (rotateX, applied first, in its own frame). The
      // scale acts between the two, on the laid-down case: its height (kh, the
      // spine's length) runs across the stack, its thickness (kd) up, its
      // width (kw) into the rack. It's the size of its spine there, and in
      // front of the rack no bigger than 3/4 of the figure's, or it would hide it.
      stored: ({ kh, kd, iw, ih }, p) => {
        const across = iw / kh;
        const thick = ih / kd;
        return {
          rotate: `y ${(90 - p.tz).toFixed(1)}deg`, transform: "rotateX(90deg)",
          scale: `${across.toFixed(3)} ${thick.toFixed(3)} ${across.toFixed(3)}`, front: Math.min(across, 0.75),
        };
      },
      // (the rack is as deep as a jewel case: just clear of it)
      ahead: 0.15,
    }),
  };

  STOW.ps2 = {
    // a PS2 case's spine, as printed (NA, standing): the PS logo on a white
    // square at the top, "PlayStation 2" down the black band under it, then
    // the game's own strip (here the cover's art, darkened) with its title,
    // and the product code at the foot
    item: (e) => `<span class="shelf-case__logo"></span><span class="shelf-case__brand">PlayStation<sub>2</sub></span>` +
      (e.image ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />` : "") +
      `<span class="shelf-case__title">${esc(e.title || "?")}</span><span class="shelf-case__code"></span>`,
    load: playstation({
      mod: "ps2",
      spine: true,
      // Stood spine out, like the anime floor's DVDs (case-dvd.js): as tall and
      // as thick as its spine there; in front of the shelf no bigger than 3/4
      // of the figure's
      stored: ({ kh, kd, iw, ih }, p) => {
        const sy = Math.min(1, ih / kh);
        return { rotate: `y ${(90 - p.tz).toFixed(1)}deg`, scale: `${sy.toFixed(3)} ${sy.toFixed(3)} ${(iw / kd).toFixed(3)}`, front: Math.min(sy, 0.75) };
      },
    }),
  };
})();
