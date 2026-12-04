/* shelf/tiles.js: the markup for shelf tiles (App.tiles): the art on a tile,
   the figure that pops out of the selected one, empty slots, and the flat
   copies the page conveyor uses. Pure functions: data in, HTML out. */
(() => {
  const { esc } = App;

  // PS1-style texture if the item has one, then its score as a big stat number,
  // otherwise a "?" random-select glyph
  const shelfArt = (item) =>
    item.image
      ? `<img class="ps1-tex" src="${esc(item.image)}" alt="" draggable="false"${
          item.cover ? ' referrerpolicy="no-referrer" decoding="async"' : ""
        } />`
      : item.score
        ? `<span class="shelf-score${item.score >= 9 ? " is-top" : ""}" aria-hidden="true">${+item.score}<small>/10</small></span>`
        : item.badge // a short label instead of a score, e.g. a model kit's grade
          ? `<span class="shelf-score shelf-badge" aria-hidden="true">${esc(item.badge)}</span>`
          : `<span class="shelf-q" aria-hidden="true">?</span>`;

  // The figure that pops out of the selected tile. A picture if the item has one;
  // otherwise its score (or "?") as a solid 3D block: stacked copies of the text,
  // each 2px further back, so the number has real thickness as it sways.
  const block3d = (inner, cls) => {
    let sides = "";
    for (let k = 10; k >= 1; k--) sides += `<span class="shelf-3d__face shelf-3d__face--side" style="--k:${k}">${inner}</span>`;
    return `<span class="shelf-3d ${cls}"><span class="shelf-3d__spin">${sides}<span class="shelf-3d__face">${inner}</span></span></span>`;
  };
  const scoreBlock = (item) => block3d(`${+item.score}<small>/10</small>`, `shelf-score${item.score >= 9 ? " is-top" : ""}`);
  // A floor with look: "book" (manga) shows the picture as a volume: the cover on
  // the front, the spine on the right like a Japanese tankobon, page edges on the
  // left and top. The spine reuses the cover (its right-hand strip, darkened)
  // under the title, since there's no separate spine picture. A real cover fills
  // the front; a picture of my own (often a cut-out) sits on a tinted cover instead.
  const book3d = (item) =>
    `<span class="shelf-book ${item.cover ? "shelf-book--cover" : "shelf-book--art"}"><span class="shelf-book__turn">
      <span class="shelf-book__face shelf-book__back"></span>
      <span class="shelf-book__face shelf-book__pages"></span>
      <span class="shelf-book__face shelf-book__top"></span>
      <span class="shelf-book__face shelf-book__spine">${shelfArt(item)}<span class="shelf-book__title">${esc(item.title)}</span></span>
      <span class="shelf-book__face shelf-book__front">${shelfArt(item)}</span>
    </span></span>`;
  // An entry with both a picture and a score shows both, taking turns: the CSS
  // cuts between them with a hologram glitch every 1.5s while the tile is selected
  const popArt = (item, look) => {
    const pic = item.image && look === "book" ? book3d(item) : shelfArt(item);
    return item.image && item.score
      ? `<span class="shelf-holo"><span class="shelf-holo__a">${pic}</span><span class="shelf-holo__b">${scoreBlock(item)}</span></span>`
      : item.image
        ? pic
        : item.score
          ? scoreBlock(item)
          : item.badge
            ? block3d(esc(item.badge), "shelf-score shelf-badge")
            : block3d("?", "shelf-q");
  };

  // A picture that fails to load (e.g. an AniList cover while offline) is hidden;
  // on the figure the score then takes over for good (see .shelf-holo in the CSS)
  document.addEventListener("error", (e) => {
    if (e.target.matches?.("img.ps1-tex")) e.target.classList.add("is-broken");
  }, true);

  // The camera icon for galleries (tile badge and the info bar's GALLERY button)
  const CAMERA = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  // photos: how many photos the entry's gallery has; 2 or more shows a badge
  const tileHTML = ({ i, label, ariaLabel, art, pop = art, popName, empty, photos = 0 }) =>
    `<button type="button" class="shelf-tile${empty ? " is-empty" : ""}" data-i="${i}" style="--n:${i}" tabindex="-1" aria-label="${esc(ariaLabel)}">
      <span class="shelf-tile__side shelf-tile__side--front" aria-hidden="true"></span>
      <span class="shelf-tile__side shelf-tile__side--left" aria-hidden="true"></span>
      <span class="shelf-tile__side shelf-tile__side--right" aria-hidden="true"></span>
      <span class="shelf-tile__art">${art}</span>
      <span class="shelf-tile__label">${esc(label)}</span>
      ${photos > 1 ? `<span class="shelf-tile__photos" aria-hidden="true">${CAMERA}${photos}</span>` : ""}
      <span class="shelf-tile__ring" aria-hidden="true"></span>
      <span class="shelf-tile__hit" aria-hidden="true"></span>
      ${empty ? "" : `<span class="shelf-pop" aria-hidden="true"><span class="shelf-pop__fig">
        <span class="shelf-pop__tag">1P</span>
        <span class="shelf-pop__name">${esc(popName)}</span>
        <span class="shelf-pop__icon">${pop}</span>
      </span></span>`}
    </button>`;

  const slotNumber = (i) => `<span class="shelf-slot-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>`;
  const emptySlot = (i) => tileHTML({ i, label: "Empty", art: slotNumber(i), ariaLabel: `Empty slot ${i + 1}`, empty: true });

  // A flat copy of a tile for the page conveyor (no 3D sides, figure or hit area)
  const flatTile = (e, i) =>
    e
      ? `<span class="shelf-tile shelf-tile--flat"><span class="shelf-tile__art">${shelfArt(e)}</span><span class="shelf-tile__label">${esc(e.title)}</span></span>`
      : `<span class="shelf-tile shelf-tile--flat is-empty"><span class="shelf-tile__art">${slotNumber(i)}</span><span class="shelf-tile__label">Empty</span></span>`;

  App.tiles = { shelfArt, popArt, tileHTML, slotNumber, emptySlot, flatTile, CAMERA };
})();
