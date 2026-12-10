import { describe, expect, it } from "vitest";
import type { Request } from "express";
import { isLoopback, keyMatches } from "./desktopAuth";

const req = (ip: string, headers: Record<string, string> = {}) => ({ socket: { remoteAddress: ip }, headers }) as unknown as Request;

describe("desktop sign-in", () => {
  it("only from this machine, never through a proxy", () => {
    expect(isLoopback(req("127.0.0.1"))).toBe(true);
    expect(isLoopback(req("::1"))).toBe(true);
    expect(isLoopback(req("::ffff:127.0.0.1"))).toBe(true);
    expect(isLoopback(req("192.168.1.20"))).toBe(false);
    expect(isLoopback(req("127.0.0.1", { "x-forwarded-for": "8.8.8.8" }))).toBe(false);
  });
  it("only with the exact key, and never without a key file", () => {
    const key = "a".repeat(64);
    expect(keyMatches(key, key)).toBe(true);
    expect(keyMatches("a".repeat(63) + "b", key)).toBe(false);
    expect(keyMatches("short", key)).toBe(false);
    expect(keyMatches("", key)).toBe(false);
    expect(keyMatches(key, null)).toBe(false);
  });
});
