/* shelf/looks.js: the "looks" a floor can give its pop-out figures (App.looks),
   and popArt(), which builds the figure for an entry. Pure functions: data in,
   HTML out. Styled in css/shelf-looks.css; colours are the theme's --book-*,
   --disc-*, --cart-*, --snes-*, --tv-*, --dvd-*, --proj-*, --ps1-*, --ps2-*, --x360-* and --ds-* tokens.

   A floor picks one in content.js with look: "name" or "name modifier"
   ("disc black"): the name picks the look, the modifier is a variant of it.

   Each entry in LOOKS is one of two kinds:
   - shape: replaces the picture with a 3D object (book, disc, cart, snes). The
     usual picture/score hologram swap still wraps it.
   - pop: builds the whole figure itself (tv, projector, ps1, ps2, x360, ps3, ds), usually by
     wrapping popArt() of a simpler look in a scene, so the swap happens inside.
   test: [root, faces, count] tells the smoke test what a figure with a picture
   must contain: `count` elements matching `faces` inside `root`.

   Adding a look: a builder here, an entry in LOOKS, its CSS in shelf-looks.css,
   its colour tokens in every theme. The smoke test picks it up from LOOKS. */
(() => {
  const { esc } = App;
  const { shelfArt, block3d, scoreBlock } = App.tiles;

  // look: "book" (manga): the picture as a volume. The cover on the front, the
  // spine on the right like a Japanese tankobon, page edges on the left and top.
  // The spine reuses the cover (its right-hand strip, darkened) under the title,
  // since there's no separate spine picture. A real cover fills the front; a
  // picture of my own (often a cut-out) sits on a tinted cover instead.
  const book3d = (item) =>
    `<span class="shelf-book ${item.cover ? "shelf-book--cover" : "shelf-book--art"}"><span class="shelf-book__turn">
      <span class="shelf-book__face shelf-book__back"></span>
      <span class="shelf-book__face shelf-book__pages"></span>
      <span class="shelf-book__face shelf-book__top"></span>
      <span class="shelf-book__face shelf-book__spine">${shelfArt(item)}<span class="shelf-book__title">${esc(item.title)}</span></span>
      <span class="shelf-book__face shelf-book__front">${shelfArt(item)}</span>
    </span></span>`;

  // look: "disc" (games): the picture as a game disc. The box art printed on the
  // label side, a shiny data side on the back, and a few thin layers between
  // them so it has an edge when it sways. The modifier ("black", "blue")
  // colours the data side like PS1 / PS2 discs.
  const disc3d = (item, tone) => {
    let edge = "";
    for (let k = -2; k <= 2; k++) edge += `<span class="shelf-disc__face shelf-disc__edge" style="--k:${k}"></span>`;
    return `<span class="shelf-disc${tone ? ` shelf-disc--${esc(tone)}` : ""}"><span class="shelf-disc__spin"><span class="shelf-disc__whirl">
      ${edge}
      <span class="shelf-disc__face shelf-disc__back"></span>
      <span class="shelf-disc__face shelf-disc__front">${shelfArt(item)}</span>
    </span></span></span>`;
  };

  // look: "cart": the picture as a North American SNES cartridge. A grey box
  // with grooved sides, the box art on its label up top, the recessed grip
  // below it, and the connector underneath.
  const cart3d = (item) =>
    `<span class="shelf-cart"><span class="shelf-cart__turn">
      <span class="shelf-cart__face shelf-cart__back"></span>
      <span class="shelf-cart__face shelf-cart__left"></span>
      <span class="shelf-cart__face shelf-cart__right"></span>
      <span class="shelf-cart__face shelf-cart__top"></span>
      <span class="shelf-cart__face shelf-cart__bottom"></span>
      <span class="shelf-cart__face shelf-cart__front">
        <span class="shelf-cart__label">${shelfArt(item)}<span class="shelf-cart__logo"></span></span>
        <span class="shelf-cart__grip"></span>
      </span>
    </span></span>`;

  // look: "snes" puts that cartridge in a North American SNES, to scale: the
  // console lies on the tile with the cart standing in its slot, and now and
  // then the cart is pulled out and pushed back in (the power light goes out
  // while it's out); every other time it's turned upside down and given a shake,
  // like blowing into it before trying again.
  const snes3d = (item) =>
    `<span class="shelf-snes"><span class="shelf-snes__turn">
      <span class="shelf-snes__body">
        <span class="shelf-snes__face shelf-snes__back"></span>
        <span class="shelf-snes__face shelf-snes__left"></span>
        <span class="shelf-snes__face shelf-snes__right"></span>
        <span class="shelf-snes__face shelf-snes__top">
          <span class="shelf-snes__slot"></span>
          <span class="shelf-snes__switch shelf-snes__switch--power"></span>
          <span class="shelf-snes__switch shelf-snes__switch--reset"></span>
          <span class="shelf-snes__eject"></span>
        </span>
        <span class="shelf-snes__face shelf-snes__front">
          <span class="shelf-snes__port"></span><span class="shelf-snes__port"></span>
          <span class="shelf-snes__led"></span>
        </span>
      </span>
      <span class="shelf-snes__cart">${cart3d(item)}</span>
    </span></span>`;

  // look: "tv" (anime): the entry on a 90s CRT. A deep box with the tube bulging
  // out the back, rabbit ears, and a side panel of knobs, standing on a DVD
  // player (a slim box in the same turn, so they sway together). The player's
  // drawer (closed, its disc hidden) and the screen's on-screen display (empty)
  // are for the anime floor's DVD shelf (case-dvd.js), which loads the disc. The picture plays on
  // the screen, and the score swap happens there too, as an on-screen display,
  // so the hologram glitch between them reads as channel static.
  const tvScore = (item) =>
    `<span class="shelf-tv__score${item.score >= 9 ? " is-top" : ""}">${item.score ? `${+item.score}<small>/10</small>` : "?"}</span>`;
  // A DVD for the player: the entry's picture as the disc's printed label (its
  // hole and rim are drawn by the CSS). Also used by case-dvd.js for the disc
  // that comes out of its case.
  const discLabel = (item) => (item.image
    ? `<img class="shelf-dvd__label" src="${esc(item.image)}" alt="" draggable="false" referrerpolicy="no-referrer" decoding="async" />`
    : "");
  const tv3d = (item) => {
    const screen = item.image && item.score
      ? `<span class="shelf-holo"><span class="shelf-holo__a">${shelfArt(item)}</span><span class="shelf-holo__b">${tvScore(item)}</span></span>`
      : item.image ? shelfArt(item) : tvScore(item);
    return `<span class="shelf-tv"><span class="shelf-tv__turn">
      <span class="shelf-tv__face shelf-tv__tube-back"></span>
      <span class="shelf-tv__face shelf-tv__tube-left"></span>
      <span class="shelf-tv__face shelf-tv__tube-right"></span>
      <span class="shelf-tv__face shelf-tv__tube-top"></span>
      <span class="shelf-tv__face shelf-tv__ears"></span>
      <span class="shelf-tv__face shelf-tv__back"></span>
      <span class="shelf-tv__face shelf-tv__left"></span>
      <span class="shelf-tv__face shelf-tv__right"></span>
      <span class="shelf-tv__face shelf-tv__top"></span>
      <span class="shelf-tv__face shelf-tv__front">
        <span class="shelf-tv__screen">${screen}<span class="shelf-tv__osd"></span></span>
        <span class="shelf-tv__panel"><span class="shelf-tv__knob"></span><span class="shelf-tv__knob"></span><span class="shelf-tv__grille"></span><span class="shelf-tv__led"></span></span>
      </span>
      <span class="shelf-dvd__face shelf-dvd__back"></span>
      <span class="shelf-dvd__face shelf-dvd__left"></span>
      <span class="shelf-dvd__face shelf-dvd__right"></span>
      <span class="shelf-dvd__face shelf-dvd__top"></span>
      <span class="shelf-dvd__face shelf-dvd__front">
        <span class="shelf-dvd__tray"></span>
        <span class="shelf-dvd__vfd"><i class="shelf-dvd__play"></i>0:42:17</span>
        <span class="shelf-dvd__btns"><i></i><i></i><i></i><i></i></span>
        <span class="shelf-dvd__power"></span>
      </span>
      <span class="shelf-dvd__drawer"><span class="shelf-dvd__deck"><span class="shelf-dvd__disc">${discLabel(item)}</span></span><span class="shelf-dvd__lip"></span></span>
    </span></span>`;
  };

  // look: "projector" (movies) leaves the picture (and its score swap) as it is,
  // raised a little, and adds a film projector on the tile in front of it, seen
  // from behind with its reels turning, throwing a beam of light onto it.
  const projector = (inner) =>
    `<span class="shelf-proj">
      <span class="shelf-proj__rig"><span class="shelf-proj__turn">
        <span class="shelf-proj__face shelf-proj__back"></span>
        <span class="shelf-proj__face shelf-proj__left"></span>
        <span class="shelf-proj__face shelf-proj__right"></span>
        <span class="shelf-proj__face shelf-proj__top"></span>
        <span class="shelf-proj__face shelf-proj__front"></span>
        <span class="shelf-proj__reel shelf-proj__reel--a"></span>
        <span class="shelf-proj__reel shelf-proj__reel--b"></span>
      </span></span>
      <span class="shelf-proj__pic">${inner}<span class="shelf-proj__flicker"></span></span>
    </span>`;

  // look: "ps1" floats the PS1's black disc (and its score swap) above an original
  // grey PlayStation lying on the tile, its round lid open on the drive; reset and
  // power on the left, the open button on the right, ports along the front. Now
  // and then the disc lies down flat over the drive as if being put in.
  // look: "ps2" is the same with the PS2's blue disc over a black PS2 slim
  // (slim = true): thinner, the top split by a raised strip into a fixed panel on
  // the left and the lid on the right (open), and on the front the memory card
  // slots and controller ports, the round open button, vents, reset and the light.
  const console3d = (inner, slim) =>
    `<span class="shelf-ps1${slim ? " shelf-ps1--slim" : ""}">
      <span class="shelf-ps1__console"><span class="shelf-ps1__turn">
        <span class="shelf-ps1__face shelf-ps1__back"></span>
        <span class="shelf-ps1__face shelf-ps1__left"></span>
        <span class="shelf-ps1__face shelf-ps1__right"></span>
        <span class="shelf-ps1__face shelf-ps1__top">
          <span class="shelf-ps1__well"></span>
          <span class="shelf-ps1__lid"></span>
          ${slim ? `<span class="shelf-ps1__bar"></span>` : `<span class="shelf-ps1__btn shelf-ps1__btn--reset"></span>
          <span class="shelf-ps1__btn shelf-ps1__btn--power"></span>
          <span class="shelf-ps1__led"></span>
          <span class="shelf-ps1__btn shelf-ps1__btn--open"></span>`}
        </span>
        <span class="shelf-ps1__face shelf-ps1__front">
          <span class="shelf-ps1__port"></span><span class="shelf-ps1__port"></span>
          ${slim ? `<span class="shelf-ps1__eject"></span><span class="shelf-ps1__vent"></span><span class="shelf-ps1__reset"></span><span class="shelf-ps1__led"></span>` : ""}
        </span>
      </span></span>
      <span class="shelf-ps1__pic">${inner}</span>
    </span>`;

  // look: "x360" floats the game's disc at its usual size beside a black Xbox 360
  // standing on end, its front (ring of light at the top, the tray's slot down
  // the middle, the USB flap at the bottom) turned toward it. Now and then the
  // disc turns edge-on, shrinks to fit and starts going into the slot; halfway in
  // it stops, the ring flashes three red quarters (the console's famous failure),
  // and it's thrown back out and returns to where it was.
  const console360 = (inner) =>
    `<span class="shelf-x360"><span class="shelf-x360__scene">
      <span class="shelf-x360__console">
        <span class="shelf-x360__face shelf-x360__back"></span>
        <span class="shelf-x360__face shelf-x360__left"></span>
        <span class="shelf-x360__face shelf-x360__right"></span>
        <span class="shelf-x360__face shelf-x360__top"></span>
        <span class="shelf-x360__face shelf-x360__front">
          <span class="shelf-x360__glow"></span>
          <span class="shelf-x360__ring"></span>
          <span class="shelf-x360__ring shelf-x360__ring--red"></span>
          <span class="shelf-x360__power"></span>
          <span class="shelf-x360__eject"></span>
          <span class="shelf-x360__slot"></span>
          <span class="shelf-x360__flap"></span>
        </span>
      </span>
      <span class="shelf-x360__pic">${inner}</span>
    </span></span>`;

  // look: "ps3": the game's disc floating on its own, as look "disc" does, in a
  // box of its own (.shelf-ps3) for the PS3 floor's bookcase: the case that
  // comes out for it is built in there (case-disc.js)
  const discAlone = (inner) => `<span class="shelf-ps3"><span class="shelf-ps3__pic">${inner}</span></span>`;

  // look: "ds": an open Nintendo DS Lite lying on the tile. The cover plays on the
  // top screen (whole, over a blurred copy of itself, since DS boxes are taller
  // than the 4:3 screen) and the score sits on the touch screen below, so both
  // show at once instead of taking turns. The bottom half has the D-pad, the
  // ABXY buttons, Start/Select and the power light; the top half the speakers.
  // Now and then it closes, stands up on end and pops its game card (the cover on
  // its label) out of the slot in the back edge, takes it back and opens again.
  const dsScore = (item) =>
    item.score
      ? `<span class="shelf-ds__score${item.score >= 9 ? " is-top" : ""}">${+item.score}<small>/10</small></span>`
      : item.badge ? `<span class="shelf-ds__score">${esc(item.badge)}</span>` : "";
  const ds3d = (item) => {
    const top = item.image
      ? `<span class="shelf-ds__blur">${shelfArt(item)}</span>${shelfArt(item)}`
      : dsScore(item) || `<span class="shelf-ds__score">?</span>`;
    const bottom = item.image ? dsScore(item) : "";
    return `<span class="shelf-ds"><span class="shelf-ds__turn"><span class="shelf-ds__flip">
      <span class="shelf-ds__base">
        <span class="shelf-ds__card"><span class="shelf-ds__label">${item.image ? shelfArt(item) : ""}</span></span>
        <span class="shelf-ds__face shelf-ds__front"><span class="shelf-ds__switch"></span></span>
        <span class="shelf-ds__face shelf-ds__back"></span>
        <span class="shelf-ds__face shelf-ds__left"></span>
        <span class="shelf-ds__face shelf-ds__right"></span>
        <span class="shelf-ds__face shelf-ds__top">
          <span class="shelf-ds__screen shelf-ds__screen--touch">${bottom}</span>
          <span class="shelf-ds__dpad"></span>
          <span class="shelf-ds__abxy"><span></span><span></span><span></span><span></span></span>
          <span class="shelf-ds__start"></span><span class="shelf-ds__start"></span>
          <span class="shelf-ds__led"></span>
        </span>
      </span>
      <span class="shelf-ds__lid">
        <span class="shelf-ds__face shelf-ds__inner">
          <span class="shelf-ds__speaker"></span>
          <span class="shelf-ds__screen">${top}</span>
          <span class="shelf-ds__speaker"></span>
        </span>
        <span class="shelf-ds__face shelf-ds__outer"></span>
        <span class="shelf-ds__face shelf-ds__rim"></span>
        <span class="shelf-ds__face shelf-ds__foot"></span>
        <span class="shelf-ds__face shelf-ds__lside"></span>
        <span class="shelf-ds__face shelf-ds__rside"></span>
      </span>
    </span></span></span>`;
  };

  const LOOKS = {
    book: { shape: book3d, test: [".shelf-book", ".shelf-book__face", 5] },
    disc: { shape: disc3d, test: [".shelf-disc", ".shelf-disc__face", 7] },
    cart: { shape: cart3d, test: [".shelf-cart", ".shelf-cart__face", 6] },
    snes: { shape: snes3d, test: [".shelf-snes", ".shelf-snes__face, .shelf-snes .shelf-cart__face", 11] },
    tv: { pop: tv3d, test: [".shelf-tv", ".shelf-tv__face, .shelf-tv .shelf-dvd__face", 15] },
    projector: { pop: (item) => projector(popArt(item)), test: [".shelf-proj", ".shelf-proj__face", 5] },
    ps1: { pop: (item) => console3d(popArt(item, "disc black")), test: [".shelf-ps1", ".shelf-ps1__face, .shelf-ps1 .shelf-disc__face", 12] },
    ps2: { pop: (item) => console3d(popArt(item, "disc blue"), true), test: [".shelf-ps1--slim", ".shelf-ps1__face, .shelf-ps1--slim .shelf-disc__face", 12] },
    x360: { pop: (item) => console360(popArt(item, "disc")), test: [".shelf-x360", ".shelf-x360__face, .shelf-x360 .shelf-disc__face", 12] },
    ps3: { pop: (item) => discAlone(popArt(item, "disc")), test: [".shelf-ps3", ".shelf-ps3__pic .shelf-disc__face", 7] },
    ds: { pop: ds3d, test: [".shelf-ds", ".shelf-ds__face", 11] },
  };

  // A misspelt look would quietly fall back to the plain picture: say so, once
  const warned = new Set();
  const lookOf = (look = "") => {
    const [name, mod] = look.split(" ");
    const def = LOOKS[name];
    if (name && !def && !warned.has(name)) {
      warned.add(name);
      console.warn(`[shelf] unknown look "${name}" (known: ${Object.keys(LOOKS).join(", ")})`);
    }
    return { def, mod };
  };

  // The figure for an entry. An entry with both a picture and a score shows both,
  // taking turns: the CSS cuts between them with a hologram glitch every 1.5s
  // while the tile is selected. Without a picture: its score, badge or "?" as a
  // solid 3D block.
  // A 3D picture's static goes on every face of it (.shelf-holo__snow), so the
  // snow wraps the volume instead of hanging in front of it like a flat sheet
  const snowy = (html) => {
    if (!html.includes("__face")) return html;
    const t = document.createElement("template");
    t.innerHTML = html;
    t.content.querySelectorAll('[class*="__face"]').forEach((f) => f.insertAdjacentHTML("beforeend", '<i class="shelf-holo__snow"></i>'));
    return t.innerHTML;
  };

  const popArt = (item, look) => {
    const { def, mod } = lookOf(look);
    if (def?.pop) return def.pop(item, mod);
    const pic = item.image ? (def ? def.shape(item, mod) : shelfArt(item)) : "";
    return item.image && item.score
      ? `<span class="shelf-holo"><span class="shelf-holo__a">${snowy(pic)}</span><span class="shelf-holo__b">${scoreBlock(item)}</span></span>`
      : item.image
        ? pic
        : item.score
          ? scoreBlock(item)
          : item.badge
            ? block3d(esc(item.badge), "shelf-score shelf-badge")
            : block3d("?", "shelf-q");
  };

  App.looks = { LOOKS, popArt, discLabel };
})();
