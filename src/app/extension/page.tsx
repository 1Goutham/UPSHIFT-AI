import Image from "next/image";
import Link from "next/link";
import hammer from "@/assets/hammer.png";
import { currentUser } from "@/lib/auth/session";
import { InstallSteps } from "@/components/extension-connect";
import { Logo } from "@/components/logo";

export const metadata = { title: "Extension", description: "Analyse and refine prompts inside ChatGPT, Claude, Gemini and Grok." };

const STEPS = [
  ["Write", "Type your prompt as usual. The hammer sits on the prompt box."],
  ["See the gaps", "A count shows what's vague or missing, worked out in your browser."],
  ["Refine or compress", "Make it clearer in Quick, Deep or Expert mode, or cut its tokens."],
  ["Use it", "Replace the prompt in place, or copy it. Undo any time."],
];

export default async function ExtensionPage() {
  const user = await currentUser().catch(() => null);
  const member = user && !user.isGuest;
  return (
    <main className="min-h-dvh bg-bg px-6 text-ink md:px-[4.75vw]">
      <header className="flex items-center justify-between pt-8 md:pt-[5.5vh]">
        <Link href={member ? "/app" : "/"} aria-label="Home" className="bracket-hover bracket-strong">
          <Logo />
        </Link>
        <Link href={member ? "/app" : "/login"} className="bracket bracket-strong text-[15px]">
          <span className="bracket-l">[</span>
          <span className="bracket-t">{member ? "Your work" : "Sign in"}</span>
          <span className="bracket-r">]</span>
        </Link>
      </header>

      <div className="mx-auto max-w-4xl py-16 md:py-24">
        <h1 className="max-w-2xl text-[clamp(2.1rem,5vw,3.5rem)] font-light leading-[1.08] tracking-tight">
          Upshift, inside the <strong className="font-semibold">AI</strong> you already use.
        </h1>
        <div className="mt-9 flex flex-wrap items-center gap-4">
          {/* Full page load: the extension attaches to that page. */}
          <a href="/extension/connect" className="pill pill-solid">
            Add to Chrome
          </a>
          <span className="text-sm text-ink-3">Free. Works on ChatGPT, Claude, Gemini and Grok.</span>
        </div>

        {/* The real button, on a stand-in prompt box. */}
        <div className="relative mt-20 rounded-2xl border border-line bg-panel p-6" aria-hidden>
          <span className="absolute -top-5 right-6 grid h-10 w-10 place-items-center rounded-full border border-line-strong bg-raise shadow-lg">
            <Image src={hammer} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" />
            <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-ink px-1 text-[11px] font-semibold text-bg">7</span>
          </span>
          <p className="pb-10 text-lg text-ink-2">build me a cool website</p>
        </div>

        <ol className="mt-16 grid gap-x-12 gap-y-9 sm:grid-cols-2">
          {STEPS.map(([t, d], i) => (
            <li key={t} className="flex gap-4">
              <span className="font-mono text-sm leading-7 text-ink-3">{i + 1}</span>
              <div>
                <p className="text-lg">{t}</p>
                <p className="mt-0.5 text-sm text-ink-3">{d}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-20 grid gap-12 border-t border-line pt-10 md:grid-cols-2">
          <section aria-labelledby="install-h">
            <h2 id="install-h" className="mb-6 text-lg">
              Install
            </h2>
            <InstallSteps />
          </section>
          <section aria-labelledby="privacy-h">
            <h2 id="privacy-h" className="mb-6 text-lg">
              Private by default
            </h2>
            <ul className="space-y-3 text-sm text-ink-3">
              <li>It runs on those four tools and nowhere else. You can turn it off per site.</li>
              <li>Nothing is sent while you type. Gaps, token counts and compression run in your browser.</li>
              <li>A prompt leaves your browser only when you press Refine or Compress more.</li>
              <li>Token savings are recorded as counts, never text. History is off until you turn it on.</li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}
