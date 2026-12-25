import Link from "next/link";
import { currentUser } from "@/lib/auth/session";
import { providerStatus } from "@/lib/ai/provider";
import { Page } from "@/components/page";
import { RefineLab } from "@/components/refine-lab";

export const metadata = { title: "Refine" };

export default async function RefinePage() {
  const user = (await currentUser())!;
  const p = providerStatus();
  return (
    <Page
      title="Refine"
      intro="Turn a rough idea into clear instructions."
      aside={
        <Link href="/extension" className="text-xs text-ink-3 underline decoration-line-strong underline-offset-4 hover:text-ink">
          Use it inside ChatGPT, Claude, Gemini and Grok
        </Link>
      }
    >
      <RefineLab modelReady={p.configured} canSave={!user.isGuest} />
    </Page>
  );
}
