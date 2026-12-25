import type { ReactNode } from "react";

/** Every app page uses this frame, so titles and columns stay put as you move around. */
export function Page({ title, intro, aside, children }: { title: string; intro?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-8 md:px-10 md:py-12">
      <header className="mb-9 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="font-mono text-2xl">
            <span className="text-ink-3">[</span> {title} <span className="text-ink-3">]</span>
          </h1>
          {intro ? <p className="mt-2 max-w-xl text-sm text-ink-3">{intro}</p> : null}
        </div>
        {aside}
      </header>
      {children}
    </main>
  );
}
