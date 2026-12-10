/**
 * Desktop app sign-in: the ReellllLocaL desktop app on this computer opens the studio already signed in.
 * Accepted only from this machine (loopback socket) and only with the key the app keeps next to the code
 * (`.desktop-key`, never committed). Anyone who can read that file can already read `.env`, so this adds no new way in.
 */
import { readFileSync } from "node:fs";
import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import type { Express, Request } from "express";
import { sdk } from "./sdk";
import { LOCAL_OPEN_ID } from "./localAuth";
import { upsertUser } from "../db";
import { ONE_YEAR_MS } from "@shared/const";

export const DESKTOP_KEY_FILE = () => path.join(process.cwd(), ".desktop-key");

function desktopKey() {
  try {
    const k = readFileSync(DESKTOP_KEY_FILE(), "utf8").trim();
    return k.length >= 32 ? k : null;
  } catch {
    return null;
  }
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
export const isLoopback = (req: Request) => LOOPBACK.has(req.socket.remoteAddress ?? "") && !req.headers["x-forwarded-for"];

export function keyMatches(given: string, key: string | null) {
  if (!key || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function registerDesktopAuth(app: Express) {
  app.post("/api/desktop/session", async (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!isLoopback(req) || !keyMatches(String(req.headers["x-desktop-key"] ?? ""), desktopKey())) return res.status(404).end();
    await upsertUser({ openId: LOCAL_OPEN_ID, name: "مدير المصنع", email: null, loginMethod: "local", role: "admin" });
    const token = await sdk.createSessionToken(LOCAL_OPEN_ID, { name: "مدير المصنع", expiresInMs: ONE_YEAR_MS });
    res.json({ token, maxAgeMs: ONE_YEAR_MS });
  });
}
