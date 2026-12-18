/**
 * Several films are made at once on a small disk (the owner's laptop had 2–4 GB free on C:). A correction step
 * (revoice-line, patch-cinema) briefly needs a film's whole sound three times over plus a copy of the film: run two
 * of them while another film is mixing and the disk fills, and every film writing at that moment is lost.
 * So a correction waits for its turn (one at a time, a lock file in the output folder) and for enough free space.
 */
import { unlinkSync } from "node:fs";
import { open, readFile, statfs, unlink } from "node:fs/promises";
import { join } from "node:path";
import { outputDir } from "../../output";

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Free bytes on the disk that holds `dir`. */
export async function freeBytes(dir: string) {
  const s = await statfs(dir);
  return Number(s.bavail) * Number(s.bsize);
}

/** Waits (at most `maxMinutes`) until the disk holding `dir` has `needGB` free; says why it waits, once. */
export async function waitForDisk(dir: string, needGB: number, what: string, maxMinutes = 180) {
  const need = needGB * 1024 ** 3;
  let told = false;
  for (let waited = 0; ; waited++) {
    const free = await freeBytes(dir);
    if (free >= need) return free;
    if (waited >= maxMinutes * 2) throw new Error(`${what}: only ${(free / 1024 ** 3).toFixed(2)} GB free after ${maxMinutes} min (needs ${needGB} GB)`);
    if (!told) { console.log(`… ${what} waits for ${needGB} GB free on disk (now ${(free / 1024 ** 3).toFixed(2)} GB)`); told = true; }
    await sleep(30_000);
  }
}

/** One heavy correction at a time across processes. A lock older than two hours is treated as left behind. */
export async function heavyTurn(what: string, maxMinutes = 240): Promise<() => Promise<void>> {
  const file = join(outputDir(), "cinema", ".heavy.lock");
  let told = false;
  for (let waited = 0; ; waited++) {
    try {
      const h = await open(file, "wx");
      await h.writeFile(JSON.stringify({ what, pid: process.pid, at: Date.now() }));
      await h.close();
      const release = async () => { await unlink(file).catch(() => undefined); };
      process.once("exit", () => { try { unlinkSync(file); } catch { /* gone */ } });
      return release;
    } catch {
      const held = await readFile(file, "utf8").then(t => JSON.parse(t) as { what: string; pid: number; at: number }).catch(() => null);
      let alive = true;
      if (held?.pid) { try { process.kill(held.pid, 0); } catch { alive = false; } }
      if (!held || !alive || Date.now() - held.at > 2 * 3600_000) { await unlink(file).catch(() => undefined); continue; }
      if (waited >= maxMinutes * 2) throw new Error(`${what}: still waiting for «${held.what}» after ${maxMinutes} min`);
      if (!told) { console.log(`… ${what} waits for «${held.what}» to finish`); told = true; }
      await sleep(30_000);
    }
  }
}
