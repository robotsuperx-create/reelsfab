/**
 * ReellllLocaL desktop app: the studio in its own window on this computer.
 * It finds the studio server on port 3100 (or starts it: a production build of the repo, rebuilt when the code
 * changed), shows the studio, and keeps it in the tray while renders run in the background.
 */
const { app, BrowserWindow, Menu, Tray, shell, dialog, nativeImage, Notification, session } = require("electron");
const crypto = require("node:crypto");
const { spawn, execFile } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const os = require("node:os");
const path = require("node:path");

const NAME = "ReellllLocaL";
const REPO = path.resolve(__dirname, "..");
const PORT = 3100;
const ORIGIN = `http://localhost:${PORT}`;
const LOG = path.join(os.tmpdir(), "reellllocal-app.log");
const ICON = path.join(__dirname, "icon.ico");
const BUILD_STAMP = path.join(REPO, "dist", ".build-commit");
const KEY_FILE = path.join(REPO, ".desktop-key"); // shared secret with the studio server, never committed
const SESSION_COOKIE = "reelsfab_session";

app.setName(NAME);
app.setAppUserModelId(NAME);
if (!app.requestSingleInstanceLock()) app.quit();

let win = null;
let splash = null;
let tray = null;
let server = null; // the server process this app started (null when another one was already running)
let quitting = false;
let busy = false;

/* ------------------------------------------------------------ helpers */

const log = line => fs.appendFile(LOG, `[${new Date().toISOString()}] ${line}\n`, () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));

function serverUp() {
  return new Promise(resolve => {
    const req = http.get(`${ORIGIN}/`, { timeout: 2500 }, res => { res.resume(); resolve(true); });
    req.on("error", () => resolve(false));
    req.on("timeout", () => { req.destroy(); resolve(false); });
  });
}

/** Runs a command in the repo, its output going to the log. Resolves with the exit code. */
function run(cmd, args) {
  return new Promise(resolve => {
    log(`$ ${cmd} ${args.join(" ")}`);
    const out = fs.openSync(LOG, "a");
    const p = spawn(cmd, args, { cwd: REPO, shell: process.platform === "win32", windowsHide: true, stdio: ["ignore", out, out], env: cleanEnv() });
    p.on("exit", code => { fs.closeSync(out); resolve(code ?? 1); });
    p.on("error", e => { log(String(e)); fs.closeSync(out); resolve(1); });
  });
}

function git(args) {
  return new Promise(resolve => execFile("git", args, { cwd: REPO, windowsHide: true }, (err, stdout) => resolve(err ? "" : String(stdout).trim())));
}

function cleanEnv(extra = {}) {
  const env = { ...process.env, ...extra };
  for (const k of Object.keys(env)) if (k.startsWith("ELECTRON_")) delete env[k];
  return env;
}

/* ------------------------------------------------------------ splash */

function showSplash() {
  splash = new BrowserWindow({ width: 440, height: 250, frame: false, resizable: false, backgroundColor: "#0a0a0a", icon: ICON, show: false, alwaysOnTop: false, webPreferences: { sandbox: true } });
  const html = `<!doctype html><html dir="rtl"><meta charset="utf-8"><style>
    body{margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0a0a0a;color:#f2f2ec;font:15px "Segoe UI",Tahoma,sans-serif;-webkit-app-region:drag}
    h1{margin:0;font-size:26px;letter-spacing:.5px}h1 i{display:inline-block;width:12px;height:12px;border-radius:50%;background:#dfff00;margin-inline-start:8px;vertical-align:middle;animation:b 1.2s ease-in-out infinite}
    @keyframes b{50%{opacity:.25}}#s{color:#a8a89c;font-size:13px;max-width:360px;text-align:center;line-height:1.6}
  </style><h1>ReellllLocaL<i></i></h1><div id="s">يفتح الأستوديو…</div></html>`;
  splash.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  splash.once("ready-to-show", () => splash && splash.show());
}
function status(text) {
  log(text);
  if (splash && !splash.isDestroyed()) splash.webContents.executeJavaScript(`document.getElementById("s").textContent=${JSON.stringify(text)}`).catch(() => {});
  if (tray) tray.setToolTip(`${NAME} — ${text}`);
}

/* ------------------------------------------------------------ the studio server */

