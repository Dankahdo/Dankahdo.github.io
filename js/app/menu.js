/* menu.js: the main menu (App.menu). The router uses it to highlight the
   chosen bar on the way out and to land back on it on the way in. */
(() => {
  const { $ } = App;

  /* ---------- Menu title: shrink to fit ----------
     Mechsuit is very wide and the title never wraps, so longer text would run
     off the screen. Start from the CSS size and scale down until it fits. */
  const menuTitle = $("#menuTitle");
  const fitMenuTitle = () => {
    menuTitle.style.fontSize = "";
    const room = menuTitle.clientWidth;
    if (!room) return; // menu screen is hidden; fitted again when it's shown
    const need = menuTitle.scrollWidth;
    if (need > room) {
      const size = parseFloat(getComputedStyle(menuTitle).fontSize);
      menuTitle.style.fontSize = `${Math.floor(size * (room / need) * 0.98)}px`;
    }
  };
  addEventListener("resize", fitMenuTitle);
  document.fonts?.ready.then(fitMenuTitle);
  fitMenuTitle();

  /* ---------- Main menu ----------
     Like a console menu: one bar is always highlighted. Up/Down (or hovering)
     moves the highlight, Enter or a click opens that screen. */
  const items = [...document.querySelectorAll(".menu-item")];
  let menuSel = 0;
  const selectMenu = (i, focus = false) => {
    menuSel = (i + items.length) % items.length;
    items.forEach((a, k) => {
      a.classList.toggle("is-selected", k === menuSel);
      a.tabIndex = k === menuSel ? 0 : -1;
    });
    $("#menuDesc").textContent = items[menuSel].dataset.desc || "";
    if (focus) items[menuSel].focus();
  };
  $("#menuList").addEventListener("keydown", (e) => {
    const step = { ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (step) { e.preventDefault(); selectMenu(menuSel + step, true); }
    else if (e.key === "Home" || e.key === "End") { e.preventDefault(); selectMenu(e.key === "Home" ? 0 : items.length - 1, true); }
  });
  items.forEach((a, i) => {
    a.addEventListener("pointerenter", () => selectMenu(i));
    a.addEventListener("focus", () => selectMenu(i));
  });
  selectMenu(0);

  App.menu = {
    items,
    select: selectMenu,
    get sel() { return menuSel; },
    fitTitle: fitMenuTitle,
  };
})();
