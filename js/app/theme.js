/* theme.js: the active theme at runtime (App.theme). The list and the first
   pick come from themes/themes.js (loaded in <head>); this switches between
   them, gives the other scripts the theme's assets and timings, and runs the
   theme button on the menu (shown once there is more than one theme).

   App.theme.current         the active theme's entry
   App.theme.list()          every theme
   App.theme.set(id)         switch (saved for next time); fires "themechange"
   App.theme.register(theme) add a theme at runtime (used by the tests)
   App.theme.asset("bgm.menu")   an asset path, falling back to the default theme's
   App.theme.ms("--t-warp", 2200) a timing token from the theme's CSS, in ms */
(() => {
  const T = window.THEMES || { default: "", list: [], applyLinks() {} };
  if (!T.current) T.current = T.list[0] || { id: "", name: "", assets: {} };
  const dig = (obj, key) => key.split(".").reduce((o, k) => (o == null ? undefined : o[k]), obj);
  const fallback = () => T.list.find((t) => t.id === T.default) || T.list[0] || T.current;

  const asset = (key) => dig(T.current.assets, key) ?? dig(fallback().assets, key);

  // "720ms" / "0.72s" / "720" -> 720
  const ms = (name, otherwise = 0) => {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    const n = parseFloat(v);
    if (Number.isNaN(n)) return otherwise;
    return /ms$/.test(v) ? n : /s$/.test(v) ? n * 1000 : n;
  };

  // Pictures that belong to the theme, not the content (e.g. the key art behind
  // the menu): <img data-theme-art="menu"> gets the theme's art.menu
  const applyArt = () =>
    document.querySelectorAll("[data-theme-art]").forEach((img) => {
      const src = asset(`art.${img.dataset.themeArt}`);
      if (src && img.getAttribute("src") !== src) img.setAttribute("src", src);
    });

  const button = document.getElementById("themeToggle");
  const showButton = () => {
    if (!button) return;
    button.hidden = T.list.length < 2;
    button.textContent = `Theme: ${T.current.name}`;
  };

  const set = (id) => {
    const theme = T.list.find((t) => t.id === id);
    if (!theme || theme === T.current) return;
    T.current = theme;
    T.applyLinks(theme);
    try { localStorage.setItem("theme", id); } catch (e) {}
    applyArt();
    showButton();
    dispatchEvent(new CustomEvent("themechange", { detail: theme }));
  };
  const register = (theme) => {
    if (!T.list.some((t) => t.id === theme.id)) T.list.push(theme);
    showButton();
  };

  // The menu's theme button steps through the themes in order
  button?.addEventListener("click", () => {
    const i = T.list.indexOf(T.current);
    set(T.list[(i + 1) % T.list.length].id);
  });

  applyArt();
  showButton();
  App.theme = { get current() { return T.current; }, list: () => [...T.list], set, register, asset, ms };
})();
