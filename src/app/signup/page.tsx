import { redirect } from "next/navigation";
import { currentUser } from "@/lib/auth/session";
import { safeNext } from "@/lib/auth/next-path";
import { AuthForm } from "@/components/auth-form";

export const metadata = { title: "Create account" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const next = safeNext((await searchParams).next);
  const user = await currentUser();
  if (user && !user.isGuest) redirect(next ?? "/app");
  return <AuthForm mode="signup" next={next} />;
}
