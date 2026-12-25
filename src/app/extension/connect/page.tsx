import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { ExtensionConnect } from "@/components/extension-connect";
import { Logo } from "@/components/logo";

export const metadata = { title: "Connect the extension" };

export default async function ConnectPage() {
  const user = await currentUser();
  if (!user || user.isGuest) redirect("/login?next=/extension/connect");
  return (
    <main className="flex min-h-dvh flex-col bg-bg px-5 py-6 text-ink md:px-12">
      <Link href="/app" aria-label="Your work" className="bracket-hover w-fit">
        <Logo />
      </Link>
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-12">
        <h1 className="mb-8 font-mono text-2xl">
          <span className="text-ink-3">[</span> Extension <span className="text-ink-3">]</span>
        </h1>
        <ExtensionConnect name={user.name} />
      </div>
    </main>
  );
}
