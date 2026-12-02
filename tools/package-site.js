// Package the public site: npm run package  ->  dist/
//
// Copies ONLY what the site displays into dist/, ready to upload to any static
// host (GitHub Pages, Netlify, Cloudflare Pages...). Nothing from your accounts
// goes with it: MISC/ (the AniList and Letterboxd exports, lookup caches, lists),
// the original pictures in assets/shelf/source/, the Dev Console, the tools,
// tests and notes all stay behind.
//
// It works from an ALLOW-list (below), so a new private file can't slip out by
// being forgotten. Afterwards it scans every copied text file for anything that
// would tie the site to an account (your AniList and Letterboxd usernames, read
// from the exports, and paths into MISC/) and refuses, deleting dist/, if it
// finds one.
const fs = require("fs");
const path = require("path");

const site = path.resolve(__dirname, "..");
const dist = path.join(site, "dist");

// What the public site is made of (paths relative to the site folder)
const ALLOW = ["index.html", "css", "js", "themes", "assets"];
// ...minus these, inside the allowed folders
const DENY = [
  "assets/shelf/source", // original pictures (the site uses the textures made from them)
];
const denied = (rel) => DENY.some((d) => rel === d || rel.startsWith(`${d}/`));

// ---------- Copy ----------
fs.rmSync(dist, { recursive: true, force: true });
let files = 0;
let bytes = 0;
const copy = (rel) => {
  if (denied(rel)) return;
  const from = path.join(site, rel);
  const to = path.join(dist, rel);
  const st = fs.statSync(from);
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(from)) copy(rel ? `${rel}/${name}` : name);
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
  files++;
  bytes += st.size;
};
for (const rel of ALLOW) {
  if (!fs.existsSync(path.join(site, rel))) {
    console.error(`Missing: ${rel}`);
    process.exit(1);
  }
  copy(rel);
}

// ---------- Check nothing personal came along ----------
// Account names, read fresh from the exports each time (so a new export is covered)
const traces = new Set();
const anilist = path.join(site, "MISC", "anilist exports");
if (fs.existsSync(anilist)) {
  for (const f of fs.readdirSync(anilist).filter((n) => n.endsWith(".xml"))) {
    const head = fs.readFileSync(path.join(anilist, f), "utf8").slice(0, 2000);
    const m = /<user_name>([^<]+)<\/user_name>/.exec(head);
    if (m && m[1].trim()) traces.add(m[1].trim());
  }
}
const letterboxd = path.join(site, "MISC", "letterbox exports");
if (fs.existsSync(letterboxd)) {
  for (const d of fs.readdirSync(letterboxd)) {
    const m = /^letterboxd-(.+?)-\d{4}-\d{2}-\d{2}/.exec(d);
    if (m) traces.add(m[1]);
  }
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = [...traces].map((t) => ({ what: `account name "${t}"`, re: new RegExp(`\\b${escape(t)}\\b`, "i") }));
// Your own "never publish" list: MISC/private-words.txt, one word or phrase per
// line (# for notes). It stays private itself, since MISC/ is never published.
const privateList = path.join(site, "MISC", "private-words.txt");
if (fs.existsSync(privateList)) {
  for (const line of fs.readFileSync(privateList, "utf8").split(/\r?\n/)) {
    const w = line.trim();
    if (w && !w.startsWith("#")) patterns.push({ what: `"${w}" (from your private words list)`, re: new RegExp(`\\b${escape(w)}\\b`, "i") });
  }
}
patterns.push({ what: "a path into MISC/", re: /\bMISC[\\/]/ });
patterns.push({ what: "a profile link", re: /anilist\.co\/user\/|myanimelist\.net\/profile\/|letterboxd\.com\/(?!film\/)[a-z0-9_]+\/(?:film|list|films)\//i });

const problems = [];
const scan = (dir) => {
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) { scan(full); continue; }
    if (!/\.(html|css|js|json|txt|svg)$/i.test(name)) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const p of patterns) if (p.re.test(text)) problems.push(`${path.relative(dist, full).replace(/\\/g, "/")}: contains ${p.what}`);
  }
};
scan(dist);
if (problems.length) {
  fs.rmSync(dist, { recursive: true, force: true });
  console.error("Not packaged: something private would have been published:\n  " + problems.join("\n  "));
  console.error("Fix it (or the importer that wrote it) and run npm run package again.");
  process.exit(1);
}

console.log(`Packaged ${files} files (${(bytes / 1048576).toFixed(1)} MB) into dist/`);
console.log(`Checked for: ${patterns.map((p) => p.what).join(", ")}. Nothing found.`);
console.log("Upload the contents of dist/ to your host.");
