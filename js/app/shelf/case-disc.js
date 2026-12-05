/* shelf/case-disc.js: the furniture for the floors whose figure is a disc
   floating on its own (no drive with a lid to open), as the STOW entries for
   "x360" and "ps3" in App.cases. Both stand their games in the wooden
   bookcase, spines out, as DVD-size keep cases printed like real NA ones:
     - Xbox 360 (look: "x360"): green cases, the green XBOX 360 band at the
       top of the spine; the figure is the disc beside a 360 standing on end;
     - PS3 (look: "ps3"): slimmer clear Blu-ray cases, the black PS3 band at
       the top; the figure is the disc alone (.shelf-ps3, shelf/looks.js).
   Picking an entry plays the PlayStations' show (discShow() in case-show.js): its case is
   pulled out spine first, stands in front of the bookcase turned to you and
   opens while the figure's disc is gone; the disc flies out in one arc (clear
   of the 360, if there is one) to where the figure's disc floats, turning to
   where its sway starts, and hands over to it, whose loop starts over (for the
   360 the console's ring too, which runs in step with it). The case stays
   open in front of the bookcase while the entry is picked.
   Styled in css/shelf-case.css (.shelf-case__item--x360/--ps3,
   .shelf-dvdcase--x360/--ps3). */
(() => {
  const { STOW, discShow, standing, spineHTML, boxOf, turnY, zOf } = App.cases;

  // The Xbox 360's turn on its tile (deg): its scene (console and disc) is
  // turned by --v-turn round the host's middle
  const turnOf = (host) => parseFloat(getComputedStyle(host).getPropertyValue("--v-turn")) || 0;
  // The Xbox 360's box on the tile, in the host's frame (.shelf-x360, which
  // isn't turned): the console stands in the turned scene, so its corners seen
  // from above are turned the same way and the box is what they span; a little
  // bigger all round
  const x360Box = (host) => {
    const con = host.querySelector(".shelf-x360__console");
    const turn = turnY(host.offsetWidth / 2, turnOf(host));
    const front = zOf(con); // set back: negative
    const deep = con.offsetHeight * parseFloat(getComputedStyle(host).getPropertyValue("--v-deep"));
    const pts = [];
    for (const x of [con.offsetLeft, con.offsetLeft + con.offsetWidth]) {
      for (const y of [con.offsetTop, con.offsetTop + con.offsetHeight]) {
        for (const z of [front, front - deep]) pts.push(turn([x, y, z]));
      }
    }
    return boxOf(pts, host.offsetWidth * 0.06);
  };

  // kind: { host, pic (the figure's box and the disc's), mod (the case's look),
  // part? (x360Box: the console the disc goes round), loop? (what runs in step
  // with the disc's loop, from the host) }
  const floating = (kind) => (ctx) => {
    const host = ctx.icon.querySelector(kind.host);
    return discShow(ctx, {
      ...kind,
      host,
      pic: host?.querySelector(kind.pic),
      spine: true,
      stored: standing,
      // The 360's disc sways in its turned scene: it lands turned with it
      turn: host ? turnOf(host) : 0,
    });
  };

  STOW.x360 = {
    item: spineHTML("XBOX 360"),
    load: floating({ host: ".shelf-x360", pic: ".shelf-x360__pic", mod: "x360", part: x360Box, loop: ".shelf-x360__scene" }),
  };

  STOW.ps3 = {
    // (no logo above its band: the PS3 prints only its name)
    item: spineHTML("PS3", false),
    load: floating({ host: ".shelf-ps3", pic: ".shelf-ps3__pic", mod: "ps3" }),
  };
})();
