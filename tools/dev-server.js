// Developer server: the site, plus a private Dev Console at /dev/ that edits the
// hand-written lists, uploads and deletes pictures, and runs the import scripts
// and the tests.  Run:  npm run dev   ->   http://localhost:3001/dev/
//
// It can write files and run scripts, so it is for this computer only:
//   - it listens on 127.0.0.1, so nothing else on the network can reach it
//   - every /api request must carry the "X-Dev: 1" header and a localhost Host.
//     A custom header makes browsers ask permission before another website can
//     send one (which this server never gives), and checking Host stops a
//     malicious page from pointing its own domain name at 127.0.0.1
//   - it only touches the files and folders listed below, and checks every path
//     stays inside them
// The public site never needs it: a static host serves the files, and the Dev
// Console there just says the dev server isn't running.
const http = require("http");
const fs = require("fs");
const path = require("path");
const { spawn } = require("child_process");
const { serveStatic } = require("../server.js");

const ROOT = path.resolve(__dirname, "..");
const PORT = +process.env.DEV_PORT || 3001;
const HOST = "127.0.0.1";
const MAX_UPLOAD = 25 * 1024 * 1024;

// The hand-written lists the console can edit, and the importer that reads each
const LISTS = {
  "model-kits": { file: "MISC/model-kits.txt", task: "models" },
  games: { file: "MISC/games.txt", task: "games" },
  events: { file: "MISC/events.txt", task: "events" },
  "manga-shelf": { file: "MISC/manga-shelf.txt", task: "manga-shelf" },
};
// What the Run buttons can start
const TASKS = {
  anilist: ["powershell", "tools/anilist-import.ps1"],
  letterboxd: ["powershell", "tools/letterboxd-import.ps1"],
  models: ["powershell", "tools/models-import.ps1"],
  games: ["powershell", "tools/games-import.ps1"],
  events: ["powershell", "tools/events-import.ps1"],
  "manga-shelf": ["powershell", "tools/manga-shelf-import.ps1"],
  test: ["node", "tools/smoke-test.js"],
};
// Picture folders under assets/shelf/source (see tools/shelf-common.ps1)
const SOURCE = path.join(ROOT, "assets", "shelf", "source");
const KINDS = ["anime", "manga", "shared", "movies", "models", "games", "events"];
const IMAGE = /\.(png|jpe?g|gif|bmp|webp)$/i;

// ---------- Helpers ----------
const send = (res, code, body, type = "application/json; charset=utf-8") => {
  res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" ? body : JSON.stringify(body));
};
const fail = (res, code, message) => send(res, code, { error: message });

const readBody = (req, limit) =>
  new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error(`Too big (over ${Math.round(limit / 1048576)} MB)`), { code: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });

// A file or folder name from the console. Anything that looks like a path
// (slashes, a leading dot such as "..") is refused outright, not cleaned up, so
// a bad request fails instead of quietly saving an odd file.
const safeName = (s) => {
  const raw = String(s || "");
  if (/[\\/]/.test(raw) || /^\s*\./.test(raw)) return null;
  const name = raw.replace(/[:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "");
  return name || null;
};
// The folder for a picture kind (+ optional gallery folder), checked to stay inside SOURCE
const kindDir = (kind, folder) => {
  if (!KINDS.includes(kind)) return null;
  let dir = path.join(SOURCE, kind);
  if (folder !== undefined && folder !== null && folder !== "") {
    const f = safeName(folder);
    if (!f) return null;
    dir = path.join(dir, f);
  }
  return dir.startsWith(path.join(SOURCE, kind)) ? dir : null;
};

// Every picture kind: its single pictures and its gallery folders
const listPictures = () => {
  const out = {};
  for (const kind of KINDS) {
    const dir = path.join(SOURCE, kind);
    const entry = { files: [], folders: {} };
    if (fs.existsSync(dir)) {
      for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
        if (d.isFile() && IMAGE.test(d.name)) entry.files.push(d.name);
        else if (d.isDirectory()) entry.folders[d.name] = fs.readdirSync(path.join(dir, d.name)).filter((n) => IMAGE.test(n)).sort();
      }
    }
    entry.files.sort();
    out[kind] = entry;
  }
  return out;
};

// ---------- Running the importers and the tests ----------
let running = null; // only one at a time: they share files
const runTask = (name, res) => {
  const task = TASKS[name];
  if (!task) return fail(res, 404, `No task named ${name}`);
  if (running) return fail(res, 409, `"${running}" is still running`);
  running = name;
  const [kind, script] = task;
  const child =
    kind === "node"
      ? spawn(process.execPath, [script], { cwd: ROOT })
      : spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], { cwd: ROOT });
  // The output streams to the console as it comes
  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.write(`> ${kind} ${script}\n`);
  child.stdout.on("data", (c) => res.write(c));
  child.stderr.on("data", (c) => res.write(c));
  child.on("error", (e) => res.write(`\n${e.message}\n`));
  child.on("close", (code) => {
    running = null;
    res.end(`\n[finished with exit code ${code}]\n`);
  });
};

