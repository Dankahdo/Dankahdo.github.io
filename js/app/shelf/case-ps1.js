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
  const { STOW, show, aside, caseHTML, entryOf, offsetIn, standing, lying, discFlight } = App.cases;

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
        const { f } = g;
        // What the disc (case-show.js discFlight()) must not touch: the console's body, and its lid standing open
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
        // (the figure's disc is gone until it lands, and its loop starts over then)
        discFlight(g, { host, pic, target, boxes, from: D0, to: LAND });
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
      // Lying flat in the stack, spine out (case-show.js)
      stored: lying,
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
      // Stood spine out, like the anime floor's DVDs (case-dvd.js)
      stored: standing,
    }),
  };
})();
