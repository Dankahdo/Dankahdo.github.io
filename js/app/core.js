/* ============================================================
   core.js: the shared toolbox. Loaded first of the js/app/ files.

   How the scripts fit together: there's no build step, and ES modules don't
   work when index.html is opened straight from disk (file://), so each file
   is a plain script that adds its part to one global, window.App. index.html
   loads them in order, and a file only uses parts added by files before it:

     core     helpers (this file)
     theme    App.theme: the active theme (themes/themes.js), its assets and timings
     audio    App.sfx, App.bgm
     profile  fills the menu/profile text from SITE
     menu     App.menu
     gallery  App.gallery, the full-screen photo gallery (kits, events)
     volumes  App.volumes, the Manga Shelf's checklist of owned/missing volumes
     shelf/   model (the tree), tiles (tile markup), looks (the pop-out figures,
              App.looks), conveyor (page turns), case (display furniture: the Manga Shelf's
              bookcase, App.cases), case-show (a case coming out for a figure,
              App.cases.show), case-dvd (the anime floor's DVD cases,
              App.cases.STOW.tv), case-ps1 (the PS1/PS2 floors' cases,
              App.cases.STOW.ps1/ps2), case-disc (the Xbox 360/PS3 floors' cases,
              App.cases.STOW.x360/ps3), case-snes (the SNES floor's cartridge stand,
              App.cases.STOW.snes), case-ds (the DS floor's cases, App.cases.STOW.ds),
              screen (the select screen itself, App.shelf)
     router   switches screens; the last file, it starts everything

   Content lives in js/content.js (window.SITE) and the generated lists in
   js/data/ (window.SHELF_DATA), both loaded before these.
   ============================================================ */
window.App = (() => {
  const $ = (sel) => document.querySelector(sel);
  const esc = (s = "") =>
    String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  const ICONS = {
    github: '<path d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.89 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.6 9.6 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.68-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2z" fill="currentColor"/>',
    linkedin: '<path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9.75h4v11H3zM9.5 9.75h3.8v1.5h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1v5.45h-4v-4.83c0-1.15-.02-2.63-1.6-2.63-1.6 0-1.85 1.25-1.85 2.55v4.91h-4z" fill="currentColor"/>',
    x: '<path d="M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.37 5.78zm-1.08 16.17h1.7L7.4 4.74H5.58z" fill="currentColor"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="m3 7 9 6 9-6" fill="none" stroke="currentColor" stroke-width="2"/>',
    link: '<path d="M14 3h7v7M10 14 21 3M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  };
  const icon = (name, size = 20) =>
    `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${ICONS[name] || ICONS.link}</svg>`;

  // Checked each time (the visitor can change the setting while the page is open)
  const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  return { site: window.SITE, $, esc, icon, reduceMotion };
})();