// ---------- The API ----------
const api = async (req, res, url) => {
  const parts = url.pathname.split("/").filter(Boolean).slice(1).map(decodeURIComponent); // after "api"
  const q = url.searchParams;
  const [what, name] = parts;

  // Everything the console shows on load
  if (req.method === "GET" && what === "state") {
    const lists = {};
    for (const [key, l] of Object.entries(LISTS)) {
      const file = path.join(ROOT, l.file);
      lists[key] = { file: l.file, task: l.task, text: fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "" };
    }
    return send(res, 200, { lists, pictures: listPictures(), tasks: Object.keys(TASKS), running });
  }

  // Save a list (always with Windows line endings, like the rest of the project)
  if (req.method === "PUT" && what === "lists") {
    const l = LISTS[name];
    if (!l) return fail(res, 404, `No list named ${name}`);
    const text = (await readBody(req, 2 * 1048576)).toString("utf8").replace(/\r?\n/g, "\r\n");
    fs.writeFileSync(path.join(ROOT, l.file), text);
    return send(res, 200, { saved: l.file });
  }

  // Run an importer or the tests
  if (req.method === "POST" && what === "run") return runTask(name, res);

  // Pictures: upload (PUT) or delete (DELETE) one file; DELETE without a name
  // removes a whole gallery folder
  if (what === "pictures") {
    const dir = kindDir(name, q.get("folder"));
    if (!dir) return fail(res, 400, "Unknown picture folder");
    const file = q.has("name") ? safeName(q.get("name")) : null;
    if (q.has("name") && !file) return fail(res, 400, "That file name isn't allowed");
    if (file && !IMAGE.test(file)) return fail(res, 400, "Pictures must be .png, .jpg, .gif, .bmp or .webp");
    if (req.method === "PUT") {
      if (!file) return fail(res, 400, "No file name");
      const data = await readBody(req, MAX_UPLOAD);
      if (!data.length) return fail(res, 400, "Empty file");
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, file), data);
      return send(res, 200, { saved: path.relative(ROOT, path.join(dir, file)).replace(/\\/g, "/") });
    }
    if (req.method === "DELETE") {
      if (file) {
        const target = path.join(dir, file);
        if (!fs.existsSync(target)) return fail(res, 404, "No such file");
        fs.unlinkSync(target);
        // A gallery folder left empty goes too
        if (q.get("folder") && fs.existsSync(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir);
        return send(res, 200, { deleted: file });
      }
      if (!q.get("folder")) return fail(res, 400, "Name a file or a gallery folder");
      if (!fs.existsSync(dir)) return fail(res, 404, "No such folder");
      // Only pictures are removed; anything else in the folder is kept (and so is the folder)
      for (const n of fs.readdirSync(dir)) if (IMAGE.test(n)) fs.unlinkSync(path.join(dir, n));
      if (!fs.readdirSync(dir).length) fs.rmdirSync(dir);
      return send(res, 200, { deleted: q.get("folder") });
    }
  }

  // Rename a picture or gallery photo (e.g. to fix which entry it matches)
  if (req.method === "POST" && what === "rename") {
    const dir = kindDir(name, q.get("folder"));
    const from = safeName(q.get("from"));
    const to = safeName(q.get("to"));
    if (!dir || !from || !to || !IMAGE.test(to)) return fail(res, 400, "Bad rename");
    if (!fs.existsSync(path.join(dir, from))) return fail(res, 404, "No such file");
    if (fs.existsSync(path.join(dir, to))) return fail(res, 409, "A file with that name already exists");
    fs.renameSync(path.join(dir, from), path.join(dir, to));
    return send(res, 200, { renamed: to });
  }

  return fail(res, 404, "Unknown request");
};

http
  .createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      const host = (req.headers.host || "").replace(/:\d+$/, "");
      if (!["localhost", "127.0.0.1"].includes(host) || req.headers["x-dev"] !== "1") return fail(res, 403, "Dev Console only");
      api(req, res, url).catch((e) => fail(res, e.code === 413 ? 413 : 500, e.message));
      return;
    }
    serveStatic(req, res);
  })
  .listen(PORT, HOST, () => {
    console.log(`Dev server running (this computer only):`);
    console.log(`  site:        http://localhost:${PORT}/`);
    console.log(`  Dev Console: http://localhost:${PORT}/dev/`);
  });
