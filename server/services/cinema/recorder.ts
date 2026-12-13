/**
 * Frame-exact recorder for cinema plans: serves the runtime, the libraries (from node_modules, nothing from the
 * network) and the plan's own files, seeks the page to every frame and pipes the frames to ffmpeg.
 */
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { launchBrowser } from "../../worker/code-video";

const ROOT = process.cwd();
const RUNTIME = resolve(ROOT, "tools", "cinema", "runtime");
const NM = resolve(ROOT, "node_modules");
/** Library files the page may load, by public name. */
export const CINEMA_LIBS: Record<string, string> = {
  "three.module.min.js": "three/build/three.module.min.js",
  "postprocessing.js": "postprocessing/build/index.js",
  "topojson-client.min.js": "topojson-client/dist/topojson-client.min.js",
  "countries-50m.json": "world-atlas/countries-50m.json",
  // Motion: GSAP timelines (kinetic words, seeked per frame), Rough.js hand-drawn strokes, Vivus stroke-by-stroke drawing.
  "gsap.min.js": "gsap/dist/gsap.min.js",
  "rough.js": "roughjs/bundled/rough.js",
  "vivus.min.js": "vivus/dist/vivus.min.js",
};
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".woff2": "font/woff2" };

function libPath(name: string) {
  if (CINEMA_LIBS[name]) return join(NM, CINEMA_LIBS[name]);
  if (name.startsWith("fonts/")) {
    const f = name.slice(6);
    if (!/^[a-z0-9-]+\.woff2$/.test(f)) return null;
    const pkg = f.startsWith("cairo-") ? "@fontsource/cairo" : f.startsWith("reem-kufi-") ? "@fontsource/reem-kufi" : f.startsWith("marhey-") ? "@fontsource/marhey" : null;
    return pkg ? join(NM, pkg, "files", f) : null;
  }
  if (name.startsWith("flags/")) {
    const f = name.slice(6);
    return /^[a-z]{2}(-[a-z]+)?\.svg$/.test(f) ? join(NM, "flag-icons", "flags", "4x3", f) : null;
  }
  return null;
}

/**
 * The film is written once, already at upload size: H.264 at about 2.5 Mbit/s (a 20-minute episode ≈ 400 MB instead of
 * 2 GB, and it uploads in a third of the time). The graphics chip's encoder (Intel Quick Sync) is used when the
 * machine has one — it leaves the processor to the page being drawn; otherwise x264. Checked once per run.
 * CINEMA_ENCODER=x264 forces the software encoder; CINEMA_BITRATE (kbit/s) changes the size.
 */
let encoderProbe: Promise<string[]> | null = null;
export function filmEncoder(): Promise<string[]> {
  const kb = Math.max(800, Number(process.env.CINEMA_BITRATE) || 2500);
  const qsv = ["-c:v", "h264_qsv", "-preset", "medium", "-b:v", `${kb}k`, "-maxrate", `${Math.round(kb * 1.6)}k`, "-bufsize", `${kb * 3}k`, "-g", "60", "-pix_fmt", "nv12"];
  const x264 = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-maxrate", `${Math.round(kb * 1.4)}k`, "-bufsize", `${kb * 3}k`, "-pix_fmt", "yuv420p"];
  if (process.env.CINEMA_ENCODER === "x264") return Promise.resolve(x264);
  encoderProbe ??= new Promise(res => {
    const p = spawn("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=black:s=640x360:d=0.3", ...qsv, "-f", "null", "-"], { stdio: "ignore" });
    p.on("error", () => res(x264));
    p.on("close", c => res(c === 0 ? qsv : x264));
  });
  return encoderProbe;
}

