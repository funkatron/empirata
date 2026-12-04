// A short browser-side history of the live connection. It must never hold a seat token or an email.
const KEY = 'empirata.diagnostics';
const LIMIT = 200;
let entries: string[] | null = null;

function load(): string[] {
  if (entries) return entries;
  entries = [];
  try {
    const stored: unknown = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? '[]');
    if (Array.isArray(stored)) entries = stored.filter((line): line is string => typeof line === 'string');
  } catch {
    // Unreadable or unavailable storage: keep the history in memory only.
  }
  return entries;
}

export function note(message: string): void {
  const list = load();
  list.push(`${new Date().toISOString()} ${message}`);
  if (list.length > LIMIT) list.splice(0, list.length - LIMIT);
  try {
    globalThis.sessionStorage?.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage is full or blocked. The in-memory history still works.
  }
}

export function history(): string[] {
  return [...load()];
}