/** Builds the studio when the code changed since the last build (after a git pull). */
async function ensureBuild() {
  const head = await git(["rev-parse", "HEAD"]);
  const built = fs.existsSync(BUILD_STAMP) ? fs.readFileSync(BUILD_STAMP, "utf8").trim() : "";
  if (fs.existsSync(path.join(REPO, "dist", "index.js")) && head && head === built) return true;
  status("يجهّز نسخة جديدة من الأستوديو (دقيقة أو دقيقتان)…");
  const code = await run("pnpm", ["build"]);
  if (code !== 0) return false;
  if (head) fs.writeFileSync(BUILD_STAMP, head);
  return true;
}

async function startServer() {
  if (await serverUp()) { status("الأستوديو يعمل"); return true; }
  if (!fs.existsSync(path.join(REPO, ".env"))) { status("ملف ‎.env غير موجود في مجلد المشروع"); return false; }
  if (!(await ensureBuild())) { status("فشل تجهيز الأستوديو — التفاصيل في السجل"); return false; }
  status("يشغّل خادم الأستوديو…");
  const out = fs.openSync(LOG, "a");
  server = spawn("node", ["--env-file=.env", "dist/index.js"], { cwd: REPO, windowsHide: true, stdio: ["ignore", out, out], env: cleanEnv({ PORT: String(PORT), NODE_ENV: "production" }) });
  const mine = server;
  server.on("exit", code => {
    fs.closeSync(out);
    log(`server exited (${code})`);
    if (server === mine) server = null;
    if (!quitting && mine.expected !== true) notify("توقف خادم الأستوديو", "افتح القائمة من أيقونة الشريط واختر «أعد تشغيل الخادم».");
  });
  for (let i = 0; i < 90; i++) {
    if (await serverUp()) { status("الأستوديو يعمل"); return true; }
    if (!server) break;
    await sleep(1000);
  }
  status("الخادم لم يستجب — التفاصيل في السجل");
  return false;
}

/** Stops the studio server: ours by its process, or whatever listens on the port (the dev server). */
async function stopServer() {
  if (server) {
    const p = server;
    p.expected = true;
    server = null;
    if (process.platform === "win32") await new Promise(r => execFile("taskkill", ["/pid", String(p.pid), "/T", "/F"], { windowsHide: true }, () => r()));
    else p.kill();
  } else if (process.platform === "win32") {
    await new Promise(r => execFile("powershell", ["-NoProfile", "-Command", `$c = Get-NetTCPConnection -LocalPort ${PORT} -State Listen -ErrorAction SilentlyContinue; if ($c) { Stop-Process -Id $c.OwningProcess -Force }`], { windowsHide: true }, () => r()));
  }
  for (let i = 0; i < 20 && (await serverUp()); i++) await sleep(500);
}

/* ------------------------------------------------------------ signed in without a password */

function desktopKey() {
  try {
    const k = fs.readFileSync(KEY_FILE, "utf8").trim();
    if (k.length >= 32) return k;
  } catch { /* first start */ }
  const k = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(KEY_FILE, k, { mode: 0o600 });
  return k;
}

/** Asks the studio (on this machine only) for a session and puts it in the app's cookies: the studio opens signed in. */
async function signIn() {
  const key = desktopKey();
  const body = await new Promise(resolve => {
    const req = http.request(`http://127.0.0.1:${PORT}/api/desktop/session`, { method: "POST", headers: { "x-desktop-key": key, "content-length": 0 }, timeout: 15000 }, res => {
      let d = "";
      res.on("data", c => { d += c; });
      res.on("end", () => resolve(res.statusCode === 200 ? d : null));
    });
    req.on("error", () => resolve(null));
    req.on("timeout", () => { req.destroy(); resolve(null); });
    req.end();
  });
  if (!body) { log("desktop sign-in not available (the running server is older than the app?)"); return false; }
  try {
    const { token, maxAgeMs } = JSON.parse(body);
    await session.defaultSession.cookies.set({ url: ORIGIN, name: SESSION_COOKIE, value: token, path: "/", httpOnly: true, sameSite: "lax", expirationDate: Math.floor((Date.now() + maxAgeMs) / 1000) });
    log("signed in");
    return true;
  } catch (e) {
    log(`sign-in failed: ${e}`);
    return false;
  }
}

/* ------------------------------------------------------------ actions */

async function withBusy(fn) {
  if (busy) return;
  busy = true;
  try { await fn(); } finally { busy = false; refreshTray(); }
}