/** Serves one job folder (plan.json + a/…) with the runtime and libraries on a local port. */
export async function serveCinema(dir: string): Promise<{ url: string; server: Server }> {
  const base = resolve(dir);
  const server = createServer(async (req, res) => {
    try {
      let p = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
      if (p === "/") p = "/index.html";
      if (p === "/favicon.ico") { res.writeHead(204); res.end(); return; }
      let file: string | null = null;
      if (p === "/index.html" || p === "/cinema.js" || p === "/scene.js" || p === "/backdrops.js" || p === "/paint.html") file = join(RUNTIME, p.slice(1));
      else if (p.startsWith("/lib/")) file = libPath(p.slice(5));
      else if (p === "/plan.json" || p.startsWith("/a/")) {
        const f = normalize(join(base, p));
        file = f.startsWith(base) ? f : null;
      }
      if (!file) throw new Error("404");
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream", "cache-control": "no-store" });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", () => r()));
  const addr = server.address();
  return { url: `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}/`, server };
}

export type RecordOptions = { dir: string; width: number; height: number; fps?: number; stills?: number[]; out?: string; from?: number; to?: number; onProgress?: (done: number, total: number) => void };

/** Records the plan in `dir` to `out` (silent H.264), or writes stills/t<sec>.jpg when `stills` is given. */
export async function recordCinema(o: RecordOptions): Promise<{ frames: number; errors: string[]; duration: number }> {
  const { url, server } = await serveCinema(o.dir);
  const browser = await launchBrowser(["--ignore-gpu-blocklist", "--enable-webgl", "--use-angle=" + (process.platform === "win32" ? "d3d11" : "swiftshader")]);
  const errors: string[] = [];
  try {
    const open = async () => {
      const p = await browser.newPage({ viewport: { width: o.width, height: o.height }, deviceScaleFactor: 1 });
      p.on("pageerror", e => errors.push(String(e.message ?? e).slice(0, 300)));
      // "Failed to load resource: 404" said nothing about WHICH file; the failed response names it (the favicon does not count).
      p.on("console", m => { if (m.type() === "error" && !/^Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
      p.on("response", r => {
        if (r.status() < 400 || /\/favicon\.ico$/.test(r.url())) return;
        let path = r.url();
        try { path = decodeURIComponent(new URL(path).pathname); } catch { /* keep the raw address */ }
        errors.push(`${r.status()} ${path.slice(-120)}`);
      });
      await p.goto(url, { waitUntil: "load", timeout: 120_000 });
      await p.waitForFunction(() => (window as unknown as { READY?: boolean }).READY === true, null, { timeout: 180_000 }).catch(() => undefined);
      const ready = await p.evaluate(() => (window as unknown as { READY?: boolean }).READY === true);
      if (!ready) throw new Error(`الصفحة لم تجهز: ${errors.slice(0, 3).join(" | ") || "بلا خطأ ظاهر"}`);
      return p;
    };
    let page = await open();
    const duration = await page.evaluate(() => (window as unknown as { DURATION: number }).DURATION);
    const shot = () => page.screenshot({ type: "jpeg", quality: 94 });
    const seek = (t: number) => page.evaluate(t => (window as unknown as { renderAt: (t: number) => boolean }).renderAt(t), t);
    if (o.stills?.length) {
      await mkdir(join(o.dir, "stills"), { recursive: true });
      for (const t of o.stills) {
        await seek(t);
        await writeFile(join(o.dir, "stills", `t${t}.jpg`), await shot());
      }
      return { frames: o.stills.length, errors, duration };
    }
    const fps = o.fps ?? 30;
    // A range records only [from, to) — to patch a stretch of a long film without recording it all again.
    const first = Math.max(0, Math.round((o.from ?? 0) * fps));
    const last = Math.min(Math.round(duration * fps), Math.round((o.to ?? duration) * fps));
    const frames = last - first;
    const out = o.out ?? join(o.dir, "silent.mp4");
    const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "mjpeg", "-i", "-", ...(await filmEncoder()), "-r", String(fps), "-movflags", "+faststart", out], { stdio: ["pipe", "ignore", "pipe"] });
    let ffErr = "";
    let exited: number | null = null;
    ff.stderr.on("data", d => { ffErr += d; });
    const closed = new Promise<void>((res, rej) => ff.on("close", c => { exited = c ?? -1; return c === 0 ? res() : rej(new Error(`ffmpeg ${c}: ${ffErr.slice(0, 300)}`)); }));
    closed.catch(() => undefined);
    ff.stdin.on("error", () => undefined);
    for (let i = 0; i < frames; i++) {
      if (exited !== null) throw new Error(`ffmpeg توقف عند الإطار ${i}: ${ffErr.slice(0, 300) || exited}`);
      // A fresh page every 5 minutes of film: after hours of seeking, WebGL loses its context (globes went white,
      // photos grey in a one-hour episode).
      if (i > 0 && i % (fps * 300) === 0) { await page.close().catch(() => undefined); page = await open(); }
      await seek((first + i) / fps);
      const buf = await shot();
      if (!ff.stdin.write(buf)) {
        // Wait for ffmpeg to take more, but never forever: a dead encoder must surface as an error.
        await new Promise<void>(r => { const done = () => { clearInterval(timer); r(); }; const timer = setInterval(() => { if (exited !== null) done(); }, 500); ff.stdin.once("drain", done); });
      }
      if (i % 15 === 0) o.onProgress?.(i, frames);
    }
    ff.stdin.end();
    await closed;
    o.onProgress?.(frames, frames);
    return { frames, errors, duration };
  } finally {
    await browser.close().catch(() => undefined);
    server.close();
  }
}
