// Style snapshot: records the computed look (colours, fonts, shadows, filters...)
// of every element on every screen, to check that a refactor (e.g. moving
// colours into theme tokens) changed nothing visible.
//
//   node tools/style-snapshot.js before.json          take a snapshot
//   node tools/style-snapshot.js after.json --compare before.json
//                                                      take one and list every difference
//
// Like the smoke test it runs a temporary copy of index.html in headless Chrome
// (CHROME = path to chrome.exe if it isn't found). Animations and transitions are
// switched off so every element is measured at rest.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { pathToFileURL } = require("url");

const site = path.resolve(__dirname, "..");
const outFile = process.argv[2];
const cmpIdx = process.argv.indexOf("--compare");
const against = cmpIdx > 0 ? process.argv[cmpIdx + 1] : null;
if (!outFile) {
  console.error("Usage: node tools/style-snapshot.js <out.json> [--compare <before.json>]");
  process.exit(2);
}
const chrome = [
  process.env.CHROME,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find((p) => p && fs.existsSync(p));
if (!chrome) {
  console.error("Couldn't find Chrome. Set CHROME to its path.");
  process.exit(2);
}

// Runs inside the page: visits each state and records every element's look
const probe = `<style>*,*::before,*::after{transition:none!important;animation:none!important}</style>
<script>
(() => {
  const PROPS = ["color", "background-color", "background-image", "border-top-color", "border-right-color", "border-bottom-color",
    "border-left-color", "box-shadow", "text-shadow", "filter", "backdrop-filter", "font-family", "font-size", "font-style",
    "font-weight", "letter-spacing", "opacity", "outline-color", "-webkit-text-stroke-color", "image-rendering",
    "mask-image", "clip-path", "fill", "stroke", "caret-color", "accent-color", "text-decoration-color"];
  const sleep = (t) => new Promise((r) => setTimeout(r, t));
  const $ = (s) => document.querySelector(s);
  const out = {};
  const pathOf = (el) => {
    const parts = [];
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const i = e.parentElement ? [...e.parentElement.children].indexOf(e) : 0;
      parts.unshift(e.tagName.toLowerCase() + (e.id ? "#" + e.id : "") + ":" + i);
    }
    return parts.join(">");
  };
  const grab = (state) => {
    const rec = {};
    const roots = [...document.querySelectorAll(".screen:not([hidden]), #gallery:not([hidden])")];
    for (const root of roots) {
      for (const el of [root, ...root.querySelectorAll("*")]) {
        if (el.closest(".screen-warp")) continue; // random streaks
        for (const pseudo of [null, "::before", "::after"]) {
          const cs = getComputedStyle(el, pseudo);
          if (pseudo && (cs.content === "none" || cs.content === "normal")) continue;
          const v = {};
          for (const p of PROPS) v[p] = cs.getPropertyValue(p);
          rec[pathOf(el) + (pseudo || "")] = v;
        }
      }
    }
    out[state] = rec;
  };
  const L = () => $("#shelfStack .is-current");
  (async () => {
    await sleep(1500); grab("menu");
    location.hash = "#about"; await sleep(1500); grab("about");
    location.hash = "#shelf"; await sleep(3000); grab("shelf-1F");
    L().querySelector('.shelf-tile[data-i="0"]').click(); await sleep(800);
    L().querySelector('.shelf-tile[data-i="0"]').click(); await sleep(800);
    L().querySelector(':scope > .shelf-tile[data-i="1"]').click(); await sleep(400); grab("shelf-anime-locked");
    $("#shelfBack").click(); await sleep(600); $("#shelfBack").click(); await sleep(600);
    L().querySelector('.shelf-tile[data-i="2"]').click(); await sleep(800);
    L().querySelector(':scope > .shelf-tile[data-i="3"] .shelf-tile__hit').dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    await sleep(300); grab("shelf-models-hover");
    const tex = [...document.querySelectorAll("#shelfStack .is-current img.ps1-tex")].map((i) => i.getAttribute("src")).slice(0, 4);
    App.gallery.open({ title: "Snapshot", photos: tex.map((t, i) => ({ tex: t, src: t, caption: "Caption " + i })) });
    await sleep(600); grab("gallery");
    const pre = document.createElement("pre"); pre.id = "style-snapshot"; pre.textContent = JSON.stringify(out); document.body.append(pre);
  })().catch((e) => { const pre = document.createElement("pre"); pre.id = "style-snapshot"; pre.textContent = JSON.stringify({ error: String(e.stack || e) }); document.body.append(pre); });
})();
</script>`;

const html = fs.readFileSync(path.join(site, "index.html"), "utf8").replace(/<\/body>/i, `${probe}\n</body>`);
const temp = path.join(site, "_style-snapshot.html");
fs.writeFileSync(temp, html);
let dom = "";
try {
  dom = execFileSync(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", "--allow-file-access-from-files", "--mute-audio",
    "--window-size=1400,900", "--virtual-time-budget=60000", "--dump-dom", pathToFileURL(temp).href],
    { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], timeout: 180000 });
} finally {
  fs.rmSync(temp, { force: true });
}
const m = dom.match(/<pre id="style-snapshot">([\s\S]*?)<\/pre>/);
if (!m) {
  console.error("No snapshot came back from the page.");
  process.exit(1);
}
const json = m[1].replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const snap = JSON.parse(json);
if (snap.error) {
  console.error(snap.error);
  process.exit(1);
}
fs.writeFileSync(outFile, JSON.stringify(snap));
const count = Object.values(snap).reduce((n, s) => n + Object.keys(s).length, 0);
console.log(`Snapshot: ${Object.keys(snap).length} states, ${count} elements -> ${outFile}`);

if (against) {
  const before = JSON.parse(fs.readFileSync(against, "utf8"));
  let diffs = 0;
  for (const state of new Set([...Object.keys(before), ...Object.keys(snap)])) {
    const a = before[state] || {};
    const b = snap[state] || {};
    for (const el of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!a[el] || !b[el]) {
        diffs++;
        if (diffs <= 60) console.log(`[${state}] ${el}: ${a[el] ? "gone" : "new"}`);
        continue;
      }
      for (const p of Object.keys(a[el])) {
        if (a[el][p] !== b[el][p]) {
          diffs++;
          if (diffs <= 60) console.log(`[${state}] ${el.slice(-90)}\n    ${p}: ${a[el][p]}  ->  ${b[el][p]}`);
        }
      }
    }
  }
  console.log(diffs ? `\n${diffs} differences` : "\nNo differences: identical look.");
  process.exit(diffs ? 1 : 0);
}
