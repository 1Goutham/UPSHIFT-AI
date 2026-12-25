import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { cleanDatabaseUrl } from "@/lib/db";
import { safeNext } from "@/lib/auth/next-path";

/** Conditions that only show up in the deployed app, each of which has broken it before. */

describe("database URL", () => {
  it("drops parameters Postgres refuses, like the ones in Neon's connection strings", () => {
    expect(cleanDatabaseUrl("postgresql://u:p@ep-x-pooler.eu.aws.neon.tech/neondb?sslmode=require&channel_binding=require")).toBe("postgresql://u:p@ep-x-pooler.eu.aws.neon.tech/neondb?sslmode=require");
    expect(cleanDatabaseUrl("postgres://h/db?channel_binding=require")).toBe("postgres://h/db");
    expect(cleanDatabaseUrl(' "postgres://h/db" ')).toBe("postgres://h/db");
  });
});

describe("return path after sign-in", () => {
  it("only allows paths on this site", () => {
    expect(safeNext("/extension/connect")).toBe("/extension/connect");
    for (const bad of ["//evil.test", "https://evil.test", "/\\evil.test", "javascript:alert(1)", "", null, ["/app"]]) expect(safeNext(bad)).toBeNull();
  });
});

describe("file storage without a Blob store", () => {
  beforeEach(() => void (process.env.UPSHIFT_STORAGE = "database"));
  afterEach(() => void delete process.env.UPSHIFT_STORAGE);
  it("keeps files in the database, byte for byte", async () => {
    const { deleteObject, getObject, putObject, storageBackend } = await import("@/lib/storage");
    expect(storageBackend()).toBe("database");
    const data = Uint8Array.from({ length: 5000 }, (_, i) => (i * 7) % 256);
    const key = await putObject(data, "jpg");
    expect(Buffer.compare(await getObject(key), Buffer.from(data))).toBe(0);
    await deleteObject(key);
    await expect(getObject(key)).rejects.toThrow("not found");
  });
});

describe("Grok models", () => {
  const ok = { model: "m", choices: [{ finish_reason: "stop", message: { content: '{"a":"x"}' } }] };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const run = async (handler: (url: string, body: { model: string; reasoning_effort?: string } | null) => Response, env: Record<string, string> = {}) => {
    const saved = { ...process.env };
    delete process.env.ANTHROPIC_API_KEY;
    Object.assign(process.env, { XAI_API_KEY: "k" }, env);
    const { __setProviderFetchForTests, generateStructured } = await import("@/lib/ai/provider");
    const { getDb, schema } = await import("@/lib/db");
    const [u] = await (await getDb()).insert(schema.users).values({ email: `p-${Math.random()}@x.test`, name: "p", passwordHash: "x" }).returning();
    const calls: { url: string; model?: string; effort?: string }[] = [];
    __setProviderFetchForTests(async (url, init) => {
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url: String(url).split("/v1")[1], model: body?.model, effort: body?.reasoning_effort });
      return handler(String(url), body);
    });
    try {
      await generateStructured({ operation: "t", system: "s", content: [{ type: "text", text: "x" }], schema: z.object({ a: z.string() }), userId: u.id, speed: "fast" });
    } finally {
      __setProviderFetchForTests(undefined);
      process.env = saved;
    }
    return calls;
  };

  it("uses the current model without reasoning, even when an old name is configured", async () => {
    expect(await run(() => reply(ok))).toEqual([{ url: "/chat/completions", model: "grok-4.3", effort: "none" }]);
    expect((await run(() => reply(ok), { XAI_MODEL: "grok-4-fast", XAI_FAST_MODEL: "grok-4-fast-non-reasoning" }))[0]).toMatchObject({ model: "grok-4.3", effort: "none" });
  });
  it("asks again without the reasoning setting if a model refuses it", async () => {
    const calls = await run((_u, b) => (b?.reasoning_effort ? reply({ error: "Argument not supported: reasoning_effort" }, 400) : reply(ok)), { XAI_MODEL: "grok-4.5" });
    expect(calls.map((c) => c.effort)).toEqual(["none", undefined]);
  });
  it("moves to another Groq model when the main one is at its limit", async () => {
    const calls = await run(
      (url, b) =>
        url.endsWith("/models") ? reply({ data: [{ id: "whisper-large-v3" }, { id: "llama-3.3-70b-versatile" }, { id: "openai/gpt-oss-20b" }, { id: "openai/gpt-oss-120b" }] })
        : b?.model === "llama-3.3-70b-versatile" ? reply(ok) : reply({ error: { message: "Rate limit reached. Please try again in 40s." } }, 429),
      { XAI_API_KEY: "gsk_x" },
    );
    expect(calls.map((c) => c.model ?? c.url)).toEqual(["openai/gpt-oss-120b", "/models", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"]);
  });
  it("asks once more when an answer comes back garbled", async () => {
    let n = 0;
    const calls = await run(() => reply(++n === 1 ? { ...ok, choices: [{ finish_reason: "stop", message: { content: '{"a":"cut o' } }] } : ok));
    expect(calls).toHaveLength(2);
  });
  it("switches to a model the key can use when the configured one is gone", async () => {
    const calls = await run(
      (url, b) => (url.endsWith("/models") ? reply({ data: [{ id: "grok-imagine-image" }, { id: "grok-5" }, { id: "grok-4.9" }, { id: "grok-5-code" }] }) : b?.model === "grok-5" ? reply(ok) : reply({ error: "The model grok-9 does not exist" }, 404)),
      { XAI_MODEL: "grok-9" },
    );
    expect(calls.map((c) => c.model ?? c.url)).toEqual(["grok-9", "/models", "grok-5"]);
  });
});

