import { desc, eq } from "drizzle-orm";
import { currentUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { PlaybookList } from "@/components/playbook-list";
import { Page } from "@/components/page";

export const metadata = { title: "Playbooks" };

export default async function PlaybooksPage() {
  const user = (await currentUser())!;
  const db = await getDb();
  const playbooks = await db.select().from(schema.playbooks).where(eq(schema.playbooks.userId, user.id)).orderBy(desc(schema.playbooks.createdAt));
  return (
    <Page title="Playbooks" intro="Requirement sets you saved, ready to start a new project from.">
      <div>
        <PlaybookList playbooks={playbooks.map((p) => ({ id: p.id, name: p.name, contentType: p.contentType, targetTool: p.targetTool, requirements: p.requirements, promptTemplate: p.promptTemplate, createdAt: p.createdAt.toISOString() }))} />
      </div>
    </Page>
  );
}
