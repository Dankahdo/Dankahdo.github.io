/* ============================================================
   themes/themes.js: the list of themes, and which one is on.

   Loaded in <head> right after the stylesheets, so the saved theme is applied
   before the page is first drawn (no flash of the default look). Switching
   later is js/app/theme.js (App.theme.set), which also swaps the music,
   sounds and key art, and the theme button on the menu (shown once there is
   more than one theme).

   A theme entry:
     id, name     its folder name under themes/, and the name on the button
     css          its stylesheet: the tokens (colours, fonts, timings...) and
                  any restyling of its own; loads after css/*.css
     parts        optional: whole css/ files to replace with its own, e.g.
                  { "shelf-tiles": "themes/neon/shelf-tiles.css" } for a
                  completely different tile design (names: data-part on the
                  <link>s in index.html)
     assets       music per screen, the press sound, and the key art behind
                  the menu and profile; anything left out uses the default
                  theme's
   ============================================================ */
window.THEMES = {
  default: "ps1-gundam",
  list: [
    {
      id: "ps1-gundam",
      name: "PS1 Gundam",
      css: "themes/ps1-gundam/theme.css",
      parts: {},
      assets: {
        bgm: { menu: "assets/bgm/menu.mp3", about: "assets/bgm/about.mp3", shelf: "assets/bgm/shelf.mp3" },
        sfx: { select: "assets/sfx/select.mp3" },
        art: { menu: "assets/shelf/models.png", about: "assets/shelf/models.png" },
      },
    },
  ],
};

// Point the stylesheets at a theme: its own sheet, and any css/ parts it
// replaces (the rest go back to the originals). Also marks <html data-theme>.
window.THEMES.applyLinks = (theme) => {
  document.documentElement.dataset.theme = theme.id;
  const own = document.getElementById("themeCss");
  if (own && own.getAttribute("href") !== theme.css) own.setAttribute("href", theme.css);
  document.querySelectorAll("link[data-part]").forEach((l) => {
    if (!l.dataset.base) l.dataset.base = l.getAttribute("href");
    const want = (theme.parts || {})[l.dataset.part] || l.dataset.base;
    if (l.getAttribute("href") !== want) l.setAttribute("href", want);
  });
};

// The saved theme (or the default), applied now
(() => {
  const T = window.THEMES;
  let saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  T.current = T.list.find((t) => t.id === saved) || T.list.find((t) => t.id === T.default) || T.list[0];
  T.applyLinks(T.current);
})();
