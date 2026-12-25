import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { getDb, dbDriver } from "@/lib/db";
import { configuredKeyKind, providerHealth, providerStatus } from "@/lib/ai/provider";
import { storageBackend } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Liveness + configuration summary. No secrets, no user data. */
export async function GET() {
  const started = Date.now();
  let db = "ok";
  let dbError: string | undefined;
  try {
    await (await getDb()).execute(sql`select 1`);
  } catch (err) {
    db = "error";
    console.error("[health] database", err);
    const e = err as { code?: string; message?: string };
    // A driver error code or our own setup message; never the connection string.
    dbError = e.code ?? (e.message?.startsWith("DATABASE_URL") ? e.message : "connection failed");
  }
  const p = providerStatus();
  const model = await providerHealth();
  const body = {
    status: db === "ok" ? "ok" : "degraded",
    db: { driver: dbDriver(), status: db, error: dbError },
    model: { provider: p.provider, configured: p.configured, model: p.model, status: model, keyKind: p.provider === "xai" && p.configured ? configuredKeyKind() : undefined },
    storage: storageBackend(),
    ms: Date.now() - started,
  };
  return NextResponse.json(body, { status: db === "ok" ? 200 : 503, headers: { "cache-control": "no-store" } });
}
