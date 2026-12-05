/* shelf/case-disc.js: the furniture for the floors whose figure is a disc
   floating on its own (no drive with a lid to open), as the STOW entries for
   "x360" and "ps3" in App.cases. Both stand their games in the wooden
   bookcase, spines out, as DVD-size keep cases printed like real NA ones:
     - Xbox 360 (look: "x360"): green cases, the green XBOX 360 band at the
       top of the spine; the figure is the disc beside a 360 standing on end;
     - PS3 (look: "ps3"): slimmer clear Blu-ray cases, the black PS3 band at
       the top; the figure is the disc alone (.shelf-ps3, shelf/looks.js).
   Picking an entry plays the PlayStations' show (case-show.js): its case is
   pulled out spine first, stands in front of the bookcase turned to you and
   opens while the figure's disc is gone; the disc flies out in one arc (clear
   of the 360, if there is one) to where the figure's disc floats, turning to
   where its sway starts, and hands over to it, whose loop starts over (for the
   360 the console's ring too, which runs in step with it). The case stays
   open in front of the bookcase while the entry is picked.
   Styled in css/shelf-case.css (.shelf-case__item--x360/--ps3,
   .shelf-dvdcase--x360/--ps3). */
(() => {
  const { esc } = App;
  const { STOW, show, aside, caseHTML, entryOf, standing, discFlight } = App.cases;

  // The show's timeline, in ms (as the PlayStations')
  const T = {
    total: 1400,
    out: 300, front: 600, // the case: pulled out, then in front of the bookcase
    open: [600, 800], // the lid
    disc: [800, 1350], // the disc's flight
  };

  // A printed spine (NA, standing): the console's band at the top (its logo,
  // its name down it), the game's own strip (the cover's art, darkened) with
  // its title, and the rating box at the foot. The case that comes out prints
  // the same markup on its spine.
  const spine = (brand) => (e) => `<span class="shelf-case__logo"></span><span class="shelf-case__brand">${brand}</span>` +
    (e.image ? `<img class="shelf-case__art" src="${esc(e.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" loading="lazy" />` : "") +
    `<span class="shelf-case__title">${esc(e.title || "?")}</span><span class="shelf-case__code"></span>`;

  // The Xbox 360's box on the tile, in the host's frame (.shelf-x360, which
  // isn't turned): the console stands in the scene, which is turned by --v-turn
  // round the host's middle, so its corners seen from above are turned the same
  // way and the box is what they span; a little bigger all round
  const x360Box = (host) => {
    const con = host.querySelector(".shelf-x360__console");
    const cs = getComputedStyle(host);
    const a = ((parseFloat(cs.getPropertyValue("--v-turn")) || 0) * Math.PI) / 180;
    const cx = host.offsetWidth / 2;
    const front = new DOMMatrix(getComputedStyle(con).transform).m43; // set back: negative
    const deep = con.offsetHeight * (parseFloat(cs.getPropertyValue("--v-deep")) || 0.45);
    const xs = [];
    const zs = [];
    for (const x of [con.offsetLeft - cx, con.offsetLeft + con.offsetWidth - cx]) {
      for (const z of [front, front - deep]) {
        xs.push(cx + x * Math.cos(a) + z * Math.sin(a));
        zs.push(-x * Math.sin(a) + z * Math.cos(a));
      }
    }
    const pad = host.offsetWidth * 0.06;
    return {
      l: Math.min(...xs) - pad, r: Math.max(...xs) + pad, t: con.offsetTop - pad, b: con.offsetTop + con.offsetHeight,
      z0: Math.min(...zs) - pad, z1: Math.max(...zs) + pad,
    };
  };

  // kind: { host, pic (the figure's box and the disc's), mod (the case's look),
  // box?(host) (a part of the figure the disc must keep clear of), loop? (what
  // runs in step with the disc's loop, from the host) }
  const floating = (kind) => (ctx) => {
    const { item, icon } = ctx;
    const host = icon.querySelector(kind.host);
    const pic = host?.querySelector(kind.pic);
    const target = pic?.querySelector(".shelf-disc");
    if (!target) return null;
    return show(ctx, {
      // the figure's disc is gone until its own comes, from the moment it's picked
      empty: () => { pic.style.scale = "0"; },
      full: () => pic.style.removeProperty("scale"),
      host,
      html: caseHTML(entryOf(item, pic), kind.mod, item.innerHTML),
      T,
      stored: standing,
      // On the back row the figure stands right in front of the bookcase: the
      // open case keeps out of it (the floating disc, swaying about 0.4 of its
      // width either way, and the console, if any)
      clear: (C, half) => {
        const w = host.offsetWidth;
        const gap = w * 0.06;
        const box = { l: -gap, r: w + gap, t: -gap, b: host.offsetHeight, z: w * 0.4 + gap };
        const part = kind.box?.(host);
        if (part) {
          box.l = Math.min(box.l, part.l);
          box.r = Math.max(box.r, part.r);
          box.t = Math.min(box.t, part.t);
          box.z = Math.max(box.z, -part.z0, part.z1);
        }
        aside(C, half, box);
      },
      play: (g) => {
        const part = kind.box?.(host);
        // The 360's disc sways in its turned scene: it lands turned with it
        const turn = parseFloat(getComputedStyle(host).getPropertyValue("--v-turn")) || 0;
        discFlight(g, {
          host, pic, target, turn,
          // (round the front of a console standing on end, not over it)
          boxes: part ? [part] : [], around: !!part,
          loop: (kind.loop && host.querySelector(kind.loop)) || pic,
          from: T.disc[0], to: T.disc[1],
        });
        return {};
      },
    });
  };

  STOW.x360 = {
    item: spine("XBOX 360"),
    load: floating({ host: ".shelf-x360", pic: ".shelf-x360__pic", mod: "x360", box: x360Box, loop: ".shelf-x360__scene" }),
  };

  STOW.ps3 = {
    item: spine("PS3"),
    load: floating({ host: ".shelf-ps3", pic: ".shelf-ps3__pic", mod: "ps3" }),
  };
})();