const confirmStop = what => dialog.showMessageBox(win && win.isVisible() ? win : undefined, {
  type: "question", buttons: [what, "إلغاء"], defaultId: 1, cancelId: 1, title: NAME,
  message: "سيتوقف الخادم لحظات، وأي رندر أو فيديو قيد الإنتاج الآن سيتوقف. متابعة؟",
}).then(r => r.response === 0);

async function restartServer() {
  if (!(await confirmStop("أعد التشغيل"))) return;
  await withBusy(async () => {
    status("يعيد تشغيل الخادم…");
    await stopServer();
    if (await startServer()) { await signIn(); win?.reload(); }
  });
}

async function update() {
  if (busy) return;
  busy = true;
  refreshTray();
  try {
    status("يجلب آخر نسخة من GitHub…");
    const before = await git(["rev-parse", "HEAD"]);
    if ((await run("git", ["pull", "--ff-only", "origin", "main"])) !== 0) {
      status("تعذّر التحديث — التفاصيل في السجل");
      return void dialog.showMessageBox({ type: "warning", title: NAME, message: "تعذّر جلب التحديث (git pull). التفاصيل في سجل التطبيق." });
    }
    const after = await git(["rev-parse", "HEAD"]);
    const built = fs.existsSync(BUILD_STAMP) ? fs.readFileSync(BUILD_STAMP, "utf8").trim() : "";
    if (before === after && built === after) { status("الأستوديو محدَّث"); return void notify(NAME, "لديك آخر نسخة."); }
    if (!(await confirmStop("حدّث الآن"))) return;
    const lockChanged = before !== after && (await git(["diff", "--name-only", before, after, "--", "pnpm-lock.yaml"])) !== "";
    if (lockChanged) {
      // New packages: the server holds files in node_modules, so it stops first.
      status("يثبّت الحزم الجديدة…");
      await stopServer();
      if ((await run("pnpm", ["install", "--frozen-lockfile"])) !== 0) log("pnpm install failed — building with the current packages");
    }
    if (!(await ensureBuild())) { status("فشل بناء النسخة الجديدة — التفاصيل في السجل"); if (!(await serverUp())) await startServer(); return; }
    status("يبدّل إلى النسخة الجديدة…");
    await stopServer();
    if (await startServer()) { await signIn(); win?.reload(); notify(NAME, "تم التحديث إلى آخر نسخة."); }
  } finally {
    busy = false;
    refreshTray();
  }
}

function notify(title, body) {
  if (Notification.isSupported()) new Notification({ title, body, icon: ICON }).show();
}

/* ------------------------------------------------------------ windows, tray, menu */

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 600, show: false, backgroundColor: "#000000", icon: ICON, title: NAME, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  win.loadURL(ORIGIN);
  win.once("ready-to-show", () => { win.maximize(); win.show(); if (splash && !splash.isDestroyed()) splash.close(); splash = null; });
  win.webContents.on("did-fail-load", (_e, code, desc, url) => { if (code !== -3) log(`load failed ${code} ${desc} ${url}`); });
  // Studio pages open inside the app; everything else in the default browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith(ORIGIN)) return { action: "allow", overrideBrowserWindowOptions: { icon: ICON, backgroundColor: "#000000", autoHideMenuBar: true, webPreferences: { sandbox: true, contextIsolation: true } } };
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (e, url) => {
    if (!url.startsWith(ORIGIN)) { e.preventDefault(); if (/^https?:\/\//i.test(url)) shell.openExternal(url); }
  });
  win.webContents.session.setPermissionRequestHandler((wc, _permission, cb) => cb(wc.getURL().startsWith(ORIGIN)));
  win.webContents.on("context-menu", (_e, p) => {
    const items = [];
    if (p.isEditable) items.push({ role: "cut", label: "قص" }, { role: "copy", label: "نسخ" }, { role: "paste", label: "لصق" }, { type: "separator" }, { role: "selectAll", label: "تحديد الكل" });
    else if (p.selectionText) items.push({ role: "copy", label: "نسخ" });
    if (p.mediaType === "image" && p.srcURL) items.push({ label: "احفظ الصورة…", click: () => win.webContents.downloadURL(p.srcURL) });
    if (p.mediaType === "video" && p.srcURL) items.push({ label: "احفظ الفيديو…", click: () => win.webContents.downloadURL(p.srcURL) });
    if (p.linkURL && !p.linkURL.startsWith("javascript:")) items.push({ label: "انسخ الرابط", click: () => require("electron").clipboard.writeText(p.linkURL) });
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win });
  });
  // Closing keeps the studio running in the tray (renders continue); «خروج» from the tray stops it.
  let told = false;
  win.on("close", e => {
    if (quitting) return;
    e.preventDefault();
    win.hide();
    if (!told) { told = true; notify(NAME, "الأستوديو ما زال يعمل في شريط المهام. للخروج: أيقونة الشريط ← خروج."); }
  });
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function studioMenu() {
  return [
    { label: "افتح الأستوديو", click: showWindow },
    { type: "separator" },
    { label: "حدّث من GitHub وأعد البناء", enabled: !busy, click: update },
    { label: "أعد تشغيل الخادم", enabled: !busy, click: restartServer },
    { label: "افتح مجلد المخرجات", click: () => shell.openPath(path.join(REPO, "output")) },
    { label: "افتح سجل التطبيق", click: () => shell.openPath(LOG) },
    { type: "separator" },
    { label: "شغّله مع بدء ويندوز", type: "checkbox", checked: app.getLoginItemSettings().openAtLogin, click: item => { app.setLoginItemSettings({ openAtLogin: item.checked, args: [__dirname] }); } },
  ];
}

