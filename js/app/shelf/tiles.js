/* shelf/tiles.js: the markup for shelf tiles (App.tiles): the art on a tile,
   the 3D score block, empty slots, and the flat copies the page conveyor uses.
   The figure that pops out of the selected tile is built by shelf/looks.js and
   put in by shelf/screen.js only while the tile is selected. Pure functions:
   data in, HTML out. */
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

  // A score (or "?") as a solid 3D block for the pop-out figure: stacked copies
  // of the text, each 2px further back, so the number has real thickness as it sways.
  const block3d = (inner, cls) => {
    let sides = "";
    for (let k = 10; k >= 1; k--) sides += `<span class="shelf-3d__face shelf-3d__face--side" style="--k:${k}">${inner}</span>`;
    return `<span class="shelf-3d ${cls}"><span class="shelf-3d__spin">${sides}<span class="shelf-3d__face">${inner}</span></span></span>`;
  };
  const scoreBlock = (item) => block3d(`${+item.score}<small>/10</small>`, `shelf-score${item.score >= 9 ? " is-top" : ""}`);

  // A picture that fails to load (e.g. an AniList cover while offline) is hidden;
  // on the figure the score then takes over for good (see .shelf-holo in the CSS)
  document.addEventListener("error", (e) => {
    if (e.target.matches?.("img.ps1-tex")) e.target.classList.add("is-broken");
  }, true);

  // The camera icon for galleries (tile badge and the info bar's GALLERY button)
  const CAMERA = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';

  // photos: how many photos the entry's gallery has; 2 or more shows a badge.
  // volumes: how much of a manga series I own (see js/app/volumes.js), as a count badge.
  // The pop-out's icon starts empty: screen.js fills it when the tile is selected
  // (see markSelected), so only the selected tile carries a 3D figure and its
  // animations, and they start from the beginning each time.
  const tileHTML = ({ i, label, ariaLabel, art, popName, empty, photos = 0, volumes }) =>
    `<button type="button" class="shelf-tile${empty ? " is-empty" : ""}" data-i="${i}" style="--n:${i}" tabindex="-1" aria-label="${esc(ariaLabel)}">
      <span class="shelf-tile__side shelf-tile__side--front" aria-hidden="true"></span>
      <span class="shelf-tile__side shelf-tile__side--left" aria-hidden="true"></span>
      <span class="shelf-tile__side shelf-tile__side--right" aria-hidden="true"></span>
      <span class="shelf-tile__art">${art}</span>
      <span class="shelf-tile__label">${esc(label)}</span>
      ${photos > 1 ? `<span class="shelf-tile__photos" aria-hidden="true">${CAMERA}${photos}</span>` : ""}
      ${volumes ? `<span class="shelf-tile__vols${App.volumes.isComplete(volumes) ? " is-complete" : ""}" aria-hidden="true">${App.volumes.count(volumes)}</span>` : ""}
      <span class="shelf-tile__ring" aria-hidden="true"></span>
      <span class="shelf-tile__hit" aria-hidden="true"></span>
      ${empty ? "" : `<span class="shelf-pop" aria-hidden="true"><span class="shelf-pop__fig">
        <span class="shelf-pop__tag">1P</span>
        <span class="shelf-pop__name">${esc(popName)}</span>
        <span class="shelf-pop__icon"></span>
      </span></span>`}
    </button>`;

  const slotNumber = (i) => `<span class="shelf-slot-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>`;
  const emptySlot = (i) => tileHTML({ i, label: "Empty", art: slotNumber(i), ariaLabel: `Empty slot ${i + 1}`, empty: true });

  // A flat copy of a tile for the page conveyor (no 3D sides, figure or hit area)
  const flatTile = (e, i) =>
    e
      ? `<span class="shelf-tile shelf-tile--flat"><span class="shelf-tile__art">${shelfArt(e)}</span><span class="shelf-tile__label">${esc(e.title)}</span></span>`
      : `<span class="shelf-tile shelf-tile--flat is-empty"><span class="shelf-tile__art">${slotNumber(i)}</span><span class="shelf-tile__label">Empty</span></span>`;

  App.tiles = { shelfArt, block3d, scoreBlock, tileHTML, slotNumber, emptySlot, flatTile, CAMERA };
})();
