import "server-only";
import { and, asc, desc, eq, inArray, lt } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { ApiError } from "@/lib/api";
import { deleteObject } from "@/lib/storage";

/**
 * Data access. Every function takes the acting user's id and scopes its query
 * to rows that user owns. Child rows are reached only through an owned project.
 */

export async function requireProject(userId: string, projectId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) throw new ApiError(404, "Project not found.");
  const db = await getDb();
  const [p] = await db
    .select()
    .from(schema.projects)
    .where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)))
    .limit(1);
  if (!p) throw new ApiError(404, "Project not found.");
  return p;
}

export async function touchProject(projectId: string) {
  const db = await getDb();
  await db.update(schema.projects).set({ updatedAt: new Date() }).where(eq(schema.projects.id, projectId));
}

export async function logEvent(userId: string, projectId: string | null, type: string, detail: Record<string, unknown> = {}) {
  const db = await getDb();
  await db.insert(schema.events).values({ userId, projectId, type, detail });
}

export async function listProjects(userId: string) {
  const db = await getDb();
  return db.select().from(schema.projects).where(eq(schema.projects.userId, userId)).orderBy(desc(schema.projects.updatedAt));
}

export async function deleteProject(userId: string, projectId: string) {
  await requireProject(userId, projectId);
  const db = await getDb();
  const files = await db.select({ key: schema.artifacts.storageKey }).from(schema.artifacts).where(eq(schema.artifacts.projectId, projectId));
  const evals = await db.select({ summary: schema.evaluations.summary }).from(schema.evaluations).where(eq(schema.evaluations.projectId, projectId));
  const refs = await db.select({ key: schema.referenceImages.storageKey }).from(schema.referenceImages).where(eq(schema.referenceImages.projectId, projectId));
  const keys = [...files.map((f) => f.key), ...refs.map((r) => r.key), ...evals.flatMap((e) => (e.summary.screenshots ?? []).map((s) => s.key))].filter((k): k is string => !!k);
  await db.delete(schema.projects).where(and(eq(schema.projects.id, projectId), eq(schema.projects.userId, userId)));
  // Remove stored uploads and screenshots after the rows are gone.
  for (const k of keys) await deleteObject(k).catch(() => {});
}

export async function nextArtifactVersion(projectId: string) {
  const db = await getDb();
  const [row] = await db
    .select({ v: schema.artifacts.version })
    .from(schema.artifacts)
    .where(eq(schema.artifacts.projectId, projectId))
    .orderBy(desc(schema.artifacts.version))
    .limit(1);
  return (row?.v ?? 0) + 1;
}

export async function getRequirements(projectId: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.requirements)
    .where(eq(schema.requirements.projectId, projectId))
    .orderBy(asc(schema.requirements.position), asc(schema.requirements.createdAt));
}

export async function getWorkspace(userId: string, projectId: string) {
  const project = await requireProject(userId, projectId);
  const db = await getDb();
  const [requirements, prompts, artifacts, evaluations, events, references, shareRows, hookRows] = await Promise.all([
    getRequirements(projectId),
    db.select().from(schema.prompts).where(eq(schema.prompts.projectId, projectId)).orderBy(desc(schema.prompts.createdAt)),
    db.select().from(schema.artifacts).where(eq(schema.artifacts.projectId, projectId)).orderBy(desc(schema.artifacts.version)),
    db.select().from(schema.evaluations).where(eq(schema.evaluations.projectId, projectId)).orderBy(desc(schema.evaluations.createdAt)),
    db.select().from(schema.events).where(eq(schema.events.projectId, projectId)).orderBy(desc(schema.events.createdAt)).limit(80),
    db.select().from(schema.referenceImages).where(eq(schema.referenceImages.projectId, projectId)).orderBy(asc(schema.referenceImages.createdAt)),
    db.select({ id: schema.shares.id }).from(schema.shares).where(eq(schema.shares.projectId, projectId)).limit(1),
    db.select({ lastRunAt: schema.hooks.lastRunAt }).from(schema.hooks).where(eq(schema.hooks.projectId, projectId)).limit(1),
  ]);
  // An audit whose server instance was stopped never reports back: don't show it as running forever.
  for (const e of evaluations) {
    if (e.status !== "running" || Date.now() - e.createdAt.getTime() < 6 * 60_000) continue;
    Object.assign(e, { status: "failed", error: "The audit took too long and was stopped. Run it again.", completedAt: new Date() });
    await db.update(schema.evaluations).set({ status: "failed", error: e.error, completedAt: e.completedAt }).where(and(eq(schema.evaluations.id, e.id), eq(schema.evaluations.status, "running")));
  }
  const evalIds = evaluations.map((e) => e.id);
  const findings = evalIds.length
    ? await db.select().from(schema.findings).where(inArray(schema.findings.evaluationId, evalIds)).orderBy(asc(schema.findings.position))
    : [];
  return { project, requirements, prompts, artifacts, evaluations, findings, events, references, shared: shareRows.length > 0, hook: hookRows[0] ?? null };
}

export type Workspace = Awaited<ReturnType<typeof getWorkspace>>;

/** Remove guest accounts older than a week, with their files. Bounded per call. */
export async function cleanupGuests(limit = 10) {
  const db = await getDb();
  const cutoff = new Date(Date.now() - 7 * 86_400_000);
  const old = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.isGuest, true), lt(schema.users.createdAt, cutoff)))
    .limit(limit);
  for (const u of old) {
    for (const p of await listProjects(u.id)) await deleteProject(u.id, p.id).catch(() => {});
    await db.delete(schema.users).where(eq(schema.users.id, u.id));
  }
}
