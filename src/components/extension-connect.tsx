"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Download } from "lucide-react";
import { api, ErrorNote, Spinner } from "./ui";

type State = "looking" | "missing" | "connecting" | "connected" | "error";

/** Finds the installed extension and connects it to the signed-in account in one step. */
export function ExtensionConnect({ name }: { name: string }) {
  const [state, setState] = useState<State>("looking");
  const [error, setError] = useState("");
  const started = useRef(false);
  const tokenId = useRef<string | null>(null);

  const connect = useCallback(async () => {
    started.current = true;
    setState("connecting");
    try {
      const { id, token } = await api<{ id: string; token: string }>("/api/ext/tokens", { method: "POST", json: { label: navigator.userAgent.includes("Edg/") ? "Edge" : "Chrome" } });
      tokenId.current = id;
      window.postMessage({ source: "upshift-app", type: "connect", token }, window.location.origin);
    } catch (err) {
      setError((err as Error).message);
      setState("error");
    }
  }, []);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin || e.data?.source !== "upshift-extension") return;
      if (e.data.type === "present" && !started.current) connect();
      if (e.data.type === "connected") setState("connected");
      if (e.data.type === "failed") {
        // Don't leave a token behind that nothing uses.
        if (tokenId.current) api(`/api/ext/tokens/${tokenId.current}`, { method: "DELETE" }).catch(() => {});
        setError("The extension couldn't save the connection.");
        setState("error");
      }
    };
    window.addEventListener("message", onMessage);
    const ping = () => !started.current && window.postMessage({ source: "upshift-app", type: "ping" }, window.location.origin);
    ping();
    // Keep looking, so installing it in another tab is picked up here.
    const poll = setInterval(ping, 1000);
    const giveUp = setTimeout(() => setState((s) => (s === "looking" ? "missing" : s)), 1500);
    return () => {
      window.removeEventListener("message", onMessage);
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [connect]);

  if (state === "connected")
    return (
      <div className="rise-in space-y-6" role="status">
        <p className="flex items-center gap-3 text-3xl font-light">
          <span className="grid h-9 w-9 place-items-center rounded-full bg-accent text-black">
            <Check className="h-5 w-5" aria-hidden />
          </span>
          Connected
        </p>
        <p className="text-ink-2">Signed in as {name}. Open an AI tool and look for the hammer on the prompt box.</p>
        <div className="flex flex-wrap gap-2">
          {[
            ["ChatGPT", "https://chatgpt.com"],
            ["Claude", "https://claude.ai/new"],
            ["Gemini", "https://gemini.google.com/app"],
            ["Grok", "https://grok.com"],
          ].map(([label, href]) => (
            <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
              {label}
            </a>
          ))}
        </div>
      </div>
    );
  if (state === "missing") return <InstallSteps waiting />;
  if (state === "error")
    return (
      <ErrorNote
        message={error}
        onRetry={() => {
          started.current = false;
          setState("looking");
        }}
      />
    );
  return (
    <p className="flex items-center gap-3 text-ink-2" role="status">
      <Spinner /> {state === "connecting" ? "Connecting" : "Looking for the extension"}
    </p>
  );
}

export function InstallSteps({ waiting = false }: { waiting?: boolean }) {
  const steps: [string, React.ReactNode][] = [
    [
      "Download and unzip",
      <a key="d" href="/upshift-extension.zip" download className="btn btn-primary mt-3">
        <Download className="h-4 w-4" aria-hidden /> Download for Chrome
      </a>,
    ],
    [
      "Open the extensions page",
      <span key="o" className="text-ink-3">
        Go to <code className="select-all font-mono text-ink-2">chrome://extensions</code> and turn on Developer mode, top right.
      </span>,
    ],
    [
      "Load it",
      <span key="l" className="text-ink-3">
        Press Load unpacked and choose the <code className="font-mono text-ink-2">upshift-extension</code> folder.
      </span>,
    ],
  ];
  return (
    <div className="rise-in space-y-8">
      <ol className="space-y-7">
        {steps.map(([title, body], i) => (
          <li key={title} className="flex gap-4">
            <span className="mt-0.5 font-mono text-sm text-ink-3">{i + 1}</span>
            <div className="text-sm">
              <p className="text-base text-ink">{title}</p>
              <div className="mt-1">{body}</div>
            </div>
          </li>
        ))}
      </ol>
      {waiting ? (
        <p className="flex items-center gap-3 border-t border-line pt-5 text-sm text-ink-3" role="status">
          <Spinner /> Keep this page open. It connects by itself once the extension is installed.
        </p>
      ) : null}
    </div>
  );
}
