import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { serveCinema } from "./cinema/recorder";

describe("the recorder's little server", () => {
  const dirs: string[] = [];
  afterAll(async () => { for (const d of dirs) await rm(d, { recursive: true, force: true }); });

  it("serves the plan and pictures, answers the favicon quietly, and refuses paths outside the job", async () => {
    const dir = await mkdtemp(join(tmpdir(), "cine-serve-"));
    dirs.push(dir);
    await mkdir(join(dir, "a"));
    await writeFile(join(dir, "plan.json"), "{}");
    await writeFile(join(dir, "a", "p1.jpg"), Buffer.from([0xff, 0xd8, 0xff]));
    const { url, server } = await serveCinema(dir);
    try {
      expect((await fetch(url + "plan.json")).status).toBe(200);
      expect((await fetch(url + "a/p1.jpg")).headers.get("content-type")).toMatch(/jpeg/);
      expect((await fetch(url + "favicon.ico")).status).toBe(204);
      expect((await fetch(url + "a/missing.png")).status).toBe(404);
      expect((await fetch(url + "a/..%2F..%2Fetc%2Fpasswd")).status).toBe(404);
    } finally {
      server.close();
    }
  });
});
