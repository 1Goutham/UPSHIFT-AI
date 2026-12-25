import Link from "next/link";
import { desc, eq, inArray } from "drizzle-orm";
import { ArrowUpRight } from "lucide-react";
import { currentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { listProjects } from "@/lib/repo/projects";
import { CONTENT_TYPES } from "@/lib/engines/taxonomy";
import { formatTokens } from "@/lib/tokens/estimate";
import { tokenStats } from "@/lib/tokens/service";
import { NewProject } from "@/components/new-project";
import { Page } from "@/components/page";
import { QuickAudit } from "@/components/quick-audit";

export const metadata = { title: "Home" };

function ago(d: Date) {
  const s = (Date.now() - d.getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

const TOOLS = [
  { href: "/app/refine", title: "Refine a prompt", text: "Turn a rough idea into clear instructions." },
  { href: "/app/tokens", title: "Cut its tokens", text: "Same request, shorter. Nothing you asked for is lost." },
];

export default async function HomePage() {
  const user = (await currentUser())!;
  const projects = await listProjects(user.id);
  const db = await getDb();
  const ids = projects.map((p) => p.id);
  const [arts, playbooks, tokens, stats] = await Promise.all([
    ids.length ? db.select({ projectId: schema.artifacts.projectId, version: schema.artifacts.version }).from(schema.artifacts).where(inArray(schema.artifacts.projectId, ids)) : [],
    db.select({ id: schema.playbooks.id, name: schema.playbooks.name }).from(schema.playbooks).where(eq(schema.playbooks.userId, user.id)).orderBy(desc(schema.playbooks.createdAt)),
    db.select({ id: schema.extTokens.id }).from(schema.extTokens).where(eq(schema.extTokens.userId, user.id)).limit(1),
    tokenStats(user.id),
  ]);
  const versions = new Map<string, number>();
  for (const a of arts) versions.set(a.projectId, Math.max(versions.get(a.projectId) ?? 0, a.version));
  const month = [
    [String(stats.month.refined), stats.month.refined === 1 ? "prompt refined" : "prompts refined"],
    [`≈ ${formatTokens(stats.month.saved)}`, "tokens saved"],
    [String(projects.length), projects.length === 1 ? "project" : "projects"],
  ];

  return (
    <Page
      title="Home"
      aside={
        stats.month.refined || stats.month.saved || projects.length ? (
          <dl className="flex gap-7">
            {month.map(([v, k]) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-xs text-ink-3">{k}</dt>
                <dd className="text-xl font-light tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null
      }
    >
      {!tokens.length && !user.isGuest ? (
        <a href="/extension/connect" className="group mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-xl bg-ink px-6 py-5 text-bg">
          <span>
            <span className="block text-lg">Use Upshift inside ChatGPT, Claude, Gemini and Grok</span>
            <span className="text-sm opacity-65">Add the browser extension. It takes about a minute.</span>
          </span>
          <ArrowUpRight className="nudge h-6 w-6" aria-hidden />
        </a>
      ) : null}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {TOOLS.map((t) => (
          <Link key={t.href} href={t.href} className="group flex min-h-36 flex-col justify-between rounded-xl border border-line bg-panel p-6 transition-colors hover:border-ink-3">
            <ArrowUpRight className="nudge h-5 w-5 self-end text-ink-3 group-hover:text-ink" aria-hidden />
            <span>
              <span className="block text-lg">{t.title}</span>
              <span className="mt-0.5 block text-sm text-ink-3">{t.text}</span>
            </span>
          </Link>
        ))}
        <section className="rounded-xl border border-line bg-panel p-6 md:col-span-2" aria-labelledby="audit-h">
          <h2 id="audit-h" className="text-lg">
            Check a website
          </h2>
          <p className="mb-5 mt-0.5 text-sm text-ink-3">Opened in a real browser, on phone and desktop. You get the issues and the prompt that fixes them.</p>
          <QuickAudit compact />
          <div className="mt-3">
            <NewProject startOpen={false} playbooks={playbooks} />
          </div>
        </section>
      </div>

      {projects.length ? (
        <section className="mt-12" aria-labelledby="list-h">
          <h2 id="list-h" className="mb-2 text-lg">
            Projects
          </h2>
          <ul className="divide-y divide-line border-y border-line">
            {projects.map((p) => (
              <li key={p.id}>
                <Link href={`/app/p/${p.id}`} className="row-hover group grid grid-cols-[1fr_auto] items-center gap-4 px-2 py-4 md:grid-cols-[1fr_140px_90px_90px]">
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] text-ink group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-4">{p.name}</span>
                    {p.goal ? <span className="mt-0.5 block truncate text-sm text-ink-3">{p.goal}</span> : null}
                  </span>
                  <span className="hidden text-sm text-ink-2 md:block">{CONTENT_TYPES.find((c) => c.id === p.contentType)?.label}</span>
                  <span className="hidden font-mono text-xs text-ink-3 md:block">{versions.get(p.id) ? `v${versions.get(p.id)}` : "no output"}</span>
                  <span className="text-right font-mono text-xs text-ink-3">{ago(p.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </Page>
  );
}
