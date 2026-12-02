// Smoke test for the whole site: `npm test` (or `node tools/smoke-test.js`).
//
// Makes a temporary copy of index.html in the site folder (so relative paths and
// file:// work) with two additions: a hook at the top of <head> that records
// script errors and console warnings, and tests/smoke.js at the end. Opens it in
// headless Chrome, reads the report back, deletes the copy and prints the
// results. Exits with 1 if anything failed. No dependencies.
//
// Chrome is found in the usual Windows/macOS/Linux places; set CHROME to its
// path if it lives somewhere else. Options: --keep keeps the temporary copy.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const { pathToFileURL } = require("url");

const site = path.resolve(__dirname, "..");
const keep = process.argv.includes("--keep");

const chrome = [
  process.env.CHROME,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google\\Chrome\\Application\\chrome.exe"),
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
].find((p) => p && fs.existsSync(p));
if (!chrome) {
  console.error("Couldn't find Chrome. Set CHROME to the path of chrome.exe and try again.");
  process.exit(2);
}

// Runs before any site script, so errors while loading are caught too
const hook = `<script>
  window.__smoke = { log: [] };
  addEventListener("error", (e) => __smoke.log.push("error: " + e.message + " (" + (e.filename || "").split("/").pop() + ":" + e.lineno + ")"));
  addEventListener("unhandledrejection", (e) => __smoke.log.push("unhandled: " + (e.reason && e.reason.message || e.reason)));
  const warn = console.warn;
  console.warn = (...a) => { __smoke.log.push("warning: " + a.join(" ")); warn.apply(console, a); };
</script>`;
const html = fs
  .readFileSync(path.join(site, "index.html"), "utf8")
  .replace(/<head>/i, `<head>\n${hook}`)
  .replace(/<\/body>/i, `<script src="tests/smoke.js"></script>\n</body>`);
const temp = path.join(site, "_smoke-test.html");
fs.writeFileSync(temp, html);

let dom = "";
try {
  dom = execFileSync(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--allow-file-access-from-files",
    "--autoplay-policy=no-user-gesture-required",
    "--mute-audio",
    "--window-size=1400,900",
    "--virtual-time-budget=240000",
    "--dump-dom",
    pathToFileURL(temp).href,
  ], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], timeout: 300000 });
} finally {
  if (!keep) fs.rmSync(temp, { force: true });
}

const m = dom.match(/<pre id="smoke-report">([\s\S]*?)<\/pre>/);
if (!m) {
  console.error("The smoke test didn't finish (no report in the page). Run with --keep and open _smoke-test.html to look.");
  process.exit(1);
}
const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const report = JSON.parse(unescape(m[1]));
const failed = report.checks.filter((c) => !c.ok);
for (const c of report.checks) console.log(`${c.ok ? "  ok  " : "  FAIL"}  ${c.name}${c.ok ? "" : `\n          ${c.detail}`}`);
console.log(`\n${report.checks.length - failed.length}/${report.checks.length} checks passed`);
process.exit(failed.length ? 1 : 0);
