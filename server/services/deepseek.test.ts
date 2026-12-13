process.env.AI_RETRY_FAST = "1";
import { afterEach, describe, expect, it, vi } from "vitest";

// The vault: a DeepSeek key always; a Claude key only when the test says so.
const vault: Record<string, Record<string, string>> = {};
vi.mock("./integration-vault", () => ({ getIntegrationConfig: async (p: string) => vault[p] ?? {} }));
// The cost log writes to the database: not under test here.
vi.mock("../db", () => ({ requireDb: async () => ({ insert: () => ({ values: async () => undefined }) }), getDb: async () => null, getSettings: async () => null }));
const { invokeProvider } = await import("./ai-providers");
const { callText } = await import("./ai");

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; for (const k of Object.keys(vault)) delete vault[k]; });
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

describe("DeepSeek", () => {
  it("calls the OpenAI-compatible chat endpoint with the vault model and JSON mode for a schema", async () => {
    vault.deepseek = { apiKey: "ds-key", model: "deepseek-flash" };
    const seen: { url: string; body: any; auth: string }[] = [];
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      seen.push({ url, body: JSON.parse(String(init?.body)), auth: (init?.headers as Record<string, string>).Authorization });
      return json({ choices: [{ message: { content: '{"ok":true}' } }], usage: { prompt_tokens: 7, completion_tokens: 3 } });
    }) as unknown as typeof fetch;
    const r = await invokeProvider({ provider: "deepseek", model: "default", system: "S", prompt: "P", jsonSchema: { type: "object" } });
    expect(r).toMatchObject({ provider: "deepseek", model: "deepseek-flash", text: '{"ok":true}', usage: { inputTokens: 7, outputTokens: 3 } });
    expect(seen[0].url).toBe("https://api.deepseek.com/chat/completions");
    expect(seen[0].auth).toBe("Bearer ds-key");
    expect(seen[0].body.messages[0]).toEqual({ role: "system", content: "S" });
    expect(seen[0].body.response_format).toEqual({ type: "json_object" });
  });

  it("writes instead of Claude when no Claude key is in the vault", async () => {
    vault.deepseek = { apiKey: "ds-key" };
    const urls: string[] = [];
    globalThis.fetch = (async (url: string) => {
      urls.push(url);
      return json({ choices: [{ message: { content: "نص" } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    }) as unknown as typeof fetch;
    expect(await callText({ model: "claude-sonnet-5-5", system: "S", prompt: "P", description: "test" })).toBe("نص");
    expect(urls).toEqual(["https://api.deepseek.com/chat/completions"]);
  });

  it("writes instead of Claude when Claude refuses the key, but never for image checks or malformed answers", async () => {
    vault.anthropic = { apiKey: "bad" };
    vault.deepseek = { apiKey: "ds-key" };
    globalThis.fetch = (async (url: string) => url.includes("anthropic")
      ? json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, 401)
      : json({ choices: [{ message: { content: "بديل" } }], usage: {} })) as unknown as typeof fetch;
    expect(await callText({ model: "claude-sonnet-5-5", system: "S", prompt: "P", description: "test" })).toBe("بديل");
    await expect(callText({ model: "claude-sonnet-5-5", system: "S", prompt: "P", images: ["data:image/jpeg;base64,AA=="], description: "test" })).rejects.toThrow(/401/);
  });

  it("stays out of the way when there is no DeepSeek key", async () => {
    await expect(callText({ model: "claude-sonnet-5-5", system: "S", prompt: "P", description: "test" })).rejects.toThrow(/غير مضبوط/);
  });
});
