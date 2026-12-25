import { currentUser } from "@/lib/auth/session";
import { listMemories } from "@/lib/repo/memory";
import { MemoryEditor } from "@/components/memory-editor";
import { Page } from "@/components/page";

export const metadata = { title: "Memory" };

export default async function MemoryPage() {
  const user = (await currentUser())!;
  const memories = await listMemories(user.id);
  return (
    <Page title="Memory" intro="Preferences applied to every prompt rewrite. Only what you add here is kept.">
      <div className="max-w-3xl">
        <MemoryEditor initial={memories.map((m) => ({ id: m.id, kind: m.kind, content: m.content, source: m.source }))} />
      </div>
    </Page>
  );
}
