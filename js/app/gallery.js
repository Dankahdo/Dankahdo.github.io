/* gallery.js: the full-screen photo gallery (App.gallery), styled after the
   stage select in the reference game. The photo in focus sits in a glowing
   frame in the middle, sharp enough to see details; its neighbours tilt away on
   either side as chunky PS1 textures. Moving on turns the whole row like a
   carousel: the next photo rotates into the middle and sharpens as it arrives.

   App.gallery.open({ title, photos: [{ tex, src, caption? }], start, onClose })
   The photos come from the importers' gallery folders (Set-Gallery in
   tools/shelf-common.ps1): tex is the PS1 texture, src the sharper copy. */
(() => {
  const { $, esc, sfx } = App;
  const root = $("#gallery");
  if (!root) {
    App.gallery = { open() {}, close() {}, isOpen: () => false };
    return;
  }

  const stage = $("#galleryStage");
  const thumbs = $("#galleryThumbs");
  const caption = $("#galleryCaption");
  const count = $("#galleryCount");
  const main = $("#main");
  let photos = [];
  let frames = [];
  let idx = 0;
  let title = "";
  let onClose = null;
  let lastFocus = null;
  let entering = 0;

  const altOf = (i) => `${title}, photo ${i + 1} of ${photos.length}${photos[i].caption ? `: ${photos[i].caption}` : ""}`;

  // A frame's place: how many steps it is from the photo in focus, the short way
  // round (with 5 photos, the last one sits just left of the first)
  const offsetOf = (i) => {
    const n = photos.length;
    let o = (((i - idx) % n) + n) % n;
    if (o > n / 2) o -= n;
    return o;
  };

  // Put every frame in its place. The CSS animates the change, which is what
  // turns the row; a frame wrapping round from one end to the other jumps there
  // unseen instead of sweeping across the front.
  const place = () => {
    frames.forEach((f, i) => {
      const o = offsetOf(i);
      if (f.dataset.o === undefined || Math.abs(o - +f.dataset.o) > 1) f.classList.add("is-jumping");
      f.dataset.o = o;
      f.style.setProperty("--o", o);
      f.style.setProperty("--a", Math.abs(o));
      f.classList.toggle("is-current", o === 0);
      f.classList.toggle("is-away", Math.abs(o) > 1);
      // Only the photo in focus and its neighbours load their sharp copy
      const full = f.querySelector(".gallery__full");
      if (Math.abs(o) <= 1 && !full.getAttribute("src")) full.src = full.dataset.src;
      full.alt = o === 0 ? altOf(i) : "";
    });
    void stage.offsetWidth; // apply the jumps before transitions come back on
    frames.forEach((f) => f.classList.remove("is-jumping"));
    caption.textContent = photos[idx].caption || "";
    count.textContent = `PHOTO ${idx + 1} / ${photos.length}`;
    thumbs.querySelectorAll(".gallery__thumb").forEach((t, i) => t.setAttribute("aria-current", i === idx ? "true" : "false"));
  };

  // Turn to photo i. Buttons already make the press sound (audio.js), so only
  // keys, the wheel, swipes and frame clicks ask for it here.
  const go = (i, sound = false) => {
    const n = photos.length;
    if (n < 2) return;
    const to = ((i % n) + n) % n;
    if (to === idx) return;
    idx = to;
    place();
    if (sound) sfx.play();
  };

  const open = ({ title: t = "", photos: list = [], start = 0, onClose: done = null } = {}) => {
    if (!list.length) return;
    // Opened again while the last one was still cutting out: put that away first
    if (root.classList.contains("is-leaving")) finish();
    photos = list;
    title = t;
    onClose = done;
    idx = Math.min(Math.max(start, 0), list.length - 1);
    lastFocus = document.activeElement;
    $("#galleryName").textContent = title;
    stage.innerHTML =
      list.map((p, i) =>
        `<div class="gallery__frame" data-i="${i}">` +
          `<img class="gallery__tex ps1-tex" src="${esc(p.tex || p.src)}" alt="" draggable="false" />` +
          `<img class="gallery__full" data-src="${esc(p.src || p.tex)}" alt="" draggable="false" />` +
        `</div>`
      ).join("") +
      // The yellow pointers between the frames, as in the reference
      '<span class="gallery__arrow gallery__arrow--prev" aria-hidden="true"></span><span class="gallery__arrow gallery__arrow--next" aria-hidden="true"></span>' +
      // The HUD gauge the first photo opens out of (only shown during the entrance)
      '<div class="gallery__port" aria-hidden="true"><span class="gallery__port-ticks"></span><span class="gallery__port-ring"></span><span class="gallery__port-arc"></span><span class="gallery__port-arc"></span><span class="gallery__port-core"></span></div>';
    frames = [...stage.querySelectorAll(".gallery__frame")];
    // The sharp copy replaces the texture only once it has loaded (if it never
    // does, e.g. offline, the texture just stays)
    frames.forEach((f) => f.querySelector(".gallery__full").addEventListener("load", () => f.classList.add("has-full"), { once: true }));
    thumbs.innerHTML = list
      .map((p, i) => `<button type="button" class="gallery__thumb" data-i="${i}" style="--n:${i}" aria-label="Photo ${i + 1}${p.caption ? `: ${esc(p.caption)}` : ""}"><img class="ps1-tex" src="${esc(p.tex || p.src)}" alt="" draggable="false" /></button>`)
      .join("");
    root.classList.toggle("is-single", list.length < 2);
    root.hidden = false;
    if (main) main.inert = true; // everything behind is out of reach while it's open
    document.body.classList.add("has-gallery");
    // The entrance (see gallery.css). It comes off again once it has played,
    // or turning to the next photo would replay the drop-in on it.
    clearTimeout(entering);
    root.classList.remove("is-entering");
    void root.offsetWidth;
    root.classList.add("is-entering");
    entering = setTimeout(() => root.classList.remove("is-entering"), App.reduceMotion() ? 0 : App.theme.ms("--t-gallery-enter", 1700));
    place();
    (list.length > 1 ? $("#galleryNext") : $("#galleryClose")).focus({ preventScroll: true });
  };

  // The exit: a transmission cutting out (see gallery.css). Static bursts in,
  // the picture tears into bands, then a scan bar wipes it off top to bottom.
  // The static is real noise, drawn once: rows of random grey with the odd
  // bright streak and cyan speck, like a lost signal.
  let leaving = 0;
  let staticReady = false;
  const makeStatic = () => {
    staticReady = true;
    const w = 160;
    const h = 100;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    const g = c.getContext("2d");
    if (!g) return;
    const img = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const row = Math.random() < 0.08 ? 1.6 : 0.55 + Math.random() * 0.5; // streaky rows
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const v = Math.min(255, Math.random() * 255 * row);
        const cyan = Math.random() < 0.06;
        img.data[i] = cyan ? v * 0.45 : v;
        img.data[i + 1] = v;
        img.data[i + 2] = cyan ? 255 : v;
        img.data[i + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    root.style.setProperty("--gal-static", `url("${c.toDataURL()}")`);
  };
  const staticLayer = document.createElement("div");
  staticLayer.className = "gallery__static";
  staticLayer.setAttribute("aria-hidden", "true");
  root.append(staticLayer);

  const close = () => {
    if (root.hidden || root.classList.contains("is-leaving")) return;
    if (App.reduceMotion()) return finish();
    if (!staticReady) makeStatic();
    clearTimeout(entering);
    root.classList.remove("is-entering");
    root.classList.add("is-leaving");
    leaving = setTimeout(finish, App.theme.ms("--t-gallery-exit", 560)); // the theme's length for it
  };

  // Actually put it away (straight away when leaving the shelf, e.g. the back button)
  const finish = () => {
    clearTimeout(leaving);
    root.classList.remove("is-leaving");
    if (root.hidden) return;
    root.hidden = true;
    if (main) main.inert = false;
    document.body.classList.remove("has-gallery");
    stage.innerHTML = "";
    thumbs.innerHTML = "";
    frames = [];
    const done = onClose;
    onClose = null;
    if (done) done();
    else lastFocus?.focus?.({ preventScroll: true });
  };

  $("#galleryClose").addEventListener("click", close);
  $("#galleryPrev").addEventListener("click", () => go(idx - 1));
  $("#galleryNext").addEventListener("click", () => go(idx + 1));
  thumbs.addEventListener("click", (e) => {
    const t = e.target.closest(".gallery__thumb");
    if (t) go(+t.dataset.i);
  });
  // Clicking a side frame turns to it, like the side panels in the reference
  let swiped = false;
  stage.addEventListener("click", (e) => {
    if (swiped) return void (swiped = false);
    const f = e.target.closest(".gallery__frame");
    if (f && !f.classList.contains("is-current")) go(+f.dataset.i, true);
  });
  // Swipe sideways on a touch screen
  let downX = null;
  stage.addEventListener("pointerdown", (e) => { downX = e.clientX; });
  stage.addEventListener("pointerup", (e) => {
    if (downX === null) return;
    const dx = e.clientX - downX;
    downX = null;
    if (Math.abs(dx) < 40) return;
    swiped = true;
    go(idx + (dx < 0 ? 1 : -1), true);
  });

  // Keys stay inside the gallery: arrows turn it, Esc/Backspace closes it (and
  // the shelf behind doesn't also go up a floor), Tab cycles its own buttons
  root.addEventListener("keydown", (e) => {
    const k = e.key;
    // While it's cutting out, keys do nothing (and still don't reach the shelf)
    if (root.classList.contains("is-leaving")) {
      if (k !== "Tab") e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (k === "ArrowLeft" || k === "ArrowUp" || k === "PageUp") go(idx - 1, true);
    else if (k === "ArrowRight" || k === "ArrowDown" || k === "PageDown") go(idx + 1, true);
    else if (k === "Home") go(0, true);
    else if (k === "End") go(photos.length - 1, true);
    else if (k === "Escape" || k === "Backspace") {
      sfx.play();
      close();
    } else if (k === "Tab") {
      const list = [...root.querySelectorAll("button")].filter((b) => b.offsetParent !== null && getComputedStyle(b).visibility !== "hidden");
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) last.focus();
      else if (!e.shiftKey && document.activeElement === last) first.focus();
      else return;
    } else return;
    e.preventDefault();
    e.stopPropagation();
  });

  // The wheel turns it too (one notch, one photo), never the shelf behind
  let wheelSum = 0;
  let wheelReady = 0;
  root.addEventListener("wheel", (e) => {
    e.preventDefault();
    e.stopPropagation();
    const now = performance.now();
    if (now < wheelReady) return void (wheelSum = 0);
    const raw = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const d = e.deltaMode === 1 ? raw * 40 : e.deltaMode === 2 ? raw * 800 : raw;
    if (Math.sign(d) !== Math.sign(wheelSum)) wheelSum = 0;
    wheelSum += d;
    if (Math.abs(wheelSum) < 50) return;
    go(idx + Math.sign(wheelSum), true);
    wheelSum = 0;
    wheelReady = now + 250;
  }, { passive: false });

  // Leaving the shelf (e.g. the browser's back button) closes it at once
  addEventListener("hashchange", finish);

  App.gallery = { open, close, isOpen: () => !root.hidden };
})();
