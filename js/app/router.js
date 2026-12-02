/* router.js: switches between the screens and plays the transitions. Loaded
   last: showing the first screen is what starts the site. */
(() => {
  const { $, site: S, sfx, bgm, menu, shelf } = App;
  const { items } = menu;
  const selectMenu = menu.select;
  // How long each transition lasts comes from the theme (its --t-* tokens)
  const T = (name, otherwise) => App.theme.ms(name, otherwise);
  const fitMenuTitle = menu.fitTitle;

  /* ---------- Screens ----------
     The address says which screen is showing (#menu, #about, #shelf), so the
     menu bars are plain links and the browser's back button works. */
  const screens = [...document.querySelectorAll(".screen")];
  let currentScreen = null;
  let busy = false;
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? 0 : ms));
  // Play a CSS transition class on a screen for `ms`, then take it off again
  const play = async (el, cls, ms) => {
    el.classList.remove(cls);
    void el.offsetWidth; // restart it if it was already there
    el.classList.add(cls);
    await wait(ms);
    el.classList.remove(cls);
  };

  // Warp streaks for the shelf's entrance (made once, random angles/speeds)
  $("#shelf .screen-warp").innerHTML = Array.from({ length: 34 }, () => {
    const a = 100 + Math.random() * 110; // mostly down and to the left, like the reference
    return `<i style="--a:${a.toFixed(1)}deg;--len:${(40 + Math.random() * 120).toFixed(0)}px;--r0:${(Math.random() * 80).toFixed(0)}px;--r1:${(500 + Math.random() * 600).toFixed(0)}px;--dur:${(0.45 + Math.random() * 0.5).toFixed(2)}s;--delay:${(Math.random() * 0.9).toFixed(2)}s"></i>`;
  }).join("");

  const showScreen = async (animate) => {
    if (busy) return; // the hash is checked again when the running transition ends
    const id = location.hash.slice(1);
    const next = screens.find((s) => s.id === id) || $("#menu");
    if (next === currentScreen) return;
    const from = currentScreen;
    busy = animate;
    document.body.classList.toggle("is-transitioning", animate);

    // Leaving the menu: the chosen bar flashes and flies off first
    if (animate && from?.id === "menu") {
      const k = items.findIndex((a) => a.getAttribute("href") === `#${next.id}`);
      if (k >= 0) selectMenu(k);
      if (next.id === "shelf") {
        // Keep the exit's end state while the menu fades to black, then swap
        from.classList.add("is-leaving");
        await wait(T("--t-menu-exit", 720));
        from.classList.add("is-fading-out");
        await wait(T("--t-menu-fade", 400));
      } else {
        await play(from, "is-leaving", T("--t-menu-exit", 720));
      }
    }

    screens.forEach((s) => (s.hidden = s !== next));
    if (from) from.classList.remove("is-leaving", "is-fading-out"); // hidden now, so no flash
    currentScreen = next;
    bgm.play(next.id); // each screen has its own music
    if (next.id === "menu") fitMenuTitle();
    window.scrollTo(0, 0);
    document.title = next.id === "menu" ? S.name : `${next.querySelector("h2").textContent} · ${S.name}`;

    if (animate) {
      // Focus first (without scrolling) so keyboard users land in the right place
      if (next.id === "menu") {
        const back = items.findIndex((a) => a.getAttribute("href") === `#${from?.id}`);
        selectMenu(back < 0 ? menu.sel : back, true);
      } else if (next.id === "shelf") shelf.focus();
      else next.querySelector("h2").focus({ preventScroll: true });

      if (next.id === "menu") await play(next, "is-returning", T("--t-menu-return", 450));
      else if (from?.id === "menu" && next.id === "shelf") await play(next, "is-warping", T("--t-shelf-warp", 2200));
      else if (from?.id === "menu") await play(next, "is-arriving", T("--t-about-arrive", 1000));
      else await play(next, "is-entering", T("--t-screen-enter", 350));
    }

    busy = false;
    document.body.classList.remove("is-transitioning");
    // The address may have changed while this was playing (e.g. the back button)
    if (location.hash.slice(1) !== currentScreen.id && (location.hash || currentScreen.id !== "menu")) showScreen(true);
  };
  window.addEventListener("hashchange", () => showScreen(true));
  showScreen(false);

  // Esc goes back to the menu (the shelf uses it first to climb back up its floors)
  document.addEventListener("keydown", (e) => {
    // Keyboard-only shelf actions (up a floor, flip a page) get the press sound too
    if (e.defaultPrevented) {
      if (["Escape", "Backspace", "PageUp", "PageDown"].includes(e.key) && e.target.closest("#shelfStack")) sfx.play();
      return;
    }
    if (e.key !== "Escape" || currentScreen.id === "menu") return;
    sfx.play();
    location.hash = "#menu";
  });
})();
