import { saveSettings } from "../services/settings";

/**
 * Runs only on the Upshift app's own /extension/connect page. The page creates
 * a token for the signed-in user and hands it over here, so nobody has to copy
 * and paste one. Messages are accepted only from this page itself.
 */
const FROM_APP = "upshift-app";
const FROM_EXT = "upshift-extension";
const say = (type: "present" | "connected" | "failed") => window.postMessage({ source: FROM_EXT, type, version: chrome.runtime.getManifest().version }, location.origin);

window.addEventListener("message", async (e: MessageEvent) => {
  if (e.source !== window || e.origin !== location.origin || !chrome.runtime?.id) return;
  const m = e.data as { source?: unknown; type?: unknown; token?: unknown } | null;
  if (!m || m.source !== FROM_APP) return;
  if (m.type === "ping") return say("present");
  if (m.type !== "connect" || typeof m.token !== "string" || !/^upx_[A-Za-z0-9_-]{20,64}$/.test(m.token)) return;
  try {
    await saveSettings({ serverUrl: location.origin, token: m.token });
    say("connected");
  } catch {
    say("failed");
  }
});
say("present");
