/* volumes.js: the volume checklist (App.volumes), a full-screen panel over the
   Manga Shelf showing every volume of one series: the ones on my shelf lit up
   like spines, the missing ones as empty dashed slots. Opened by the info bar's
   VOLUMES button (or V) in shelf/screen.js.

   App.volumes.open({ title, volumes, onClose })
   `volumes` comes from the importer (tools/manga-shelf-import.ps1):
     own      "1-3, 5"  the volumes I have
     missing  "4, 6-7"  the ones I don't (left out when there are none)
     have / lack        how many that is
     total              how many are out (left out when it isn't known) */
(() => {
  const { $, sfx } = App;
  const root = $("#volumes");
  // The short count for tiles and badges: "70/116", or "70" with no known total
  const count = (v) => (v.total ? `${v.have}/${v.total}` : `${v.have}`);
  const isComplete = (v) => !!v.total && !v.lack;
  if (!root) {
    App.volumes = { open() {}, close() {}, count, isComplete };
    return;
  }

  const grid = $("#volumesGrid");
  const main = $("#main");
  let onClose = null;

  // "1-3, 5" -> [1, 2, 3, 5]
  const expand = (text) =>
    (text || "").split(",").filter((p) => p.trim()).flatMap((part) => {
      const [a, b = a] = part.split("-").map(Number);
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    });

  const open = ({ title = "", volumes: v, onClose: done = null } = {}) => {
    if (!v) return;
    onClose = done;
    const all = [...expand(v.own).map((n) => [n, true]), ...expand(v.missing).map((n) => [n, false])].sort((a, b) => a[0] - b[0]);
    $("#volumesName").textContent = title;
    $("#volumesHave").textContent = v.total ? `${v.have} of ${v.total} owned` : `${v.have} owned`;
    $("#volumesMissing").textContent = v.lack
      ? `Missing ${v.lack}: ${v.missing}`
      : isComplete(v) ? "Complete set!" : "No gaps so far";
    root.classList.toggle("is-complete", isComplete(v));
    root.style.setProperty("--have", v.have / all.length);
    grid.innerHTML = all
      .map(([n, own]) => `<li class="volumes__vol${own ? " is-owned" : ""}"><span aria-hidden="true">${n}</span><span class="volumes__say">Volume ${n}, ${own ? "owned" : "missing"}</span></li>`)
      .join("");
    root.hidden = false;
    grid.scrollTop = 0;
    if (main) main.inert = true; // everything behind is out of reach while it's open
    document.body.classList.add("has-volumes");
    $("#volumesClose").focus({ preventScroll: true });
  };

  const close = () => {
    if (root.hidden) return;
    root.hidden = true;
    if (main) main.inert = false;
    document.body.classList.remove("has-volumes");
    grid.innerHTML = "";
    const done = onClose;
    onClose = null;
    done?.();
  };

  $("#volumesClose").addEventListener("click", close);
  // Keys stay in here, so the shelf behind doesn't also move. Tab goes between
  // the only two stops: the close button and the list (which arrows scroll).
  root.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape" || e.key === "Backspace" || e.key === "v" || e.key === "V") {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      sfx.play();
      close();
    } else if (e.key === "Tab") {
      e.preventDefault();
      (document.activeElement === grid ? $("#volumesClose") : grid).focus();
    }
  });
  // Leaving the shelf (e.g. the browser's back button) closes it
  addEventListener("hashchange", close);

  App.volumes = { open, close, count, isComplete };
})();
