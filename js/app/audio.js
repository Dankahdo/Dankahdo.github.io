/* audio.js: the button sound (App.sfx), per-screen music (App.bgm), the two
   sound switches on the menu, and which presses make the sound. */
(() => {
  const { $ } = App;

  /* ---------- Sound effects ----------
     The menu "select" sound, played when something is pressed or chosen.
     Web Audio plays it instantly and can overlap rapid presses; it needs the
     site to be served (npm start). Opened straight from disk, it falls back to
     plain <audio> elements. Browsers only allow sound after the visitor's first
     click or key press, which is always the case here. */
  const sfx = (() => {
    // The sound is the theme's (themes/themes.js: assets.sfx.select)
    let SRC = App.theme.asset("sfx.select");
    const VOLUME = 0.55;
    let on = true;
    try { on = localStorage.getItem("sfx") !== "off"; } catch (e) {}
    let ctx = null, buffer = null, started = false;
    const pool = Array.from({ length: 4 }, () => {
      const a = new Audio(SRC);
      a.preload = "auto";
      a.volume = VOLUME;
      return a;
    });
    let next = 0;
    const load = () =>
      fetch(SRC)
        .then((r) => r.arrayBuffer())
        .then((data) => ctx.decodeAudioData(data))
        .then((b) => (buffer = b))
        .catch(() => (ctx = null));
    // Set up Web Audio on the first interaction (browsers require a user gesture)
    const start = () => {
      if (started) return;
      started = true;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC || location.protocol === "file:") return;
      ctx = new AC();
      load();
    };
    // A new theme can bring its own sound
    addEventListener("themechange", () => {
      const src = App.theme.asset("sfx.select");
      if (!src || src === SRC) return;
      SRC = src;
      pool.forEach((a) => (a.src = SRC));
      buffer = null;
      if (ctx) load();
    });
    const play = () => {
      if (!on) return;
      if (ctx && buffer) {
        if (ctx.state === "suspended") ctx.resume();
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = VOLUME;
        src.buffer = buffer;
        src.connect(gain).connect(ctx.destination);
        src.start();
        return;
      }
      const a = pool[next++ % pool.length];
      a.currentTime = 0;
      a.play().catch(() => {});
    };
    const set = (value) => {
      on = value;
      try { localStorage.setItem("sfx", on ? "on" : "off"); } catch (e) {}
    };
    addEventListener("pointerdown", start, { once: true, capture: true });
    addEventListener("keydown", start, { once: true, capture: true });
    return { play, set, get on() { return on; } };
  })();

  /* ---------- Background music ----------
     One looping track per screen. Changing screens fades the old track out and
     starts the new one from the top, like the game. Browsers only allow music
     after the visitor's first click or key press, so it starts then. Tracks
     stream as they play rather than downloading up front. */
  const bgm = (() => {
    // Each screen's track is the theme's (themes/themes.js: assets.bgm.<screen>)
    const trackOf = (id) => App.theme.asset(`bgm.${id}`);
    const VOLUME = 0.35;
    const FADE_MS = 600;
    let on = true;
    try { on = localStorage.getItem("bgm") !== "off"; } catch (e) {}
    let unlocked = false;
    let want = null; // the screen whose music should play
    let current = null; // { src, el } that's playing (or paused while the tab is hidden)
    const els = {}; // one <audio> per track file
    const audio = (src) => {
      if (!els[src]) {
        els[src] = new Audio(src);
        els[src].loop = true;
        els[src].preload = "auto";
      }
      return els[src];
    };
    const fades = new Map();
    const fade = (el, to, done) => {
      clearInterval(fades.get(el));
      const from = el.volume;
      const t0 = performance.now();
      fades.set(el, setInterval(() => {
        const k = Math.min(1, (performance.now() - t0) / FADE_MS);
        el.volume = from + (to - from) * k;
        if (k === 1) {
          clearInterval(fades.get(el));
          if (done) done();
        }
      }, 30));
    };
    const stop = () => {
      if (!current) return;
      const el = current.el;
      fade(el, 0, () => el.pause());
      current = null;
    };
    const sync = () => {
      const src = want && trackOf(want);
      if (!on || !unlocked || !src) return stop();
      if (current?.src === src) return;
      stop();
      const el = audio(src);
      clearInterval(fades.get(el));
      el.currentTime = 0;
      el.volume = 0;
      el.play().then(() => fade(el, VOLUME)).catch(() => {});
      current = { src, el };
    };
    // A new theme fades into its own music for this screen (if it has different music)
    addEventListener("themechange", sync);
    const unlock = () => {
      if (unlocked) return;
      unlocked = true;
      sync();
    };
    addEventListener("pointerdown", unlock, { capture: true });
    addEventListener("keydown", unlock, { capture: true });
    // Pause while the tab is in the background; carry on from the same spot after
    document.addEventListener("visibilitychange", () => {
      if (!current) return;
      if (document.hidden) current.el.pause();
      else current.el.play().catch(() => {});
    });
    return {
      play(id) { want = id; sync(); },
      set(value) {
        on = value;
        try { localStorage.setItem("bgm", on ? "on" : "off"); } catch (e) {}
        sync();
      },
      get on() { return on; },
    };
  })();

  // The two sound switches on the menu
  const soundToggle = (btn, label, ctl) => {
    const show = () => {
      btn.textContent = `${label}: ${ctl.on ? "On" : "Off"}`;
      btn.setAttribute("aria-pressed", ctl.on);
    };
    btn.addEventListener("click", () => {
      ctl.set(!ctl.on);
      show();
    });
    show();
  };
  soundToggle($("#sfxToggle"), "SFX", sfx);
  soundToggle($("#bgmToggle"), "BGM", bgm);

  // Any press of a link, button or shelf tile (mouse, touch, Enter or Space)
  document.addEventListener("click", (e) => {
    if (e.target.closest("a, button")) sfx.play();
  });
  // Changing the shelf's sort or status filter
  document.addEventListener("change", (e) => {
    if (e.target.matches("select")) sfx.play();
  });

  App.sfx = sfx;
  App.bgm = bgm;
})();