describe("API key", () => {
  it("tells a Groq key from a Grok one", async () => {
    const { keyKind } = await import("@/lib/ai/provider");
    expect(["xai-1", "gsk_1", "sk-ant-1", "sk-1", "zzz"].map(keyKind)).toEqual(["xai", "groq", "anthropic", "openai", "unknown"]);
  });
  it("runs on Groq when given a Groq key, and adapts to what its models accept", async () => {
    const saved = { ...process.env };
    delete process.env.ANTHROPIC_API_KEY;
    Object.assign(process.env, { XAI_API_KEY: "gsk_test", XAI_MODEL: "grok-4.3" });
    const { __setProviderFetchForTests, generateStructured, providerStatus } = await import("@/lib/ai/provider");
    const { getDb, schema } = await import("@/lib/db");
    const [u] = await (await getDb()).insert(schema.users).values({ email: `g-${Math.random()}@x.test`, name: "g", passwordHash: "x" }).returning();
    const seen: { url: string; stream: boolean; format: string; effort: string; content: string }[] = [];
    __setProviderFetchForTests(async (url, init) => {
      const b = JSON.parse(String(init?.body));
      seen.push({ url: String(url), stream: !!b.stream, format: b.response_format.type, effort: b.reasoning_effort, content: b.messages[1].content });
      const no = (m: string) => new Response(JSON.stringify({ error: { message: m } }), { status: 400 });
      if (b.stream) return no("response_format json_schema does not support streaming");
      if (b.response_format.type === "json_schema") return no("This model does not support response format json_schema");
      return new Response(JSON.stringify({ choices: [{ finish_reason: "stop", message: { content: '{"a":"x"}' } }] }), { status: 200 });
    });
    try {
      expect(providerStatus()).toMatchObject({ provider: "groq", model: "openai/gpt-oss-120b", vision: false });
      const r = await generateStructured({ operation: "t", system: "s", userId: u.id, speed: "fast", effort: "low", schema: z.object({ a: z.string() }), onText: () => {}, content: [{ type: "text", text: "look" }, { type: "image", source: { type: "base64", media_type: "image/png", data: "AAAA" } }] });
      expect(r.data).toEqual({ a: "x" });
    } finally {
      __setProviderFetchForTests(undefined);
      process.env = saved;
    }
    expect(seen.map((c) => [c.stream, c.format])).toEqual([[true, "json_schema"], [false, "json_schema"], [false, "json_object"]]);
    expect(seen[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(seen[0].effort).toBe("low");
    expect(seen[0].content).toContain("1 image was left out");
  });
  it("accepts a key pasted with quotes, spaces or a Bearer prefix", async () => {
    const { cleanKey } = await import("@/lib/ai/provider");
    for (const raw of ["xai-abc", ' "xai-abc" ', "Bearer xai-abc", "'xai-abc'\n"]) expect(cleanKey(raw)).toBe("xai-abc");
  });
});

// The packed Chromium only exists for Linux on x64, which is what Vercel runs.
describe.skipIf(process.platform !== "linux" || process.arch !== "x64")("browser checks on serverless", () => {
  it("completes both passes with the browser Vercel uses", async () => {
    const http = await import("node:http");
    const site = http.createServer((_q, r) => r.writeHead(200, { "content-type": "text/html" }).end('<!doctype html><html lang="en"><title>T</title><body><h1>Hello</h1><script>nope()</script></body></html>'));
    await new Promise<void>((ok) => site.listen(0, "127.0.0.1", ok));
    const saved = { ...process.env };
    Object.assign(process.env, { UPSHIFT_CHROMIUM: "sparticuz", UPSHIFT_ALLOW_PRIVATE_URLS: "true", AWS_LAMBDA_JS_RUNTIME: "nodejs22.x" });
    delete process.env.UPSHIFT_CHROMIUM_PATH;
    try {
      const { runBrowser } = await import("@/lib/engines/audit/browser");
      const run = await runBrowser(`http://127.0.0.1:${(site.address() as { port: number }).port}/`);
      expect(run.reason).toBeUndefined();
      expect(run.viewports.map((v) => v.name)).toEqual(["mobile", "desktop"]);
      expect(run.viewports.every((v) => (v.screenshot?.length ?? 0) > 1000)).toBe(true);
      expect(run.pageErrors.join()).toContain("nope");
      expect(run.renderedText).toContain("Hello");
    } finally {
      process.env = saved;
      site.close();
    }
  }, 90_000);
});