function refreshTray() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([...studioMenu(), { type: "separator" }, { label: "خروج (يوقف الخادم)", click: quit }]));
}

function setAppMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: "الأستوديو", submenu: [...studioMenu(), { type: "separator" }, { label: "خروج", click: quit }] },
    { label: "تحرير", submenu: [{ role: "undo", label: "تراجع" }, { role: "redo", label: "إعادة" }, { type: "separator" }, { role: "cut", label: "قص" }, { role: "copy", label: "نسخ" }, { role: "paste", label: "لصق" }, { role: "selectAll", label: "تحديد الكل" }] },
    { label: "عرض", submenu: [{ role: "reload", label: "تحديث الصفحة" }, { role: "forceReload", label: "تحديث كامل" }, { role: "toggleDevTools", label: "أدوات المطوّر" }, { type: "separator" }, { role: "resetZoom", label: "الحجم الأصلي" }, { role: "zoomIn", label: "تكبير" }, { role: "zoomOut", label: "تصغير" }, { type: "separator" }, { role: "togglefullscreen", label: "ملء الشاشة" }] },
    { label: "رجوع", accelerator: "Alt+Left", click: () => win?.webContents.navigationHistory?.canGoBack() && win.webContents.navigationHistory.goBack() },
  ]));
}

async function quit() {
  if (server) {
    const r = await dialog.showMessageBox({ type: "question", title: NAME, buttons: ["اخرج وأوقف الخادم", "إلغاء"], defaultId: 1, cancelId: 1, message: "الخروج يوقف خادم الأستوديو وأي رندر قيد الإنتاج. متابعة؟" });
    if (r.response !== 0) return;
  }
  quitting = true;
  await stopServerIfMine();
  app.quit();
}
async function stopServerIfMine() {
  if (server) await stopServer();
}

/* ------------------------------------------------------------ start */

app.on("second-instance", showWindow);
app.on("window-all-closed", () => { /* stays in the tray */ });
app.on("before-quit", () => { quitting = true; if (server && process.platform === "win32") execFile("taskkill", ["/pid", String(server.pid), "/T", "/F"], { windowsHide: true }); });

app.whenReady().then(async () => {
  log(`--- ${NAME} desktop (${app.getVersion()}) repo=${REPO}`);
  tray = new Tray(nativeImage.createFromPath(path.join(__dirname, "tray.png")));
  tray.setToolTip(NAME);
  tray.on("click", showWindow);
  refreshTray();
  setAppMenu();
  showSplash();
  const ok = await startServer();
  if (!ok) {
    const r = await dialog.showMessageBox({ type: "error", title: NAME, buttons: ["افتح السجل", "أعد المحاولة", "خروج"], message: "لم يشتغل الأستوديو.", detail: `السجل: ${LOG}` });
    if (r.response === 0) shell.openPath(LOG);
    if (r.response === 1) { app.relaunch(); }
    quitting = true;
    return app.quit();
  }
  status("يسجّل الدخول…");
  await signIn();
  createWindow();
  refreshTray();
});
