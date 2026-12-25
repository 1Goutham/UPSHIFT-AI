/** Where to go after signing in. Only a path on this site; anything else is ignored. */
export function safeNext(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 300 || !/^\/[A-Za-z0-9]/.test(raw) || /[\\\s]/.test(raw)) return null;
  return raw;
}
