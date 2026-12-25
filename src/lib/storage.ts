import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";

/**
 * Object storage for uploads and screenshots.
 *
 * - BLOB_READ_WRITE_TOKEN set -> Vercel Blob, private access. Blob URLs never
 *   reach the browser; files are streamed through the authenticated
 *   /api/projects/:id/files/:key route.
 * - on serverless without a Blob store -> the app's own Postgres, so audits
 *   work with nothing extra to set up.
 * - otherwise -> local disk under .data/uploads (or UPSHIFT_STORAGE_DIR).
 *
 * Keys are server-generated UUIDs, so user input never becomes a path.
 */
const ROOT = process.env.UPSHIFT_STORAGE_DIR ?? path.join(process.cwd(), ".data", "uploads");
const PREFIX = "upshift/";
const ACCESS = (process.env.UPSHIFT_BLOB_ACCESS === "public" ? "public" : "private") as "public" | "private";

export type StorageBackend = "blob" | "database" | "disk";
export const storageBackend = (): StorageBackend => {
  if (process.env.BLOB_READ_WRITE_TOKEN) return "blob";
  // Serverless disks are read-only or thrown away between requests.
  return process.env.VERCEL || process.env.UPSHIFT_STORAGE === "database" ? "database" : "disk";
};

function checkKey(key: string) {
  if (!/^[a-f0-9-]{36}\.[a-z0-9]{1,8}$/.test(key)) throw new Error("Invalid storage key");
  return key;
}

const CONTENT_TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", gif: "image/gif" };

export async function putObject(data: Uint8Array, ext: string): Promise<string> {
  const key = checkKey(`${randomUUID()}.${ext}`);
  if (storageBackend() === "blob") {
    const { put } = await import("@vercel/blob");
    await put(PREFIX + key, Buffer.from(data), { access: ACCESS, addRandomSuffix: false, contentType: CONTENT_TYPES[ext] ?? "application/octet-stream" });
    return key;
  }
  if (storageBackend() === "database") {
    await (await getDb()).insert(schema.files).values({ key, data: Buffer.from(data) });
    return key;
  }
  await fs.mkdir(ROOT, { recursive: true });
  await fs.writeFile(path.join(ROOT, key), data, { mode: 0o600 });
  return key;
}

export async function getObject(key: string): Promise<Buffer> {
  checkKey(key);
  if (storageBackend() === "blob") {
    const { get } = await import("@vercel/blob");
    const res = await get(PREFIX + key, { access: ACCESS });
    if (!res || res.statusCode !== 200 || !res.stream) throw new Error("Object not found");
    return Buffer.from(await new Response(res.stream).arrayBuffer());
  }
  if (storageBackend() === "database") {
    const [row] = await (await getDb()).select({ data: schema.files.data }).from(schema.files).where(eq(schema.files.key, key)).limit(1);
    if (!row) throw new Error("Object not found");
    return Buffer.from(row.data);
  }
  return fs.readFile(path.join(ROOT, key));
}

export async function deleteObject(key: string): Promise<void> {
  checkKey(key);
  if (storageBackend() === "blob") {
    const { del } = await import("@vercel/blob");
    await del(PREFIX + key);
    return;
  }
  if (storageBackend() === "database") {
    await (await getDb()).delete(schema.files).where(eq(schema.files.key, key));
    return;
  }
  await fs.rm(path.join(ROOT, key), { force: true });
}
