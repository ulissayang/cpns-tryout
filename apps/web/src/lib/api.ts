import { getAdminAccessToken } from "./adminAuth";

// Satu-satunya alamat API + pola fetch untuk seluruh aplikasi.
export const api = import.meta.env.VITE_API_URL || "http://localhost:8787";

export async function apiFetch(path: string, opts: any = {}) {
  const isForm = typeof FormData !== "undefined" && opts.body instanceof FormData;
  const r = await fetch(`${api}${path}`, {
    ...opts,
    headers: { ...(isForm ? {} : { "Content-Type": "application/json" }), ...(opts.headers || {}) }
  });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error?.message || `Permintaan gagal (HTTP ${r.status})`);
  return d.data;
}

export async function adminFetch(path: string, opts: any = {}) {
  const t = await getAdminAccessToken();
  return apiFetch(path, { ...opts, headers: { Authorization: `Bearer ${t}`, ...(opts.headers || {}) } });
}

export async function publishQuestion(id: string) {
  return adminFetch(`/api/v1/admin/questions/${id}/publish`, { method: "PATCH" });
}

export async function readFileText(f: File | null): Promise<string | null> {
  if (!f) return null;
  return await f.text();
}

export function safeParse<T>(raw: string | null, fallback: T): T {
  try { return raw ? JSON.parse(raw) : fallback; } catch { return fallback; }
}

// Sesi aktif + peta kredensial per sesi (agar hasil lama tetap bisa dibuka
// walau sudah ada sesi baru yang aktif).
export function saveActiveSession(s: any) {
  localStorage.setItem("cpns_active_session", JSON.stringify(s));
  if (s?.id) {
    const map = safeParse<any>(localStorage.getItem("cpns_sessions"), {});
    map[s.id] = { name: s.name || "", token: s.token || "" };
    localStorage.setItem("cpns_sessions", JSON.stringify(map));
  }
}

export function loadActiveSession(): any {
  return safeParse<any>(localStorage.getItem("cpns_active_session"), {});
}

export function sessionCred(sessionId: string): { name: string; token: string } {
  const map = safeParse<any>(localStorage.getItem("cpns_sessions"), {});
  if (map[sessionId]?.token) return map[sessionId];
  const active = loadActiveSession();
  if (active?.id === sessionId) return { name: active.name || "", token: active.token || "" };
  return { name: map[sessionId]?.name || active?.name || "", token: "" };
}

export function fmtDate(s: any, withYear = true): string {
  if (!s) return "-";
  return new Date(s).toLocaleString("id-ID", {
    timeZone: "Asia/Jayapura", day: "numeric", month: "short",
    ...(withYear ? { year: "numeric" as const } : {}), hour: "2-digit", minute: "2-digit"
  });
}

export function statusLabel(s: string): string {
  return s === "submitted" ? "Selesai" : s === "in_progress" ? "Berlangsung" : s === "paused" ? "Dijeda" : s;
}
