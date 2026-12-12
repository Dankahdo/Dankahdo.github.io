/* Dev Console: edits the hand-written lists, manages pictures and runs the
   import scripts, through tools/dev-server.js (npm run dev). Three tabs:
     Lists     edit MISC/*.txt, with a form that writes a correctly shaped line
     Pictures  every entry of a list with its picture; drop images to set one
               or to add gallery photos; delete or rename what's there
     Run       the import scripts and the tests
   Everything the scripts print shows in Output as it happens. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Same as Get-Key in tools/shelf-common.ps1: what file names are matched by
  const key = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  // A name Windows allows (same rule as the dev server)
  const safe = (s) => String(s || "").replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");

  // Every request carries X-Dev: the server refuses anything without it
  const api = (p, opts = {}) => fetch(`/api/${p}`, { ...opts, headers: { "X-Dev": "1", ...(opts.headers || {}) } });
  const apiJSON = async (p, opts) => {
    const res = await api(p, opts);
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `${res.status} ${res.statusText}`);
    return body;
  };

  let state = null; // the server's view: lists, picture folders, tasks

  // ---------- Status line and output ----------
  const status = (text, kind = "") => {
    const el = $("#status");
    el.textContent = text;
    el.className = `dev-status${kind ? ` is-${kind}` : ""}`;
  };
  const out = $("#out");
  const print = (text) => {
    out.textContent += text;
    out.scrollTop = out.scrollHeight;
  };
  $("#clearOut").addEventListener("click", () => (out.textContent = ""));

  // ---------- Running a script, with its output streamed ----------
  let busy = false;
  const setBusy = (on) => {
    busy = on;
    document.querySelectorAll("[data-task]").forEach((b) => (b.disabled = on));
    $("#saveImport").disabled = on;
    $("#picImport").disabled = on;
  };
  const run = async (task) => {
    if (busy) return false;
    setBusy(true);
    status(`Running ${task}…`, "busy");
    print(`${out.textContent ? "\n" : ""}`);
    let ok = false;
    try {
      const res = await api(`run/${encodeURIComponent(task)}`, { method: "POST" });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || res.statusText);
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = dec.decode(value, { stream: true });
        text += chunk;
        print(chunk);
      }
      ok = /exit code 0\]\s*$/.test(text);
      status(ok ? `${task} finished` : `${task} finished with problems: see Output`, ok ? "" : "bad");
    } catch (e) {
      print(`\n${e.message}\n`);
      status(`${task} failed: ${e.message}`, "bad");
    }
    setBusy(false);
    await refresh();
    return ok;
  };

  // ---------- Loading the server state and the site's data ----------
  // The generated lists are plain scripts (js/data/*.js); load them fresh after
  // every import so the Pictures tab shows the new result
  const DATA = ["anilist", "letterboxd", "models", "manga-shelf", "games", "events"];
  const loadData = () => {
    window.SHELF_DATA = {};
    document.querySelectorAll("script[data-shelf]").forEach((s) => s.remove());
    const t = Date.now();
    return Promise.all(DATA.map((name) => new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = `../js/data/${name}.js?t=${t}`;
      s.dataset.shelf = name;
      s.onload = s.onerror = resolve;
      document.head.append(s);
    })));
  };
  const refresh = async () => {
    const [s] = await Promise.all([apiJSON("state"), loadData()]);
    state = s;
    renderPictures();
  };

  // ---------- Tabs ----------
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const showTab = (btn) => {
    tabs.forEach((b) => {
      const on = b === btn;
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
      $(`#${b.getAttribute("aria-controls")}`).hidden = !on;
    });
    // The address remembers the tab (/dev/#pictures), so reloads and bookmarks land on it
    history.replaceState(null, "", `#${btn.id.replace("tabbtn-", "")}`);
  };
  tabs.forEach((b, i) => {
    b.addEventListener("click", () => showTab(b));
    b.addEventListener("keydown", (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      const next = tabs[(i + step + tabs.length) % tabs.length];
      next.focus();
      showTab(next);
    });
  });

  // =====================================================================
  // LISTS
  // =====================================================================
  // One form per list; each field becomes one [bracket] of the line. Brackets
  // typed into a field are dropped (they'd end the field early), except in the
  // last one, which the importers read up to the end of the line.
  const FORMS = {
    "model-kits": {
      label: "Model kits",
      fields: [
        { k: "grade", label: "Grade", options: ["HG", "RG", "MG", "PG", "EG", "SD", "HGUC", "HGCE", "HGFC", "MGEX", "RE/100", "FM"], required: true },
        { k: "name", label: "Kit name", required: true },
        { k: "date", label: "Finished", type: "date", hint: "Empty = in progress / backlog" },
        { k: "thoughts", label: "Thoughts", wide: true },
      ],
    },
    games: {
      label: "Games",
      fields: [
        { k: "console", label: "Console", options: ["PS1", "PS2", "PS3", "360", "SNES", "GB", "DS", "Steam"], required: true },
        { k: "title", label: "Title", placeholder: "e.g. Doom (1993)", required: true },
        { k: "status", label: "Status", options: ["Playing", "Beaten", "100%", "On Hold", "Backlog", "Dropped", "Favorite", "Multiplayer", "Complete", "Unfinished"] },
        { k: "score", label: "Score (0-10)", type: "number", min: 0, max: 10, step: 0.5 },
        { k: "thoughts", label: "Thoughts", wide: true },
      ],
    },
    events: {
      label: "Events",
      fields: [
        { k: "date", label: "Date", type: "date" },
        { k: "name", label: "Name", required: true },
        { k: "where", label: "Where" },
        { k: "thoughts", label: "Thoughts", wide: true },
      ],
    },
    "manga-shelf": {
      label: "Manga shelf",
      fields: [
        { k: "title", label: "Title or MAL ID", placeholder: "as on the Manga floor", required: true },
        { k: "volumes", label: "Volumes", placeholder: "e.g. 1-11, or 1-11 of 20" },
        { k: "thoughts", label: "Thoughts", wide: true },
      ],
    },
  };
  const edits = {}; // unsaved text per list
  let listName = "model-kits";

  const listText = $("#listText");
  const isDirty = (name) => edits[name] !== undefined && edits[name] !== state.lists[name].text.replace(/\r\n/g, "\n");
  const renderListPicker = () => {
    $("#listPicker").innerHTML = Object.entries(FORMS)
      .map(([name, f]) => `<button type="button" data-list="${name}" aria-pressed="${name === listName}" class="${isDirty(name) ? "is-dirty" : ""}">${esc(f.label)}</button>`)
      .join("");
  };
  const showList = (name) => {
    if (edits[listName] === undefined || !isDirty(listName)) delete edits[listName];
    listName = name;
    const l = state.lists[name];
    listText.value = edits[name] ?? l.text.replace(/\r\n/g, "\n");
    $("#listLabel").textContent = l.file;
    const f = FORMS[name];
    $("#lineFields").innerHTML = f.fields
      .map((fd) => {
        const id = `f-${fd.k}`;
        const input = fd.options
          ? `<input id="${id}" name="${fd.k}" list="${id}-list"${fd.required ? " required" : ""} /><datalist id="${id}-list">${fd.options.map((o) => `<option value="${esc(o)}"></option>`).join("")}</datalist>`
          : `<input id="${id}" name="${fd.k}" type="${fd.type || "text"}"${fd.min !== undefined ? ` min="${fd.min}" max="${fd.max}" step="${fd.step}"` : ""}${fd.placeholder ? ` placeholder="${esc(fd.placeholder)}"` : ""}${fd.required ? " required" : ""} />`;
        return `<label class="${fd.wide ? "is-wide" : ""}" for="${id}">${esc(fd.label)}${input}${fd.hint ? `<span class="dev-hint">${esc(fd.hint)}</span>` : ""}</label>`;
      })
      .join("");
    $("#lineHint").textContent = "";
    showListState();
    renderListPicker();
  };
  const showListState = () => {
    const el = $("#listState");
    const dirty = isDirty(listName);
    el.textContent = dirty ? "Unsaved changes" : "Saved";
    el.className = `dev-hint ${dirty ? "is-bad" : "is-good"}`;
  };
  listText.addEventListener("input", () => {
    edits[listName] = listText.value;
    showListState();
    renderListPicker();
  });
  $("#listPicker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-list]");
    if (b) showList(b.dataset.list);
  });

  // The form writes one line and adds it after the last line of the list
  $("#lineForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = FORMS[listName];
    const data = new FormData(e.target);
    const last = f.fields.length - 1;
    const parts = f.fields.map((fd, i) => {
      let v = String(data.get(fd.k) || "").replace(/\s+/g, " ").trim();
      if (i < last) v = v.replace(/[[\]]/g, "");
      return `[${v}]`;
    });
    const line = parts.join(" ");
    const text = listText.value.replace(/\s*$/, "");
    listText.value = `${text}\n${line}\n`;
    edits[listName] = listText.value;
    listText.scrollTop = listText.scrollHeight;
    e.target.reset();
    const hint = $("#lineHint");
    hint.textContent = `Added: ${line} (not saved yet)`;
    hint.className = "dev-hint is-good";
    showListState();
    renderListPicker();
    e.target.querySelector("input")?.focus();
  });

  const saveList = async () => {
    const name = listName;
    try {
      await apiJSON(`lists/${name}`, { method: "PUT", body: listText.value, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      state.lists[name].text = listText.value;
      delete edits[name];
      status(`Saved ${state.lists[name].file}`);
      showListState();
      renderListPicker();
      return true;
    } catch (e) {
      status(`Couldn't save: ${e.message}`, "bad");
      return false;
    }
  };
  $("#saveList").addEventListener("click", saveList);
  $("#saveImport").addEventListener("click", async () => {
    if (await saveList()) await run(state.lists[listName].task);
  });
  // Ctrl+S saves the list being edited
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && !$("#tab-lists").hidden) {
      e.preventDefault();
      saveList();
    }
  });
  addEventListener("beforeunload", (e) => {
    if (Object.keys(FORMS).some(isDirty)) e.preventDefault();
  });

  // =====================================================================
  // PICTURES
  // =====================================================================
  // Which data lists each set of entries comes from, the picture folder its
  // pictures go in, and the importer that turns them into textures. Galleries
  // are only read by the importers that support them (models, events).
  const PICS = [
    { id: "models", label: "Model kits", kind: "models", task: "models", gallery: true, lists: ["models"] },
    { id: "events", label: "Events", kind: "events", task: "events", gallery: true, lists: ["events"] },
    { id: "games", label: "Games", kind: "games", task: "games", gallery: false, lists: (d) => Object.keys(d).filter((k) => k.startsWith("games")) },
    { id: "movies", label: "Movies", kind: "movies", task: "letterboxd", gallery: false, lists: ["movies"] },
    { id: "anime", label: "Anime", kind: "anime", task: "anilist", gallery: false, lists: ["anime"] },
    { id: "manga", label: "Manga", kind: "manga", task: "anilist", gallery: false, lists: ["manga"] },
  ];
  let pic = PICS[0];
  let shown = 60;
  const PAGE = 60;

  const entriesOf = (p) => {
    const d = window.SHELF_DATA || {};
    const names = typeof p.lists === "function" ? p.lists(d) : p.lists;
    return names.flatMap((n) => (d[n] || []).map((e) => ({ ...e, list: n })));
  };
  // A picture file's name without ".cutout" and the extension
  const baseOf = (file) => file.replace(/\.[^.]+$/, "").replace(/\.cutout$/i, "");
  const srcUrl = (kind, file, folder) => `../assets/shelf/source/${encodeURIComponent(kind)}/${folder ? `${encodeURIComponent(folder)}/` : ""}${encodeURIComponent(file)}`;
  const thumbUrl = (e) => (e.image ? (e.cover ? e.image : `../${e.image}`) : "");
  const sourceKind = (e) => (e.image && !e.cover ? "mine" : e.cover ? "cover" : "none");

  const renderPicPicker = () => {
    $("#picPicker").innerHTML = PICS.map((p) => `<button type="button" data-pic="${p.id}" aria-pressed="${p === pic}">${esc(p.label)}</button>`).join("");
    $("#picFolder").textContent = `assets/shelf/source/${pic.kind}/`;
    $("#picGalleryHint").hidden = !pic.gallery;
  };
  $("#picPicker").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pic]");
    if (!b) return;
    pic = PICS.find((p) => p.id === b.dataset.pic);
    shown = PAGE;
    renderPicPicker();
    renderPictures();
  });

  const renderPictures = () => {
    if (!state) return;
    const folder = state.pictures[pic.kind] || { files: [], folders: {} };
    const q = key($("#picSearch").value);
    const missing = $("#picMissing").checked;
    const all = entriesOf(pic);
    const list = all.filter((e) => (!q || key(e.title).includes(q)) && (!missing || sourceKind(e) === "none"));
    $("#picCount").textContent = `${list.length} of ${all.length} entries · ${all.filter((e) => sourceKind(e) === "none").length} without a picture`;
    $("#picGrid").innerHTML = list.slice(0, shown).map((e, i) => {
      const k = key(e.title);
      const files = folder.files.filter((f) => key(baseOf(f)) === k);
      const galName = Object.keys(folder.folders).find((f) => key(f) === k);
      const gal = galName ? folder.folders[galName] : [];
      const src = sourceKind(e);
      const chip = { mine: "Your picture", cover: "Remote cover", none: "No picture" }[src];
      const thumb = thumbUrl(e);
      return `<article class="dev-card" data-i="${i}" data-title="${esc(e.title)}">
        <div class="dev-thumb">${thumb ? `<img src="${esc(thumb)}" alt="" referrerpolicy="no-referrer" loading="lazy" />` : "?"}</div>
        <div class="dev-card__body">
          <div class="dev-card__title" title="${esc(e.title)}">${esc(e.title)}</div>
          ${e.list !== pic.id && e.list.startsWith("games") ? `<div class="dev-card__sub">${esc(e.list.replace(/^games/, ""))}</div>` : ""}
          <div class="dev-chips"><span class="dev-chip dev-chip--${src}">${chip}</span>${e.gallery?.length ? `<span class="dev-chip dev-chip--gallery">Gallery: ${e.gallery.length}</span>` : ""}</div>
          ${files.length || gal.length ? `<div class="dev-files">
            ${files.map((f) => `<div class="dev-file"><img src="${esc(srcUrl(pic.kind, f))}" alt="" loading="lazy" /><span title="${esc(f)}">${esc(f)}</span><button type="button" class="dev-btn dev-btn--small dev-btn--danger" data-del="${esc(f)}" aria-label="Delete ${esc(f)}">Delete</button></div>`).join("")}
            ${gal.map((f) => `<div class="dev-file"><img src="${esc(srcUrl(pic.kind, f, galName))}" alt="" loading="lazy" /><span title="${esc(f)}">${esc(galName)}/${esc(f)}</span><button type="button" class="dev-btn dev-btn--small" data-rename="${esc(f)}" data-folder="${esc(galName)}" aria-label="Caption for ${esc(f)}">Caption</button><button type="button" class="dev-btn dev-btn--small dev-btn--danger" data-del="${esc(f)}" data-folder="${esc(galName)}" aria-label="Delete ${esc(f)}">Delete</button></div>`).join("")}
          </div>` : ""}
          <div class="dev-card__actions">
            <label class="dev-btn dev-btn--small">${files.length ? "Replace picture" : "Set picture"}<input type="file" accept="image/*" data-set /></label>
            ${pic.gallery ? `<label class="dev-btn dev-btn--small dev-btn--accent">Add photos<input type="file" accept="image/*" multiple data-add /></label>` : ""}
            <label class="dev-check"><input type="checkbox" data-cutout /> Remove white background</label>
          </div>
        </div>
      </article>`;
    }).join("") || `<p class="dev-hint">Nothing here${q || missing ? " matches" : " yet: add some to the list first"}.</p>`;
    $("#picMore").hidden = list.length <= shown;
  };
  $("#picSearch").addEventListener("input", () => { shown = PAGE; renderPictures(); });
  $("#picMissing").addEventListener("change", () => { shown = PAGE; renderPictures(); });
  $("#picMore").addEventListener("click", () => { shown += PAGE; renderPictures(); });
  $("#picImport").addEventListener("click", () => run(pic.task));

  const extOf = (file) => (/\.(png|jpe?g|gif|bmp|webp)$/i.exec(file.name)?.[0] || { "image/png": ".png", "image/jpeg": ".jpg", "image/webp": ".webp", "image/gif": ".gif" }[file.type] || ".png").toLowerCase();
  const upload = (file, name, folder) =>
    apiJSON(`pictures/${pic.kind}?name=${encodeURIComponent(name)}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`, {
      method: "PUT", body: file, headers: { "Content-Type": file.type || "application/octet-stream" },
    });
  const remove = (name, folder) =>
    apiJSON(`pictures/${pic.kind}?name=${encodeURIComponent(name)}${folder ? `&folder=${encodeURIComponent(folder)}` : ""}`, { method: "DELETE" });
  const afterChange = async (what) => {
    status(what);
    if ($("#picAuto").checked) await run(pic.task);
    else await refresh();
  };

  // Set (or replace) an entry's single picture: named after the entry, and any
  // older picture of it removed so the two don't compete
  const setPicture = async (title, file, cutout) => {
    const folder = state.pictures[pic.kind];
    const old = folder.files.filter((f) => key(baseOf(f)) === key(title));
    const name = `${safe(title)}${cutout ? ".cutout" : ""}${extOf(file)}`;
    for (const f of old) if (f !== name) await remove(f);
    await upload(file, name);
    await afterChange(`Saved ${pic.kind}/${name}`);
  };
  // Add photos to an entry's gallery folder, numbered after the ones already there
  const addPhotos = async (title, files, cutout) => {
    const folder = state.pictures[pic.kind];
    const galName = Object.keys(folder.folders).find((f) => key(f) === key(title)) || safe(title);
    const existing = folder.folders[galName] || [];
    let n = existing.reduce((m, f) => Math.max(m, parseInt(f, 10) || 0), 0);
    for (const file of files) {
      n++;
      await upload(file, `${String(n).padStart(2, "0")}${cutout ? ".cutout" : ""}${extOf(file)}`, galName);
    }
    await afterChange(`Added ${files.length} photo${files.length === 1 ? "" : "s"} to ${pic.kind}/${galName}/`);
  };

  const grid = $("#picGrid");
  const cardOf = (el) => el.closest(".dev-card");
  const withCard = async (card, job) => {
    card.classList.add("is-busy");
    try { await job(); } catch (e) { status(e.message, "bad"); print(`\n${e.message}\n`); }
    card.classList.remove("is-busy");
  };
  grid.addEventListener("change", (e) => {
    const card = cardOf(e.target);
    if (!card || !e.target.files?.length) return;
    const cutout = card.querySelector("[data-cutout]").checked;
    const title = card.dataset.title;
    if (e.target.matches("[data-set]")) withCard(card, () => setPicture(title, e.target.files[0], cutout));
    if (e.target.matches("[data-add]")) withCard(card, () => addPhotos(title, [...e.target.files], cutout));
  });
  grid.addEventListener("click", (e) => {
    const card = cardOf(e.target);
    const del = e.target.closest("[data-del]");
    const ren = e.target.closest("[data-rename]");
    if (del && confirm(`Delete ${del.dataset.folder ? `${del.dataset.folder}/` : ""}${del.dataset.del}?`)) {
      withCard(card, async () => {
        await remove(del.dataset.del, del.dataset.folder);
        await afterChange(`Deleted ${del.dataset.del}`);
      });
    }
    if (ren) {
      // A gallery photo's caption is the words after its number
      const file = ren.dataset.rename;
      const num = /^\d+/.exec(file)?.[0] || "";
      const cut = /\.cutout\./i.test(file) ? ".cutout" : "";
      const ext = /\.[^.]+$/.exec(file)?.[0] || "";
      const now = baseOf(file).replace(/^[\d\s._-]+/, "");
      const caption = prompt("Caption for this photo (empty for none):", now);
      if (caption === null) return;
      const to = `${num}${caption.trim() ? ` ${safe(caption).replace(/^[\d\s._-]+/, "")}` : ""}${cut}${ext}`;
      if (to === file) return;
      withCard(card, async () => {
        await apiJSON(`rename/${pic.kind}?folder=${encodeURIComponent(ren.dataset.folder)}&from=${encodeURIComponent(file)}&to=${encodeURIComponent(to)}`, { method: "POST" });
        await afterChange(`Renamed to ${to}`);
      });
    }
  });
  // Drop images on a card: one makes the picture, several (or onto a gallery
  // list with Shift held) go into the gallery
  grid.addEventListener("dragover", (e) => {
    const card = cardOf(e.target);
    if (!card || !e.dataTransfer.types.includes("Files")) return;
    e.preventDefault();
    grid.querySelectorAll(".is-drop").forEach((c) => c !== card && c.classList.remove("is-drop"));
    card.classList.add("is-drop");
  });
  grid.addEventListener("dragleave", (e) => {
    const card = cardOf(e.target);
    if (card && !card.contains(e.relatedTarget)) card.classList.remove("is-drop");
  });
  grid.addEventListener("drop", (e) => {
    const card = cardOf(e.target);
    if (!card) return;
    e.preventDefault();
    card.classList.remove("is-drop");
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|gif|bmp|webp)$/i.test(f.name));
    if (!files.length) return status("Only images can be dropped here", "bad");
    const cutout = card.querySelector("[data-cutout]").checked;
    const title = card.dataset.title;
    if (pic.gallery && (files.length > 1 || e.shiftKey)) withCard(card, () => addPhotos(title, files, cutout));
    else withCard(card, () => setPicture(title, files[0], cutout));
  });
  // Dropping a file anywhere else shouldn't make the browser open it
  addEventListener("dragover", (e) => e.preventDefault());
  addEventListener("drop", (e) => e.preventDefault());

  // =====================================================================
  // RUN
  // =====================================================================
  const TASK_INFO = {
    anilist: ["AniList import", "Anime + manga from MISC/anilist exports (covers cached; new ones looked up). Also refreshes the manga shelf."],
    letterboxd: ["Letterboxd import", "Movies from the newest export in MISC/letterbox exports (posters cached; new ones looked up on Wikipedia)."],
    models: ["Model kits import", "MISC/model-kits.txt and the pictures / galleries in source/models."],
    games: ["Games import", "MISC/games.txt; new covers are looked up on Wikipedia."],
    events: ["Events import", "MISC/events.txt and the pictures / galleries in source/events."],
    "manga-shelf": ["Manga shelf import", "MISC/manga-shelf.txt, matched against the manga list."],
    test: ["Run the tests", "npm test: walks every floor of the site in headless Chrome."],
  };
  const renderTasks = () => {
    $("#taskList").innerHTML = state.tasks
      .map((t) => {
        const [name, info] = TASK_INFO[t] || [t, ""];
        return `<div class="dev-task"><button type="button" class="dev-btn${t === "test" ? "" : " dev-btn--accent"}" data-task="${t}">${esc(name)}</button><p>${esc(info)}</p></div>`;
      })
      .join("");
  };
  $("#taskList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-task]");
    if (b) run(b.dataset.task);
  });

  // ---------- Start ----------
  (async () => {
    try {
      await refresh();
    } catch (e) {
      $("#offline").hidden = false;
      status("Not connected", "bad");
      return;
    }
    $("#app").hidden = false;
    status(state.running ? `"${state.running}" is running…` : "Connected to the dev server", state.running ? "busy" : "");
    renderTasks();
    renderPicPicker();
    showList(listName);
    renderPictures();
    const tab = tabs.find((b) => b.id === `tabbtn-${location.hash.slice(1)}`);
    if (tab) showTab(tab);
  })();
})();
