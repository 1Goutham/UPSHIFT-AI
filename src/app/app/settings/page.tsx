import Link from "next/link";
import { desc, eq, gte, and } from "drizzle-orm";
import { currentUser } from "@/lib/auth/session";
import { getDb, schema, dbDriver } from "@/lib/db";
import { hasPricing, providerHealth, providerStatus } from "@/lib/ai/provider";
import { DeleteAccount } from "@/components/delete-account";
import { ChangePassword } from "@/components/change-password";
import { Page } from "@/components/page";
import { ExtensionSettings } from "@/components/extension-settings";
import { storageBackend } from "@/lib/storage";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const user = (await currentUser())!;
  const p = providerStatus();
  const db = await getDb();
  const since = new Date(Date.now() - 30 * 86400_000);
  const usage = await db
    .select()
    .from(schema.aiUsage)
    .where(and(eq(schema.aiUsage.userId, user.id), gte(schema.aiUsage.createdAt, since)))
    .orderBy(desc(schema.aiUsage.createdAt));
  const byOp = new Map<string, { calls: number; failed: number; input: number; output: number; cost: number; priced: boolean }>();
  for (const u of usage) {
    const r = byOp.get(u.operation) ?? { calls: 0, failed: 0, input: 0, output: 0, cost: 0, priced: true };
    if (!hasPricing(u.model)) r.priced = false;
    r.calls++;
    if (!u.ok) r.failed++;
    r.input += u.inputTokens;
    r.output += u.outputTokens;
    r.cost += Number(u.estimatedCostUsd);
    byOp.set(u.operation, r);
  }
  const total = [...byOp.values()].reduce((s, r) => s + r.cost, 0);

  const health = await providerHealth();
  const working = health === "ok" || health === "unchecked";
  const rows: [string, string, boolean | null][] = [
    ["AI provider", p.configured ? `${p.label}, ${p.model}${working ? "" : `: ${health}`}` : "Not configured", p.configured && working],
    ...(p.provider === "anthropic" ? ([["Refusal fallback", p.fallbacks ? "Server-side fallback enabled" : "Off", null]] as [string, string, boolean | null][]) : []),
    ["Database", dbDriver() === "postgres" ? "PostgreSQL" : "Embedded (single instance)", dbDriver() === "postgres"],
    ["Browser checks", process.env.UPSHIFT_BROWSER === "off" ? "Off" : "Headless Chromium", process.env.UPSHIFT_BROWSER !== "off"],
    ["File storage", { blob: "Vercel Blob (private)", database: "Database (private)", disk: "Local disk" }[storageBackend()], true],
  ];

  return (
    <Page title="Settings">
      <div className="max-w-3xl space-y-14">
      {!user.isGuest ? (
        <section id="extension">
          <h2 className="mb-4 text-lg">Browser extension</h2>
          <ExtensionSettings />
        </section>
      ) : null}
      <section>
        <h2 className="mb-4 text-lg">Account</h2>
        {user.isGuest ? (
          <Link href="/signup" className="btn btn-accent btn-sm">
            Create an account to keep your audits
          </Link>
        ) : (
          <ChangePassword />
        )}
        <p className="mt-8 text-xs text-ink-3">Your projects and files are private. Material you analyse is sent to the model provider for that request.</p>
        {!user.isGuest ? (
          <div className="mt-4">
            <DeleteAccount email={user.email} />
          </div>
        ) : null}
      </section>
      <section>
        <h2 className="mb-4 text-lg">AI usage, last 30 days</h2>
        <p className="mb-3 text-xs text-ink-3" title="Estimated from list prices. “—” means no price is configured (XAI_PRICE_INPUT / XAI_PRICE_OUTPUT).">Estimates</p>
        {usage.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left font-mono text-[11px] text-ink-3">
                  <th className="py-2 font-normal">Operation</th>
                  <th className="py-2 text-right font-normal">Calls</th>
                  <th className="py-2 text-right font-normal">Tokens in / out</th>
                  <th className="py-2 text-right font-normal">Est. cost</th>
                </tr>
              </thead>
              <tbody>
                {[...byOp.entries()].map(([op, r]) => (
                  <tr key={op} className="border-b border-line">
                    <td className="py-2 text-ink">{op}</td>
                    <td className="py-2 text-right font-mono">
                      {r.calls}
                      {r.failed ? <span className="text-fail"> ({r.failed} failed)</span> : null}
                    </td>
                    <td className="py-2 text-right font-mono text-ink-2">
                      {r.input.toLocaleString()} / {r.output.toLocaleString()}
                    </td>
                    <td className="py-2 text-right font-mono">{r.priced ? `$${r.cost.toFixed(3)}` : r.cost ? `≥ $${r.cost.toFixed(3)}` : "—"}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="py-2 text-ink-3" colSpan={3}>
                    Total
                  </td>
                  <td className="py-2 text-right font-mono text-ink">{[...byOp.values()].every((r) => r.priced) ? `$${total.toFixed(3)}` : "—"}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <p className="text-sm text-ink-3">No model calls yet.</p>
        )}
      </section>
      <section>
        <h2 className="mb-4 text-lg">System</h2>
        <dl className="divide-y divide-line border-y border-line">
          {rows.map(([k, v, ok]) => (
            <div key={k} className="grid grid-cols-[140px_1fr] gap-3 py-2.5 text-sm sm:grid-cols-[180px_1fr]">
              <dt className="text-ink-3">{k}</dt>
              <dd className="flex items-start gap-2 text-ink">
                {ok !== null ? <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${ok ? "bg-pass" : "border border-dashed border-ink-3"}`} aria-hidden /> : null}
                {v}
              </dd>
            </div>
          ))}
        </dl>
        {!p.configured || !working ? (
          <p className="mt-3 text-sm leading-relaxed text-ink-2">
            {!p.configured
              ? "Refining, Compress more and AI review are off until a key is set."
              : health === "key rejected"
                ? `Refining, Compress more and AI review can't run: ${p.label} rejected this server's key.`
                : health === "unreachable"
                  ? `${p.label} didn't answer just now. Refining may fail until it does.`
                  : "Refining, Compress more and AI review can't run: the AI account has no credits or lacks permission."}{" "}
            {health === "unreachable" ? null : (
              <>
                Check it at <code className="font-mono">{p.provider === "groq" ? "console.groq.com" : "console.x.ai"}</code>, set <code className="font-mono">XAI_API_KEY</code> in Vercel, then redeploy.
              </>
            )}
          </p>
        ) : null}
      </section>
      </div>
    </Page>
  );
}
