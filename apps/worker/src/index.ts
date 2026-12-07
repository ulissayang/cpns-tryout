import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  APP_ENV: string;
  PDF_BUCKET: R2Bucket;
  SITE_STATS: KVNamespace;
  PDF_QUEUE: Queue;
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  PDF_PROCESSOR_URL?: string;
  PDF_PROCESSOR_SECRET: string;
};
type Variables = { adminId: string; adminEmail: string };
const app = new Hono<{ Bindings: Bindings; Variables: Variables }>();
const jsonHeaders = { "Content-Type": "application/json" };
function secret(env: Bindings) { return env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || ""; }
function sbHeaders(env: Bindings) { return { ...jsonHeaders, apikey: secret(env), Authorization: `Bearer ${secret(env)}` }; }
function err(c: any, status: number, message: string, code = "ERROR") { return c.json({ error: { code, message } }, status); }
function isUuid(s: string) { return /^[0-9a-fA-F-]{36}$/.test(s || ""); }
async function readJson(c: any) { return await c.req.json().catch(() => null); }
async function sb(env: Bindings, path: string, init: any = {}) {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...sbHeaders(env), ...(init.headers || {}) } });
  const data: any = await r.json().catch(() => null);
  return { ok: r.ok, status: r.status, data };
}
const rlBuckets = new Map<string, number[]>();
function rateLimited(key: string, max: number, windowMs = 60000): boolean {
  const now = Date.now(); const hits = (rlBuckets.get(key) || []).filter(ts => now - ts <= windowMs);
  if (hits.length >= max) { rlBuckets.set(key, hits); return true; }
  hits.push(now); rlBuckets.set(key, hits); return false;
}
function clientIp(c: any) { return c.req.header("CF-Connecting-IP") || c.req.header("X-Forwarded-For") || "unknown"; }
async function findParticipant(env: Bindings, name: string, codeNorm: string) {
  const hash = await sha256(codeNorm);
  const { ok, data } = await sb(env, `participants?display_name=eq.${encodeURIComponent(name)}&access_code_hash=eq.${hash}&select=id,display_name&limit=1`);
  return ok && Array.isArray(data) && data.length ? data[0] : null;
}
const PUB_SELECT = "id,category,topic,question_text,explanation,tips,correct_option_label,question_options(option_label,option_text,score),question_media(id,media_type,alt_text,sort_order)";
async function getPublishedQuestions(env: Bindings): Promise<any[] | null> {
  if (pubCache && Date.now() - pubCache.at < PUB_CACHE_TTL) return pubCache.data;
  const all: any[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { ok, data } = await sb(env, `questions?status=eq.published&select=${PUB_SELECT}&limit=1000&offset=${offset}`);
    if (!ok || !Array.isArray(data)) return null;
    all.push(...data);
    if (data.length < 1000) break;
  }
  pubCache = { at: Date.now(), data: all };
  return all;
}

async function adminAuth(c: any, next: any) {
  const auth = c.req.header("Authorization") || "";

  if (!auth.startsWith("Bearer ")) {
    return c.json({
      error: {
        code: "MISSING_BEARER_TOKEN",
        message: "Header Authorization Bearer tidak ditemukan."
      }
    }, 401);
  }

  const token = auth.slice(7).trim();

  if (!token) {
    return c.json({
      error: {
        code: "EMPTY_TOKEN",
        message: "Access token kosong."
      }
    }, 401);
  }

  const publishableKey =
    c.env.SUPABASE_PUBLISHABLE_KEY || secret(c.env);

  if (!publishableKey || !secret(c.env)) {
    return c.json({
      error: {
        code: "SUPABASE_CONFIG_ERROR",
        message: "Konfigurasi Supabase Worker belum lengkap."
      }
    }, 503);
  }

  let userRes: Response;

  try {
    userRes = await fetch(
      `${c.env.SUPABASE_URL}/auth/v1/user`,
      {
        headers: {
          apikey: publishableKey,
          Authorization: `Bearer ${token}`
        }
      }
    );
  } catch {
    return c.json({
      error: {
        code: "SUPABASE_CONNECTION_ERROR",
        message: "Tidak dapat menghubungi Supabase Auth."
      }
    }, 503);
  }

  if (!userRes.ok) {
    return c.json({
      error: {
        code: "INVALID_ACCESS_TOKEN",
        message: "Token Supabase tidak valid atau kedaluwarsa."
      }
    }, 401);
  }

  const user: any = await userRes.json().catch(() => null);
  if (!user?.id) return c.json({ error: { code: "INVALID_ACCESS_TOKEN", message: "Token Supabase tidak valid atau kedaluwarsa." } }, 401);

  let profileRes: Response;

  try {
    profileRes = await fetch(
      `${c.env.SUPABASE_URL}/rest/v1/admin_profiles?user_id=eq.${encodeURIComponent(user.id)}&select=user_id,role,display_name`,
      {
        headers: sbHeaders(c.env)
      }
    );
  } catch {
    return c.json({
      error: {
        code: "PROFILE_CONNECTION_ERROR",
        message: "Gagal menghubungi tabel admin_profiles."
      }
    }, 503);
  }

  if (!profileRes.ok) {
    console.error(
      "admin_profile_query_failed",
      profileRes.status
    );

    return c.json({
      error: {
        code: "PROFILE_QUERY_FAILED",
        message: "Gagal membaca profil administrator."
      }
    }, 503);
  }

  const profiles: any[] = await profileRes.json();

  if (!profiles.length || profiles[0].role !== "admin") {
    return c.json({
      error: {
        code: "ADMIN_PROFILE_NOT_FOUND",
        message: "Akun belum terdaftar sebagai administrator."
      }
    }, 403);
  }

  c.set("adminId", user.id);
  c.set("adminEmail", user.email || "");

  await next();
}

// CORS harus mengizinkan domain Pages yang benar-benar digunakan.
// Jika origin tidak cocok, jangan mengirim Access-Control-Allow-Origin: null.
const allowedOrigins = ["https://cpns-tryout.pages.dev", "https://ruang-formasi-cpns.pages.dev", "http://localhost:5173"];
app.use("/api/*", cors({
  origin: (origin) => (origin && (allowedOrigins.includes(origin) || /^https:\/\/[a-z0-9-]+\.(cpns-tryout|ruang-formasi-cpns)\.pages\.dev$/.test(origin)) ? origin : undefined),
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "apikey", "X-Participant-Token"],
  maxAge: 86400
}));
app.get("/api/v1/health", c => c.json({ ok: true, service: "cpns-tryout-api", env: c.env.APP_ENV }));
app.post("/api/v1/stats/visit", async c => {
  const body: any = await c.req.json().catch(() => null);
  const site = body?.site;
  if (!["tryout", "portal"].includes(site)) return err(c, 400, "Situs tidak valid.");
  if (rateLimited(`visit:${clientIp(c)}:${site}`, 30, 60000)) return err(c, 429, "Terlalu sering.");
  const key = `visits:${site}`;
  const cur = Number((await c.env.SITE_STATS.get(key)) || "0");
  await c.env.SITE_STATS.put(key, String(cur + 1));
  return c.json({ data: { site, visits: cur + 1 } });
});
app.get("/api/v1/stats/visits", async c => {
  const [t, p] = await Promise.all([c.env.SITE_STATS.get("visits:tryout"), c.env.SITE_STATS.get("visits:portal")]);
  return c.json({ data: { tryout: Number(t || "0"), portal: Number(p || "0") } });
});
app.get("/api/v1/meta/counts", async c => {
  const counts: Record<string, number> = { TWK: 0, TIU: 0, TKP: 0 };
  for (const cat of ["TWK", "TIU", "TKP"]) counts[cat] = await countRows(c.env, `questions?status=eq.published&category=eq.${cat}&select=id`);
  return c.json({ data: { ...counts, total: counts.TWK + counts.TIU + counts.TKP } });
});
app.get("/api/v1/admin/me", adminAuth, c => c.json({ id: c.get("adminId"), email: c.get("adminEmail"), role: "admin" }));
// Detail hasil sesi untuk admin (tanpa perlu kode peserta): dipakai halaman /admin/hasil/:id.
app.get("/api/v1/admin/sessions/:id/result", adminAuth, async c => {
  const id = c.req.param("id");
  if (!isUuid(id)) return err(c,400,"ID sesi tidak valid.");
  const sr = await sb(c.env, `exam_sessions?id=eq.${encodeURIComponent(id)}&select=id,mode,status,started_at,submitted_at,participants(display_name)`);
  if (!sr.ok || !Array.isArray(sr.data) || !sr.data.length) return err(c,404,"Sesi tidak ditemukan.");
  const s = sr.data[0];
  const rr = await sb(c.env, `exam_results?session_id=eq.${encodeURIComponent(id)}&select=*`);
  const row = rr.ok && Array.isArray(rr.data) ? (rr.data[0] || null) : null;
  const result = row ? await hydrateResult(c.env, row) : null;
  return c.json({ data: { session: { id: s.id, mode: s.mode, status: s.status, started_at: s.started_at, submitted_at: s.submitted_at, participant_name: s.participants?.display_name || "-" }, result } });
});
async function sha256(value: string) { const bytes = new TextEncoder().encode(value); const digest = await crypto.subtle.digest("SHA-256", bytes); return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2,"0")).join(""); }
function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
function shortCode(){const alphabet="ABCDEFGHJKMNPQRSTUVWXYZ23456789";const bytes=crypto.getRandomValues(new Uint8Array(8));let s="";for(const b of bytes)s+=alphabet[b%alphabet.length];return s;}
function formatCode(s:string){return s.slice(0,4)+"-"+s.slice(4);}
function normalizeCode(s:string){return s.toUpperCase().replace(/[^A-Z0-9]/g,"");}
let pubCache: { at: number; data: any[] } | null = null;
const PUB_CACHE_TTL = 60000;
function bustPubCache() { pubCache = null; }
function shuffle<T>(items: T[]): T[] { const a = [...items]; for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; }
async function participantSession(c: any, sessionId: string) {
  const token = c.req.header("X-Participant-Token") || ""; if(!token) return null;
  const candidates = [await sha256(normalizeCode(token))];
  const rawHash = await sha256(token); if(!candidates.includes(rawHash)) candidates.push(rawHash);
  for(const hash of candidates){
    const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${encodeURIComponent(sessionId)}&recovery_token_hash=eq.${hash}&select=*`, {headers:sbHeaders(c.env)});
    if(!r.ok) continue; const rows:any[] = await r.json(); if(rows[0]) return rows[0];
  }
  return null;
} 
// Offload blob besar (snapshot soal sesi & hasil ujian) ke R2; database hanya menyimpan penunjuk {r2_key}. Fallback inline bila R2 gagal.
const snapKey = (sid:string)=>`snapshots/${sid}.json`;
const resKey = (sid:string)=>`results/${sid}.json`;
const pauseKey = (sid:string)=>`pauses/${sid}.json`;
async function getPause(env:any,sid:string){ const p:any=await r2GetJson(env,pauseKey(sid)); return p&&typeof p==="object"?p:null; }
async function r2PutJson(env:any,key:string,obj:any){ try{ await env.PDF_BUCKET.put(key, JSON.stringify(obj), {httpMetadata:{contentType:"application/json"}}); return true; }catch(e){ console.error("r2_put_failed",key,String(e).slice(0,200)); return false; } }
async function r2GetJson(env:any,key:string){ try{ const o=await env.PDF_BUCKET.get(key); if(!o) return null; return await o.json(); }catch(e){ console.error("r2_get_failed",key,String(e).slice(0,200)); return null; } }
async function hydrateSnapshots(env:any, rows:any[]){ if(!rows?.length) return rows; const first=rows[0].question_snapshot_json; if(!first?.r2_key) return rows; const arr:any=await r2GetJson(env, first.r2_key); if(!Array.isArray(arr)) return rows; const byId=new Map(arr.map((s:any)=>[s.id,s])); return rows.map((r:any)=>({...r, question_snapshot_json: byId.get(r.question_id) || arr[(r.sequence_no||1)-1] || r.question_snapshot_json})); }
async function hydrateResult(env:any, row:any){ if(row?.result_json?.r2_key){ const full:any=await r2GetJson(env,row.result_json.r2_key); if(full?.details) row.result_json={details:full.details,...(full.question_times?{question_times:full.question_times}:{})}; } return row; }

// Proporsi tetap simulasi penuh (standar situs mengikuti struktur materi resmi KepmenPANRB 674/2026;
// jumlah per subtopik tidak diterbitkan resmi, ditetapkan di sini agar komposisi tiap simulasi sama).
const FULL_COMPOSITION: Record<string, Record<string, number>> = {
  TWK: { "Nasionalisme": 6, "Integritas": 6, "Bela Negara": 6, "Empat Konsensus Kebangsaan": 6, "Bahasa Indonesia": 6 },
  TIU: { "Verbal Analogi": 4, "Verbal Silogisme": 4, "Verbal Analitis": 4, "Numerik Berhitung": 4, "Deret Angka": 3, "Perbandingan Kuantitatif": 2, "Kecukupan Data": 2, "Analisis Tabel": 2, "Figural Serial": 3, "Figural Rotasi dan Cermin": 1, "Figural Matriks": 3, "Figural Analogi": 3 },
  TKP: { "Pelayanan Publik": 8, "Jejaring Kerja": 8, "Profesionalisme": 8, "Sosial Budaya": 7, "Adaptasi TIK": 7, "Anti Radikalisme": 7 }
};
const TOPIC_GROUP: Record<string, string> = { "Figural Pola Berbeda": "Figural Serial", "Silogisme": "Verbal Silogisme", "Penalaran Analitis": "Verbal Analitis", "Numerik": "Numerik Berhitung", "Matriks Deret": "Deret Angka" };
// Petakan label topik bebas di bank soal ke subtopik kanonis FULL_COMPOSITION,
// agar soal berlabel varian (mis. "Figural — Matriks Dua Aturan") tetap mengisi kuota subtopiknya.
function topicGroup(topic: string): string {
  const t = String(topic || "").trim();
  if (TOPIC_GROUP[t]) return TOPIC_GROUP[t];
  const low = t.toLowerCase();
  if (low.startsWith("figural")) {
    if (low.includes("matriks")) return "Figural Matriks";
    if (low.includes("analogi")) return "Figural Analogi";
    if (low.includes("rotasi") || low.includes("cermin")) return "Figural Rotasi dan Cermin";
    return "Figural Serial";
  }
  if (low.startsWith("numerik")) {
    if (low.includes("deret")) return "Deret Angka";
    if (low.includes("perbandingan")) return "Perbandingan Kuantitatif";
    return "Numerik Berhitung";
  }
  if (low.startsWith("verbal")) {
    if (low.includes("silogisme")) return "Verbal Silogisme";
    if (low.includes("analogi")) return "Verbal Analogi";
    return "Verbal Analitis";
  }
  return t;
}
// Muat seluruh riwayat soal seorang peserta: himpunan soal yang pernah dipakai di sesi mana pun,
// plus kapan terakhir tiap soal terlihat (untuk fallback: pakai lagi yang paling lama dulu).
async function loadSeenMap(env: any, participantId: string): Promise<{ seen: Set<string>; lastSeen: Map<string, number> }> {
  const seen = new Set<string>(); const lastSeen = new Map<string, number>();
  const sr = await fetch(`${env.SUPABASE_URL}/rest/v1/exam_sessions?participant_id=eq.${participantId}&select=id,started_at&order=started_at.desc&limit=500`, { headers: sbHeaders(env) });
  const srows: any[] = (await sr.json().catch(() => [])) as any[];
  if (!sr.ok || !srows.length) return { seen, lastSeen };
  const startedAt = new Map<string, number>(srows.map((s: any) => [s.id, new Date(s.started_at || 0).getTime()]));
  const ids = srows.map((s: any) => s.id);
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    for (let offset = 0; ; offset += 1000) {
      const qr = await fetch(`${env.SUPABASE_URL}/rest/v1/exam_session_questions?session_id=in.(${chunk.join(",")})&select=question_id,session_id&limit=1000&offset=${offset}`, { headers: sbHeaders(env) });
      const qrows: any[] = (await qr.json().catch(() => [])) as any[];
      if (!qr.ok) break;
      for (const r of qrows) {
        seen.add(r.question_id);
        const ts = startedAt.get(r.session_id) ?? 0;
        if (ts > (lastSeen.get(r.question_id) ?? 0)) lastSeen.set(r.question_id, ts);
      }
      if (qrows.length < 1000) break;
      if (offset > 20000) break; // batas pengaman: ~21.000 baris riwayat per chunk
    }
  }
  return { seen, lastSeen };
}
function shuffleFresh(pool: any[], seen: Set<string>, lastSeen: Map<string, number> = new Map()): any[] {
  const fresh = pool.filter(q => !seen.has(q.id));
  const old = pool.filter(q => seen.has(q.id));
  // Fallback bila stok segar habis: soal lama diurutkan dari yang PALING LAMA tidak terlihat
  // (diacak dulu supaya urutan di dalam kelompok waktu yang sama tidak deterministik).
  const shuffledOld = shuffle(old);
  shuffledOld.sort((a, b) => (lastSeen.get(a.id) ?? 0) - (lastSeen.get(b.id) ?? 0));
  return [...shuffle(fresh), ...shuffledOld];
}
// Ambil n soal dengan komposisi subtopik terjamin: setiap subtopik kanonis yang ada di bank
// mendapat minimal 1 soal (bila n mencukupi), sisanya dibagi proporsional mengikuti FULL_COMPOSITION.
// Pada n = total spesifikasi penuh hasilnya persis FULL_COMPOSITION.
function pickScaled(pool: any[], cat: string, n: number, seen: Set<string>, lastSeen: Map<string, number> = new Map()): any[] {
  const spec = FULL_COMPOSITION[cat] || {};
  const topics = Object.keys(spec);
  const byTopic: Record<string, any[]> = {};
  for (const q of pool) { const g = topicGroup(q.topic || ""); (byTopic[g] ||= []).push(q); }
  const availTopics = topics.filter(t => (byTopic[t] || []).length > 0);
  const quota: Record<string, number> = {};
  const specTotal = topics.reduce((s, t) => s + (spec[t] || 0), 0);
  if (n === specTotal && specTotal > 0) {
    // Jumlah penuh: kuota persis FULL_COMPOSITION (tanpa pembulatan proporsional).
    for (const t of topics) quota[t] = spec[t] || 0;
  } else if (n >= availTopics.length && availTopics.length) {
    for (const t of availTopics) quota[t] = 1;
    let rest = n - availTopics.length;
    const totalWeight = availTopics.reduce((s, t) => s + (spec[t] || 1), 0) || 1;
    const fracs = availTopics.map(t => { const raw = rest * (spec[t] || 1) / totalWeight; const base = Math.floor(raw); quota[t] += base; return { t, frac: raw - base }; }).sort((a, b) => b.frac - a.frac);
    let assigned = availTopics.reduce((s, t) => s + quota[t], 0);
    let gi = 0;
    while (assigned < n && fracs.length) { quota[fracs[gi % fracs.length].t]++; assigned++; gi++; if (gi > 10000) break; }
  } else {
    // n lebih kecil dari jumlah subtopik: 1 soal dari n subtopik berbobot terbesar.
    const ordered = [...availTopics].sort((a, b) => (spec[b] || 1) - (spec[a] || 1));
    for (const t of ordered.slice(0, n)) quota[t] = 1;
  }
  // Batasi kuota pada stok tiap stratum; kekurangan dialihkan ke stratum lain yang masih punya stok
  // (fallback hanya bila bank memang kurang dari kuota).
  let shortfall = 0;
  for (const t of topics) { const cap = (byTopic[t] || []).length; if ((quota[t] || 0) > cap) { shortfall += (quota[t] || 0) - cap; quota[t] = cap; } }
  if (shortfall > 0) {
    const ordered = [...topics].sort((a, b) => (spec[b] || 1) - (spec[a] || 1));
    let guard = 0;
    while (shortfall > 0 && guard < 10000) { const t = ordered[guard % ordered.length]; if ((quota[t] || 0) < (byTopic[t] || []).length) { quota[t] = (quota[t] || 0) + 1; shortfall--; } guard++; }
  }
  const picked: any[] = []; const used = new Set<string>();
  for (const t of topics) {
    const want = quota[t] || 0; if (!want) continue;
    for (const q of shuffleFresh(byTopic[t] || [], seen, lastSeen).slice(0, want)) { picked.push(q); used.add(q.id); }
  }
  if (picked.length < n) {
    for (const q of shuffleFresh(pool, seen, lastSeen)) { if (picked.length >= n) break; if (!used.has(q.id)) { picked.push(q); used.add(q.id); } }
  }
  return picked;
}
function pickStratified(pool: any[], cat: string, seen: Set<string>, lastSeen: Map<string, number> = new Map()): any[] {
  const need = Object.values(FULL_COMPOSITION[cat]).reduce((a, b) => a + b, 0);
  return pickScaled(pool, cat, need, seen, lastSeen);
}
app.post("/api/v1/sessions", async c => {
  const body:any = await c.req.json().catch(()=>null);
  const name = String(body?.participant_name||"").trim(); const category = body?.exam_type || "all"; const mode = body?.mode;
  const count = Number(body?.question_count || 30);
  if(name.length<2 || name.length>100 || !["all","TWK","TIU","TKP"].includes(category) || !["practice","simulation"].includes(mode) || !Number.isInteger(count) || count<1 || count>110) return c.json({error:{code:"INVALID_INPUT",message:"Nama, kategori, mode, atau jumlah soal tidak valid."}},400);
  // Batas anti-lonjakan: maks 300 sesi baru per jam (global).
  const hourAgo = new Date(Date.now()-3600*1000).toISOString();
  const recentSessions = await countRows(c.env, `exam_sessions?started_at=gte.${hourAgo}&select=id`);
  if(recentSessions>=300) return err(c,429,"Server sedang sibuk. Coba lagi beberapa menit lagi.","RATE_LIMIT");
  const pCodeRaw = String(body?.participant_code||"").trim();
  const pCodeNormPre = normalizeCode(pCodeRaw);
  if (pCodeRaw && pCodeNormPre.length < 8) return err(c,400,"Kode peserta minimal 8 karakter huruf/angka. Kosongkan untuk dibuatkan otomatis.","CODE_TOO_SHORT");
  // Riwayat soal peserta (berdasarkan nama + kode peserta): soal dari SEMUA sesi sebelumnya
  // ditaruh paling belakang antrean acak, supaya hari ke-2 berbeda dari hari ke-1 dan hari ke-3
  // berbeda dari hari ke-1 DAN ke-2 — sampai stok tiap stratum habis, baru soal yang paling
  // lama tidak terlihat dipakai lagi (fallback, paling lama dulu). Riwayat tidak pernah direset.
  const seenQ = new Set<string>();
  const lastSeenQ = new Map<string, number>();
  if (pCodeNormPre.length >= 8) {
    const existing = await findParticipant(c.env, name, pCodeNormPre);
    if (existing) {
      const seen = await loadSeenMap(c.env, existing.id);
      for (const id of seen.seen) seenQ.add(id);
      for (const [id, ts] of seen.lastSeen) lastSeenQ.set(id, ts);
    }
  }
  const available = await getPublishedQuestions(c.env);
  if (!available) return err(c,500,"Tidak dapat mengambil bank soal.");
  const byCat:Record<string,any[]>={TWK:[],TIU:[],TKP:[]};
  for(const q of available){ if(byCat[q.category]) byCat[q.category].push(q); }
  const totalAvail = category==="all" ? available.length : (byCat[category]?.length||0);
  let selected:any[]=[];
  const fullNeed = (cat:string)=>Object.values(FULL_COMPOSITION[cat]||{}).reduce((a,b)=>a+b,0);
  // Komposisi subtopik selalu terjamin (semua mode): sesi sejumlah penuh memakai FULL_COMPOSITION persis,
  // sesi sebagian memakai versi terskala (minimal 1 per subtopik bila jumlah soal mencukupi).
  if(category==="all"&&count===110){
    for(const cat of ["TWK","TIU","TKP"]) selected.push(...pickStratified(byCat[cat],cat,seenQ,lastSeenQ));
  } else if(category!=="all"&&count===fullNeed(category)){
    selected = pickStratified(byCat[category]||[],category,seenQ,lastSeenQ);
  } else if(category==="all"){
    const weights:Record<string,number>={TWK:30,TIU:35,TKP:45};
    const alloc:Record<string,number>={TWK:0,TIU:0,TKP:0};
    let assigned=0;
    const fracs=["TWK","TIU","TKP"].map(cat=>{const raw=count*weights[cat]/110;const base=Math.floor(raw);alloc[cat]=Math.min(base,byCat[cat].length);assigned+=alloc[cat];return{cat,frac:raw-base};}).sort((a,b)=>b.frac-a.frac);
    let guard=0;
    while(assigned<count && guard<1000){ const cat=fracs[guard%3].cat; if(alloc[cat]<byCat[cat].length){alloc[cat]++;assigned++;} guard++; }
    for(const cat of ["TWK","TIU","TKP"]) selected.push(...pickScaled(byCat[cat],cat,alloc[cat],seenQ,lastSeenQ));
  } else {
    selected = pickScaled(byCat[category]||[],category,count,seenQ,lastSeenQ);
  }
  if(selected.length<count) return c.json({error:{code:"NOT_ENOUGH_QUESTIONS",message:`Soal terbit tersedia ${totalAvail}, sedangkan ${count} dibutuhkan.`}},409);
  // Identitas peserta tetap: nama + kode peserta. Kode sama = peserta yang sama lintas sesi.
  let participant: any = null;
  let participantCodeOut = "";
  const pCodeNorm = pCodeNormPre;
  if (pCodeNorm.length >= 8) {
    const found = await findParticipant(c.env, name, pCodeNorm);
    if (found) { participant = found; participantCodeOut = formatCode(pCodeNorm.slice(0,8)); }
    else {
      const pHash = await sha256(pCodeNorm);
      const cr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({display_name:name,access_code_hash:pHash})});
      const crows:any[] = (await cr.json().catch(()=>[])) as any[];
      if (cr.ok && crows.length) { participant = crows[0]; participantCodeOut = formatCode(pCodeNorm.slice(0,8)); }
      else { const retry = await findParticipant(c.env, name, pCodeNorm); if (retry) { participant = retry; participantCodeOut = formatCode(pCodeNorm.slice(0,8)); } }
    }
  }
  if (!participant) {
    const gen = shortCode(); participantCodeOut = formatCode(gen);
    const gHash = await sha256(gen);
    let cr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({display_name:name,access_code_hash:gHash})});
    let crows:any[] = (await cr.json().catch(()=>[])) as any[];
    if (!cr.ok) { // kolom access_code_hash mungkin belum ada -> jalur lama
      cr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({display_name:name})});
      crows = (await cr.json().catch(()=>[])) as any[];
      participantCodeOut = "";
    }
    if (!cr.ok || !crows.length) return c.json({error:{message:"Gagal membuat peserta."}},500);
    participant = crows[0];
  }
  const activeCount = await countRows(c.env, `exam_sessions?participant_id=eq.${participant.id}&status=in.(in_progress,paused)&select=id`);
  if(activeCount>=3) return err(c,429,"Kamu sudah punya 3 sesi yang belum selesai. Selesaikan atau pulihkan sesi yang ada dulu.","TOO_MANY_ACTIVE");
  const code = shortCode(); const recoveryToken = formatCode(code); const tokenHash = await sha256(code);
  const duration = mode === "simulation" ? Math.ceil(count * (100*60/110)) : 0;
  const expires = mode === "simulation" ? new Date(Date.now()+duration*1000).toISOString() : null;
  const sessionRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({participant_id:participant.id,mode,status:"in_progress",duration_seconds:duration,expires_at:expires,recovery_token_hash:tokenHash})});
  const sessions:any[] = await sessionRes.json(); if(!sessionRes.ok) return c.json({error:{message:"Gagal membuat sesi ujian."}},500);
  const session = sessions[0]; const snaps = selected.map((q:any)=>({id:q.id,category:q.category,topic:q.topic,question_text:q.question_text,explanation:q.explanation,tips:q.tips,correct_option_label:q.correct_option_label,options:shuffle(q.question_options||[]),media:(q.question_media||[]).filter((m:any)=>m.media_type==="image").sort((a:any,b:any)=>(a.sort_order||0)-(b.sort_order||0)).map((m:any)=>({id:m.id,alt_text:m.alt_text||null,sort_order:m.sort_order||0}))})); const snapStored = await r2PutJson(c.env, snapKey(session.id), snaps); const rows = selected.map((q:any,i:number)=>({session_id:session.id,question_id:q.id,sequence_no:i+1,question_snapshot_json: snapStored ? {r2_key:snapKey(session.id)} : snaps[i], option_order_json:[]}));
  const insert = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions`,{method:"POST",headers:sbHeaders(c.env),body:JSON.stringify(rows)});
  if(!insert.ok) { await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${session.id}`,{method:"DELETE",headers:sbHeaders(c.env)}).catch(()=>null); try{ await c.env.PDF_BUCKET.delete(snapKey(session.id)); }catch{} return err(c,500,"Gagal menyimpan soal sesi. Coba lagi."); }
  const questions = snaps.map((x:any)=>({id:x.id,category:x.category,topic:x.topic,text:x.question_text,media:x.media||[],options:x.options.map((o:any)=>({label:o.option_label,text:o.option_text}))}));
  return c.json({data:{id:session.id,name,mode,category,question_count:count,expires_at:expires,duration_seconds:duration,recovery_token:recoveryToken,participant_code:participantCodeOut,questions}},201);
});
app.post("/api/v1/sessions/history", async c => {
  const body:any = await readJson(c);
  const name = String(body?.participant_name||"").trim();
  const norm = normalizeCode(String(body?.participant_code||"").trim());
  if (name.length<2 || norm.length<4) return err(c,400,"Nama dan kode peserta wajib diisi.");
  if (rateLimited(`history:${clientIp(c)}:${name.toLowerCase()}`, 20)) return err(c,429,"Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.","RATE_LIMIT");
  const participant = await findParticipant(c.env, name, norm);
  if (!participant) return err(c,404,"Peserta tidak ditemukan. Periksa nama dan kode peserta.");
  const prows = [participant];
  const histUrl = `${c.env.SUPABASE_URL}/rest/v1/exam_sessions?participant_id=eq.${prows[0].id}&select=id,mode,status,started_at,submitted_at,expires_at,duration_seconds,exam_results(total_score,category_scores_json,correct_count,wrong_count,unanswered_count)&order=started_at.desc&limit=50`;
  const sr = await fetch(histUrl,{headers:sbHeaders(c.env)});
  let srows:any[] = (await sr.json().catch(()=>[])) as any[];
  if (!sr.ok) return c.json({error:{message:"Gagal memuat riwayat."}},500);
  const expiredRows = srows.filter(isExpiredSim);
  if (expiredRows.length) { for (const es of expiredRows) await finalizeSession(c.env, es, {}); const sr2 = await fetch(histUrl,{headers:sbHeaders(c.env)}); if (sr2.ok) srows = (await sr2.json().catch(()=>srows)) as any[]; }
  const sessions = srows.map((s:any)=>({id:s.id,mode:s.mode,status:s.status,started_at:s.started_at,submitted_at:s.submitted_at,total_score:s.exam_results?.[0]?.total_score ?? s.exam_results?.total_score ?? null,category_scores:s.exam_results?.[0]?.category_scores_json ?? s.exam_results?.category_scores_json ?? null,correct_count:s.exam_results?.[0]?.correct_count ?? s.exam_results?.correct_count ?? null,question_count:null as number|null}));
  // Agregat progres dari detail hasil (tidak mengembalikan result_json mentah).
  const submittedIds = sessions.filter((s:any)=>s.status==="submitted").map((s:any)=>s.id);
  const perCat: Record<string,any> = { TWK:{answered:0,correct:0,total:0,score_sum:0,sessions:0}, TIU:{answered:0,correct:0,total:0,score_sum:0,sessions:0}, TKP:{answered:0,correct:0,total:0,score_sum:0,sessions:0} };
  const FULL: Record<string,number> = { TWK:30, TIU:35, TKP:45 }; const AMBANG: Record<string,number> = { TWK:65, TIU:80, TKP:166 };
  const thresholdPassed: Record<string,boolean> = { TWK:false, TIU:false, TKP:false };
  const topicMap = new Map<string,{wrong:number,answered:number}>();
  if (submittedIds.length) {
    const rr = await sb(c.env, `exam_results?session_id=in.(${submittedIds.join(",")})&select=session_id,result_json`);
    if (rr.ok && Array.isArray(rr.data)) {
      const bySession = new Map<string,any[]>(); await Promise.all(rr.data.map(async (r:any)=>{ let d:any[]=r.result_json?.details||[]; if(r.result_json?.r2_key){ const full:any=await r2GetJson(c.env,r.result_json.r2_key); d=full?.details||[]; } bySession.set(r.session_id,d); }));
      for (const s of sessions) {
        const details:any[] = bySession.get(s.id) || [];
        if (!details.length) continue;
        s.question_count = details.length;
        const catCount: Record<string,number> = {};
        for (const d of details) {
          const cat = d.category; if (!perCat[cat]) continue;
          catCount[cat]=(catCount[cat]||0)+1;
          perCat[cat].total++;
          const answered = !!d.selected_option_label;
          const isCorrect = cat==="TKP" ? d.score===5 : (answered && d.selected_option_label===d.correct_option_label);
          if (answered) perCat[cat].answered++;
          if (isCorrect) perCat[cat].correct++;
          if (answered && d.topic) {
            const tm = topicMap.get(d.topic) || {wrong:0,answered:0};
            tm.answered++; if (!isCorrect) tm.wrong++;
            topicMap.set(d.topic, tm);
          }
        }
        for (const cat of Object.keys(catCount)) {
          perCat[cat].sessions++;
          perCat[cat].score_sum += Number(s.category_scores?.[cat]||0);
          if (catCount[cat]===FULL[cat] && Number(s.category_scores?.[cat]||0) >= AMBANG[cat]) thresholdPassed[cat]=true;
        }
      }
    }
  }
  const weakestTopics = [...topicMap.entries()].filter(([,v])=>v.wrong>0).sort((a,b)=>b[1].wrong-a[1].wrong).slice(0,5).map(([topic,v])=>({topic,wrong:v.wrong,answered:v.answered}));
  const stats = { per_category: perCat, threshold_passed: thresholdPassed, weakest_topics: weakestTopics };
  return c.json({data:{name:prows[0].display_name,sessions,stats}});
});
app.post("/api/v1/sessions/history/open", async c => {
  const body:any = await readJson(c);
  const name = String(body?.participant_name||"").trim();
  const norm = normalizeCode(String(body?.participant_code||"").trim());
  const sessionId = String(body?.session_id||"");
  if (name.length<2 || norm.length<4 || !isUuid(sessionId)) return err(c,400,"Data tidak valid.");
  if (rateLimited(`history-open:${clientIp(c)}:${name.toLowerCase()}`, 20)) return err(c,429,"Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.","RATE_LIMIT");
  const participant = await findParticipant(c.env, name, norm);
  if (!participant) return err(c,404,"Sesi tidak ditemukan. Periksa nama dan kode peserta.");
  const sr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${encodeURIComponent(sessionId)}&participant_id=eq.${participant.id}&select=id,status,mode,expires_at,duration_seconds,started_at`,{headers:sbHeaders(c.env)});
  const srows:any[] = (await sr.json().catch(()=>[])) as any[];
  if (!sr.ok || !srows.length) return err(c,404,"Sesi tidak ditemukan. Periksa nama dan kode peserta.");
  const session = srows[0];
  if (isExpiredSim(session)) { await finalizeSession(c.env, session, {}); session.status = "submitted"; }
  const code = shortCode(); const tokenHash = await sha256(code);
  const ur = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${encodeURIComponent(sessionId)}`,{method:"PATCH",headers:sbHeaders(c.env),body:JSON.stringify({recovery_token_hash:tokenHash})});
  if (!ur.ok) return c.json({error:{message:"Gagal membuka sesi."}},500);
  return c.json({data:{id:session.id,status:session.status,mode:session.mode,expires_at:session.expires_at,duration_seconds:session.duration_seconds,recovery_token:formatCode(code)}});
});
app.post("/api/v1/sessions/recover", async c=>{
  const body:any=await c.req.json().catch(()=>null);const name=String(body?.participant_name||"").trim();const token=String(body?.recovery_token||"").trim();const norm=normalizeCode(token);if(name.length<2||norm.length<6)return c.json({error:{message:"Nama dan kode pemulihan wajib diisi."}},400);
  if (rateLimited(`recover:${clientIp(c)}:${name.toLowerCase()}`, 20)) return err(c,429,"Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.","RATE_LIMIT");
  let rows:any[]=[];let ok=false;
  for(const hash of [await sha256(norm), await sha256(token)]){const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?recovery_token_hash=eq.${hash}&select=id,participant_id,mode,status,expires_at,duration_seconds,started_at`,{headers:sbHeaders(c.env)});rows=await r.json();ok=r.ok;if(ok&&rows.length)break;}
  if(!ok||!rows.length)return err(c,404,"Sesi tidak ditemukan. Periksa nama dan kode pemulihan.");
  const session=rows[0];if(isExpiredSim(session)){ await finalizeSession(c.env,session,{}); session.status="submitted"; }const pr=await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants?id=eq.${session.participant_id}&select=display_name`,{headers:sbHeaders(c.env)});const people:any[]=await pr.json();if(!people.length||people[0].display_name.trim().toLowerCase()!==name.toLowerCase())return err(c,404,"Sesi tidak ditemukan. Periksa nama dan kode pemulihan.");
  return c.json({data:{id:session.id,name:people[0].display_name,mode:session.mode,status:session.status,expires_at:session.expires_at,duration_seconds:session.duration_seconds,recovery_token:norm.length===8?formatCode(norm):token}});
});

async function finalizeSession(env:any, session:any, qTimes:any={}): Promise<any|null> {
  const existingResult = async () => { const rr=await sb(env, `exam_results?session_id=eq.${session.id}&select=*`); const row = rr.ok && Array.isArray(rr.data) ? (rr.data[0]||null) : null; return row ? await hydrateResult(env,row) : null; };
  if(session.status!=="in_progress"&&session.status!=="paused"){ const ex=await existingResult(); if(ex) return ex; }
  else {
    const lock = await sb(env, `exam_sessions?id=eq.${session.id}&status=in.(in_progress,paused)`, { method:"PATCH", headers:{Prefer:"return=representation"}, body:JSON.stringify({status:"submitted",submitted_at:new Date().toISOString()}) });
    if (!lock.ok) return null;
    if (!Array.isArray(lock.data) || !lock.data.length) { const ex=await existingResult(); return ex; }
  }
  const qr=await fetch(`${env.SUPABASE_URL}/rest/v1/exam_session_questions?session_id=eq.${session.id}&select=question_id,sequence_no,question_snapshot_json&order=sequence_no.asc`,{headers:sbHeaders(env)}); const questions:any[]=await hydrateSnapshots(env, await qr.json());
  const ar=await fetch(`${env.SUPABASE_URL}/rest/v1/exam_answers?session_id=eq.${session.id}&select=question_id,selected_option_label,answered_at`,{headers:sbHeaders(env)}); const answers:any[]=await ar.json(); const answerMap=new Map(answers.map((a:any)=>[a.question_id,a.selected_option_label]));
  let total=0,correct=0,wrong=0,unanswered=0;const cats:any={TWK:0,TIU:0,TKP:0};const detail:any[]=[];
  for(const row of questions){const q:any=row.question_snapshot_json;const selected=answerMap.get(row.question_id);const option=(q.options||[]).find((o:any)=>o.option_label===selected);let score=0;if(!selected)unanswered++;else if(q.category==="TKP"){score=Number(option?.score||0);if(score===5)correct++;else wrong++;}else if(selected===q.correct_option_label){score=5;correct++;}else wrong++;total+=score;cats[q.category]=(cats[q.category]||0)+score;detail.push({question_id:row.question_id,sequence_no:row.sequence_no,question_text:q.question_text,media:q.media||[],options:q.options,selected_option_label:selected||null,correct_option_label:q.correct_option_label,score,explanation:q.explanation,tips:q.tips,category:q.category,topic:q.topic||null,...(qTimes[row.question_id]!=null?{time_seconds:qTimes[row.question_id]}:{})});}
  const lastAns=answers.reduce((m:number,a:any)=>{const ts=a.answered_at?new Date(a.answered_at).getTime():0;return ts>m?ts:m;},0); const pauseInfo=await getPause(env,session.id); let pausedTotal=pauseInfo?.paused_total_seconds||0; if(session.status==="paused"&&pauseInfo?.paused_at) pausedTotal+=Math.max(0,Math.floor((Date.now()-new Date(pauseInfo.paused_at).getTime())/1000)); let duration:number; if(session.mode==="simulation"){ const remainingNow = session.status==="paused" ? (typeof pauseInfo?.remaining_seconds==="number"?pauseInfo.remaining_seconds:0) : Math.max(0,Math.floor((new Date(session.expires_at).getTime()-Date.now())/1000)); duration=Math.max(0,(session.duration_seconds||0)-remainingNow); } else { const endTs=lastAns||Date.now(); duration=Math.max(0,Math.floor((endTs-new Date(session.started_at).getTime())/1000)-pausedTotal); }
  const resStored = await r2PutJson(env, resKey(session.id), {details:detail,question_times:qTimes}); const result={total_score:total,category_scores_json:cats,correct_count:correct,wrong_count:wrong,unanswered_count:unanswered,duration_seconds:duration,result_json: resStored ? {r2_key:resKey(session.id),details:[]} : {details:detail,question_times:qTimes}};
  const rr=await fetch(`${env.SUPABASE_URL}/rest/v1/exam_results`,{method:"POST",headers:{...sbHeaders(env),Prefer:"return=representation"},body:JSON.stringify({session_id:session.id,...result})});const results:any[]=(await rr.json().catch(()=>[])) as any[];if(!rr.ok){const ex=await existingResult(); if(ex) return ex; return null;}
  try{ await env.PDF_BUCKET.delete(pauseKey(session.id)); }catch{} return {...results[0],result_json:{details:detail,question_times:qTimes},answered_count:questions.length-unanswered};
}
function isExpiredSim(s:any){ return s?.mode==="simulation" && s?.status==="in_progress" && !!s?.expires_at && new Date(s.expires_at).getTime()<=Date.now(); }
async function sweepExpiredGlobal(env:any){ try{ const nowIso=encodeURIComponent(new Date().toISOString()); const r=await sb(env, `exam_sessions?mode=eq.simulation&status=eq.in_progress&expires_at=lt.${nowIso}&select=id,mode,status,expires_at,duration_seconds,started_at&limit=25`); if(r.ok&&Array.isArray(r.data)){ for(const s of r.data){ if(isExpiredSim(s)) await finalizeSession(env,s,{}); } } }catch(e){ console.error("sweep_expired_failed",String(e).slice(0,200)); } }
app.get("/api/v1/sessions/:id", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Sesi tidak ditemukan atau token pemulihan salah."}},401);
  if(isExpiredSim(session)){ await finalizeSession(c.env,session,{}); session.status="submitted"; }
  const q = await sb(c.env, `exam_session_questions?session_id=eq.${session.id}&select=sequence_no,question_snapshot_json&order=sequence_no.asc`);
  const a = await sb(c.env, `exam_answers?session_id=eq.${session.id}&select=question_id,selected_option_label`);
  if (!q.ok || !Array.isArray(q.data) || !a.ok || !Array.isArray(a.data)) return err(c,500,"Gagal memuat sesi ujian.");
  const qs:any[] = await hydrateSnapshots(c.env, q.data); const answers:any[] = a.data;
  let remainingSeconds:number|null=null;
  if(session.status==="paused"){ const p=await getPause(c.env,session.id); remainingSeconds = p&&typeof p.remaining_seconds==="number" ? p.remaining_seconds : null; }
  else if(session.mode==="simulation"&&session.expires_at){ remainingSeconds=Math.max(0,Math.floor((new Date(session.expires_at).getTime()-Date.now())/1000)); }
  return c.json({data:{id:session.id,status:session.status,mode:session.mode,expires_at:session.expires_at,duration_seconds:session.duration_seconds,remaining_seconds:remainingSeconds,questions:qs.map((r:any)=>{const x=r.question_snapshot_json;return {id:x.id,category:x.category,topic:x.topic,text:x.question_text,media:x.media||[],options:(x.options||[]).map((o:any)=>({label:o.option_label,text:o.option_text}))}}),answers}});
});
app.put("/api/v1/sessions/:id/answers", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Token peserta tidak valid."}},401);
  if(session.status!=="in_progress") return c.json({error:{message: session.status==="paused"?"Sesi sedang dijeda. Lanjutkan dulu untuk menjawab.":"Sesi sudah ditutup."}},409);
  if(isExpiredSim(session)){ await finalizeSession(c.env,session,{}); return c.json({error:{message:"Waktu ujian sudah habis. Jawabanmu sudah terkumpul otomatis."}},410); }
  const body:any=await c.req.json().catch(()=>null); if(!body?.question_id || !["A","B","C","D","E"].includes(body.selected_option_label)) return c.json({error:{message:"Jawaban tidak valid."}},400);
  const check=await sb(c.env, `exam_session_questions?session_id=eq.${session.id}&question_id=eq.${encodeURIComponent(body.question_id)}&select=question_snapshot_json`); if(!check.ok||!Array.isArray(check.data))return err(c,500,"Gagal memeriksa soal sesi."); if(!check.data.length)return err(c,403,"Soal bukan bagian dari sesi ini."); let snapOne:any=check.data[0].question_snapshot_json; if(snapOne?.r2_key){ const arr:any=await r2GetJson(c.env,snapOne.r2_key); snapOne=Array.isArray(arr)?arr.find((s:any)=>s.id===body.question_id):null; } const snapOpts:any[]=snapOne?.options||[]; if(!snapOpts.some((o:any)=>o.option_label===body.selected_option_label))return err(c,400,"Pilihan jawaban tidak tersedia untuk soal ini.");
  const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_answers?on_conflict=session_id,question_id`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify({session_id:session.id,question_id:body.question_id,selected_option_label:body.selected_option_label,answered_at:new Date().toISOString(),revision:1})});
  const data=await r.json(); return c.json({data},r.status as any);
});
app.post("/api/v1/sessions/:id/pause", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Token peserta tidak valid."}},401);
  if(session.status==="paused"){ const p=await getPause(c.env,session.id); return c.json({data:{id:session.id,status:"paused",remaining_seconds:p?.remaining_seconds??null}}); }
  if(session.status!=="in_progress") return c.json({error:{message:"Sesi sudah ditutup."}},409);
  let remaining:number|null=null;
  if(session.mode==="simulation"){ remaining=Math.floor((new Date(session.expires_at).getTime()-Date.now())/1000); if(remaining<=0) return c.json({error:{message:"Waktu ujian sudah habis."}},410); }
  const prev=await getPause(c.env,session.id);
  const stored=await r2PutJson(c.env, pauseKey(session.id), {remaining_seconds:remaining, paused_at:new Date().toISOString(), paused_total_seconds: prev?.paused_total_seconds||0});
  if(!stored) return err(c,500,"Gagal menjeda sesi. Coba lagi.");
  const lock=await sb(c.env, `exam_sessions?id=eq.${session.id}&status=eq.in_progress`, {method:"PATCH", headers:{Prefer:"return=representation"}, body:JSON.stringify({status:"paused"})});
  if(!lock.ok||!Array.isArray(lock.data)||!lock.data.length) return err(c,409,"Sesi tidak dapat dijeda.");
  return c.json({data:{id:session.id,status:"paused",remaining_seconds:remaining}});
});
app.post("/api/v1/sessions/:id/resume", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Token peserta tidak valid."}},401);
  if(session.status==="in_progress") return c.json({data:{id:session.id,status:"in_progress",expires_at:session.expires_at,remaining_seconds: session.mode==="simulation"?Math.max(0,Math.floor((new Date(session.expires_at).getTime()-Date.now())/1000)):null}});
  if(session.status!=="paused") return c.json({error:{message:"Sesi sudah ditutup."}},409);
  const p=await getPause(c.env,session.id);
  const pausedTotal=(p?.paused_total_seconds||0)+(p?.paused_at?Math.max(0,Math.floor((Date.now()-new Date(p.paused_at).getTime())/1000)):0);
  let expires=session.expires_at, remaining:number|null=null;
  if(session.mode==="simulation"){ remaining = p&&typeof p.remaining_seconds==="number" ? p.remaining_seconds : (session.duration_seconds||0); expires=new Date(Date.now()+(remaining as number)*1000).toISOString(); }
  await r2PutJson(c.env, pauseKey(session.id), {remaining_seconds:null, paused_at:null, paused_total_seconds:pausedTotal});
  const lock=await sb(c.env, `exam_sessions?id=eq.${session.id}&status=eq.paused`, {method:"PATCH", headers:{Prefer:"return=representation"}, body:JSON.stringify({status:"in_progress",expires_at:expires})});
  if(!lock.ok||!Array.isArray(lock.data)||!lock.data.length) return err(c,409,"Sesi tidak dapat dilanjutkan.");
  return c.json({data:{id:session.id,status:"in_progress",expires_at:expires,remaining_seconds:remaining}});
});
app.post("/api/v1/sessions/:id/submit", async c => {
  const session=await participantSession(c,c.req.param("id")); if(!session)return c.json({error:{message:"Token peserta tidak valid."}},401);
  const submitBody:any=await c.req.json().catch(()=>({})); const rawTimes=(submitBody&&typeof submitBody.question_times==="object"&&submitBody.question_times)||{}; const qTimes:any={}; for(const [qid,v] of Object.entries(rawTimes)){ const n=Number(v); if(Number.isFinite(n)&&n>=0) qTimes[qid]=Math.min(86400,Math.round(n)); }
  const done=await finalizeSession(c.env,session,qTimes);
  if(done) return c.json({data:done});
  return err(c,500,"Gagal menyimpan hasil ujian.");
});
app.get("/api/v1/sessions/:id/result", async c=>{const session=await participantSession(c,c.req.param("id"));if(!session)return c.json({error:{message:"Token peserta tidak valid."}},401);if(session.status!=="submitted"&&session.status!=="expired")return c.json({error:{message:"Ujian belum selesai."}},409);const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_results?session_id=eq.${session.id}&select=*`,{headers:sbHeaders(c.env)});const rows:any[]=await r.json();return c.json({data: rows[0] ? await hydrateResult(c.env,rows[0]) : null});});
app.get("/api/v1/admin/questions", adminAuth, async c => {
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?status=neq.archived&select=*,question_options(*),question_media(*)&order=created_at.desc&limit=1000`, { headers: sbHeaders(c.env) });
  return c.json({ data: await r.json() }, r.status as any);
});
app.post("/api/v1/admin/questions", adminAuth, async c => {
  bustPubCache();
  const body: any = await c.req.json().catch(() => null);
  if (!body?.category || !body?.question_text) return c.json({ error: { message: "Kategori dan teks soal wajib diisi." } }, 400);
  if (!["TWK","TIU","TKP"].includes(body.category)) return err(c,400,"Kategori harus TWK, TIU, atau TKP.");
  if (Array.isArray(body.options)) { const labels = body.options.map((o:any,i:number)=>o.option_label||String.fromCharCode(65+i)); if (new Set(labels).size!==labels.length) return err(c,400,"Label pilihan jawaban tidak boleh duplikat."); }
  if (body.correct_option_label && !["A","B","C","D","E"].includes(body.correct_option_label)) return c.json({ error: { message: "Kunci jawaban harus A sampai E." } }, 400);
  if (Array.isArray(body.options) && (body.options.length > 5 || body.options.some((o: any) => o.option_label && !["A","B","C","D","E"].includes(o.option_label)))) return c.json({ error: { message: "Pilihan jawaban maksimal 5 dengan label A sampai E." } }, 400);
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions`, { method: "POST", headers, body: JSON.stringify({ category: body.category, topic: body.topic || null, question_text: body.question_text, explanation: body.explanation || null, tips: body.tips || null, correct_option_label: body.correct_option_label || null, status: "draft" }) });
  const rows: any = await r.json(); if (!r.ok) { console.error("question_insert_failed", JSON.stringify(rows).slice(0,300)); return err(c,500,"Gagal menyimpan soal."); }
  const question = rows[0];
  if (Array.isArray(body.options) && body.options.length) {
    const opts = body.options.map((o: any, i: number) => ({ question_id: question.id, option_label: o.option_label || String.fromCharCode(65+i), option_text: o.option_text || "", score: o.score ?? null, sort_order: i }));
    const or = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_options`, { method: "POST", headers: sbHeaders(c.env), body: JSON.stringify(opts) });
    if (!or.ok) { console.error("options_insert_failed", (await or.text()).slice(0,300)); return err(c,500,"Soal tersimpan tetapi pilihan jawaban gagal disimpan. Periksa soal ini di daftar."); }
  }
  return c.json({ data: question }, 201);
});
app.post("/api/v1/admin/questions/:id/media", adminAuth, async c => {
  bustPubCache();
  const id = c.req.param("id");
  const check = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}&select=id`, { headers: sbHeaders(c.env) });
  const rows: any[] = await check.json();
  if (!check.ok || !rows.length) return c.json({ error: { message: "Soal tidak ditemukan." } }, 404);
  const form = await c.req.formData(); const file: any = form.get("file");
  if (!(file instanceof File) || !["image/png","image/jpeg","image/webp","image/gif"].includes(file.type) || !file.size) return c.json({ error: { message: "Pilih file gambar PNG, JPG, WebP, atau GIF yang valid." } }, 400);
  if (file.size > 5 * 1024 * 1024) return c.json({ error: { message: "Ukuran gambar maksimal 5 MB." } }, 413);
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const sniffed = (head[0]===0x89&&head[1]===0x50) ? "image/png" : (head[0]===0xFF&&head[1]===0xD8) ? "image/jpeg" : (head[0]===0x47&&head[1]===0x49) ? "image/gif" : (head[8]===0x57&&head[9]===0x45&&head[10]===0x42&&head[11]===0x50) ? "image/webp" : "";
  if (!sniffed) return err(c,400,"Isi file bukan gambar PNG, JPG, WebP, atau GIF yang valid.");
  const altText = String(form.get("alt_text") || "").trim() || null;
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "gambar-soal";
  const key = `question-media/${id}/${crypto.randomUUID()}-${safe}`;
  await c.env.PDF_BUCKET.put(key, file.stream(), { httpMetadata: { contentType: sniffed }, customMetadata: { uploadedBy: c.get("adminId"), questionId: id } });
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const sortOrder = await countRows(c.env, `question_media?question_id=eq.${encodeURIComponent(id)}&select=id`);
  const mediaRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media`, { method: "POST", headers, body: JSON.stringify({ question_id: id, r2_key: key, media_type: "image", alt_text: altText, sort_order: sortOrder }) });
  const media: any = await mediaRes.json();
  if (!mediaRes.ok) { await c.env.PDF_BUCKET.delete(key); console.error("media_insert_failed", JSON.stringify(media).slice(0,300)); return err(c,500,"Gagal menyimpan gambar soal."); }
  return c.json({ data: media[0] }, 201);
});
app.get("/api/v1/media/:id", async c => {
  const id = c.req.param("id");
  if (!isUuid(id)) return c.json({ error: { message: "Media tidak ditemukan." } }, 404);
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media?id=eq.${encodeURIComponent(id)}&select=r2_key,media_type`, { headers: sbHeaders(c.env) });
  const rows: any[] = await r.json();
  if (!r.ok || !rows.length) return c.json({ error: { message: "Media tidak ditemukan." } }, 404);
  const obj = await c.env.PDF_BUCKET.get(rows[0].r2_key);
  if (!obj) return c.json({ error: { message: "File media tidak ditemukan." } }, 404);
  return new Response(obj.body, { headers: { "Content-Type": obj.httpMetadata?.contentType || "image/png", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
});
app.delete("/api/v1/admin/questions/:id/media/:mediaId", adminAuth, async c => {
  bustPubCache();
  const id = c.req.param("id"); const mediaId = c.req.param("mediaId");
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media?id=eq.${encodeURIComponent(mediaId)}&question_id=eq.${encodeURIComponent(id)}&select=id,r2_key`, { headers: sbHeaders(c.env) });
  const rows: any[] = await r.json();
  if (!r.ok || !rows.length) return c.json({ error: { message: "Media tidak ditemukan." } }, 404);
  const dr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media?id=eq.${encodeURIComponent(mediaId)}`, { method: "DELETE", headers: sbHeaders(c.env) });
  if (!dr.ok) return c.json({ error: { message: "Gagal menghapus media." } }, 500);
  try { await c.env.PDF_BUCKET.delete(rows[0].r2_key); } catch {}
  return c.json({ data: { deleted: true } });
});
async function deleteQuestion(c: any, id: string): Promise<"hard" | "archived" | "missing"> {
  bustPubCache();
  const qr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}&select=id`, { headers: sbHeaders(c.env) });
  const qrows: any[] = await qr.json();
  if (!qr.ok || !qrows.length) return "missing";
  const ur = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions?question_id=eq.${encodeURIComponent(id)}&select=id&limit=1`, { headers: sbHeaders(c.env) });
  const urows: any[] = await ur.json();
  if (ur.ok && urows.length) {
    const pr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: sbHeaders(c.env), body: JSON.stringify({ status: "archived" }) });
    return pr.ok ? "archived" : "missing";
  }
  const mr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media?question_id=eq.${encodeURIComponent(id)}&select=r2_key`, { headers: sbHeaders(c.env) });
  const mrows: any[] = await mr.json();
  const dr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: sbHeaders(c.env) });
  if (!dr.ok) return "missing";
  if (mr.ok) for (const m of mrows) { try { await c.env.PDF_BUCKET.delete(m.r2_key); } catch {} }
  return "hard";
}
app.delete("/api/v1/admin/questions/:id", adminAuth, async c => {
  const mode = await deleteQuestion(c, c.req.param("id"));
  if (mode === "missing") return c.json({ error: { message: "Soal tidak ditemukan atau gagal dihapus." } }, 404);
  return c.json({ data: { deleted: true, mode } });
});
app.post("/api/v1/admin/questions/bulk-delete", adminAuth, async c => {
  const body: any = await c.req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.ids) ? body.ids.filter((x: any) => typeof x === "string").slice(0, 10) : [];
  if (!ids.length) return c.json({ error: { message: "Pilih minimal satu soal untuk dihapus." } }, 400);
  let hard = 0, archived = 0, failed = 0;
  for (const id of ids) {
    const mode = await deleteQuestion(c, id);
    if (mode === "hard") hard++; else if (mode === "archived") archived++; else failed++;
  }
  return c.json({ data: { deleted: hard + archived, hard, archived, failed } });
});
app.patch("/api/v1/admin/questions/:id/publish", adminAuth, async c => {
  bustPubCache();
  const id = c.req.param("id");
  const check = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}&select=id,category,question_text,correct_option_label`, { headers: sbHeaders(c.env) });
  const rows: any[] = await check.json();
  if (!check.ok || !rows.length) return c.json({ error: { message: "Soal tidak ditemukan." } }, 404);
  const q = rows[0];
  if (!q.question_text?.trim()) return c.json({ error: { message: "Teks soal wajib diisi." } }, 400);
  const optsRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_options?question_id=eq.${encodeURIComponent(id)}&select=option_label,option_text,score`, { headers: sbHeaders(c.env) });
  const opts: any[] = await optsRes.json();
  if (opts.length < 2) return c.json({ error: { message: "Minimal dua pilihan jawaban harus tersedia." } }, 400);
  if (opts.some(o => !String(o.option_text||"").trim())) return err(c,400,"Semua pilihan jawaban wajib berisi teks.");
  if (q.category !== "TKP") {
    if (!q.correct_option_label) return c.json({ error: { message: "Kunci jawaban wajib diisi sebelum menerbitkan soal." } }, 400);
    if (!opts.some(o => o.option_label === q.correct_option_label)) return c.json({ error: { message: "Kunci jawaban tidak cocok dengan pilihan yang tersedia." } }, 400);
  } else if (opts.some(o => !Number.isInteger(o.score) || o.score < 1 || o.score > 5)) {
    return c.json({ error: { message: "Setiap pilihan TKP wajib memiliki skor 1 sampai 5." } }, 400);
  } else if (new Set(opts.map(o => o.score)).size !== opts.length) {
    return err(c,400,"Skor pilihan TKP tidak boleh ada yang sama.");
  }
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...sbHeaders(c.env), Prefer: "return=representation" }, body: JSON.stringify({ status: "published", updated_at: new Date().toISOString() }) });
  const data = await r.json(); return c.json({ data }, r.status as any);
});
app.patch("/api/v1/admin/questions/:id", adminAuth, async c => {
  bustPubCache();
  const id = c.req.param("id");
  const body: any = await c.req.json().catch(()=>null);
  const patch: any = {};
  if (typeof body?.tips === "string") patch.tips = body.tips.trim() || null;
  if (typeof body?.explanation === "string") patch.explanation = body.explanation.trim() || null;
  if (!Object.keys(patch).length) return c.json({ error: { message: "Tidak ada perubahan." } }, 400);
  patch.updated_at = new Date().toISOString();
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...sbHeaders(c.env), Prefer: "return=representation" }, body: JSON.stringify(patch) });
  const data: any = await r.json();
  if (!r.ok || !data.length) return c.json({ error: { message: "Soal tidak ditemukan." } }, 404);
  return c.json({ data: data[0] });
});
app.post("/api/v1/admin/pdf", adminAuth, async c => {
  const form = await c.req.formData(); const file: any = form.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf" || !file.size) return c.json({ error: { message: "Pilih file PDF yang valid." } }, 400);
  if (file.size > 10 * 1024 * 1024) return c.json({ error: { message: "Ukuran PDF maksimal 10 MB." } }, 413);
  const id = crypto.randomUUID(); const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100); const key = `pdf-sources/${id}/${safe}`;
  await c.env.PDF_BUCKET.put(key, file.stream(), { httpMetadata: { contentType: "application/pdf" }, customMetadata: { uploadedBy: c.get("adminId") } });
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const sourceRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_sources`, { method: "POST", headers, body: JSON.stringify({ original_filename: file.name, r2_key: key, file_size: file.size, status: "uploaded", uploaded_by: c.get("adminId") }) });
  const sources: any = await sourceRes.json();
  if (!sourceRes.ok) { await c.env.PDF_BUCKET.delete(key); console.error("pdf_source_insert_failed", JSON.stringify(sources).slice(0,300)); return err(c,500,"Gagal menyimpan file PDF."); }
  const source = sources[0];
  const jobRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_processing_jobs`, { method: "POST", headers, body: JSON.stringify({ pdf_source_id: source.id, status: "queued", progress: 0 }) });
  const jobs: any = await jobRes.json();
  if (!jobRes.ok) { console.error("pdf_job_insert_failed", JSON.stringify(jobs).slice(0,300)); await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_sources?id=eq.${source.id}`,{method:"DELETE",headers:sbHeaders(c.env)}).catch(()=>null); await c.env.PDF_BUCKET.delete(key).catch(()=>null); return err(c,500,"Gagal membuat pekerjaan pemrosesan PDF."); }
  try { await c.env.PDF_QUEUE.send({ job_id: jobs[0].id, pdf_source_id: source.id, r2_key: key }); }
  catch { await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_processing_jobs?id=eq.${jobs[0].id}`,{method:"PATCH",headers:sbHeaders(c.env),body:JSON.stringify({status:"failed",error_message:"Gagal mengantrekan pekerjaan.",finished_at:new Date().toISOString()})}).catch(()=>null); return err(c,500,"Gagal mengantrekan pemrosesan PDF."); }
  return c.json({ data: { source, job: jobs[0] } }, 202);
});
async function countRows(env: any, path: string): Promise<number> {
  const r = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, { headers: { ...sbHeaders(env), Prefer: "count=exact", Range: "0-0" } });
  const cr = r.headers.get("content-range") || "";
  const total = Number(cr.split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}
app.get("/api/v1/admin/stats", adminAuth, async c => {
  const [questions, published, drafts, participants, sessions, submitted, pdfSources] = await Promise.all([
    countRows(c.env, "questions?status=neq.archived&select=id"),
    countRows(c.env, "questions?status=eq.published&select=id"),
    countRows(c.env, "questions?status=eq.draft&select=id"),
    countRows(c.env, "participants?select=id"),
    countRows(c.env, "exam_sessions?select=id"),
    countRows(c.env, "exam_sessions?status=eq.submitted&select=id"),
    countRows(c.env, "pdf_sources?select=id")
  ]);
  const catCounts: Record<string, number> = {};
  for (const cat of ["TWK", "TIU", "TKP"]) catCounts[cat] = await countRows(c.env, `questions?status=eq.published&category=eq.${cat}&select=id`);
  return c.json({ data: { questions, published, drafts, participants, sessions, submitted, pdf_sources: pdfSources, published_by_category: catCounts } });
});
app.post("/api/v1/admin/participants/:id/reset-code", adminAuth, async c => {
  const id = c.req.param("id"); if(!isUuid(id)) return err(c,400,"ID peserta tidak valid.");
  const pr = await sb(c.env, `participants?id=eq.${id}&select=id,display_name`); if(!pr.ok||!Array.isArray(pr.data)||!pr.data.length) return err(c,404,"Peserta tidak ditemukan.");
  const gen = shortCode(); const hash = await sha256(gen);
  const up = await sb(c.env, `participants?id=eq.${id}`, {method:"PATCH", headers:{Prefer:"return=representation"}, body:JSON.stringify({access_code_hash:hash})});
  if(!up.ok||!Array.isArray(up.data)||!up.data.length) return err(c,500,"Gagal mereset kode peserta.");
  return c.json({data:{name:pr.data[0].display_name, participant_code:formatCode(gen)}});
});
app.get("/api/v1/admin/participants", adminAuth, async c => {
  await sweepExpiredGlobal(c.env);
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?select=id,participant_id,mode,status,started_at,submitted_at,participants(display_name),exam_results(total_score,correct_count,wrong_count,unanswered_count)&order=started_at.desc&limit=100`, { headers: sbHeaders(c.env) });
  const rows: any = await r.json();
  if (!r.ok) return c.json({ error: { message: "Gagal memuat data peserta." } }, 500);
  const data = (rows as any[]).map(s => ({
    id: s.id, participant_id: s.participant_id, name: s.participants?.display_name || "-", mode: s.mode, status: s.status,
    started_at: s.started_at, submitted_at: s.submitted_at,
    total_score: s.exam_results?.[0]?.total_score ?? s.exam_results?.total_score ?? null,
    correct_count: s.exam_results?.[0]?.correct_count ?? s.exam_results?.correct_count ?? null,
    wrong_count: s.exam_results?.[0]?.wrong_count ?? s.exam_results?.wrong_count ?? null,
    unanswered_count: s.exam_results?.[0]?.unanswered_count ?? s.exam_results?.unanswered_count ?? null
  }));
  return c.json({ data });
});
app.get("/api/v1/admin/rankings", adminAuth, async c => {
  const scope = c.req.query("scope") || "all";
  const spec: any = ({ all: { count: 110 }, TWK: { count: 30 }, TIU: { count: 35 }, TKP: { count: 45 } } as any)[scope];
  if (!spec) return c.json({ error: { message: "Scope tidak valid." } }, 400);
  await sweepExpiredGlobal(c.env);
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?select=id,participant_id,submitted_at,participants(display_name),exam_results(total_score,correct_count,wrong_count,unanswered_count,category_scores_json,result_json)&mode=eq.simulation&status=eq.submitted&limit=1000`, { headers: sbHeaders(c.env) });
  const rows: any = await r.json();
  if (!r.ok) return c.json({ error: { message: "Gagal memuat peringkat." } }, 500);
  const candidates: any[] = [];
  for (const s of rows as any[]) {
    const res = Array.isArray(s.exam_results) ? s.exam_results[0] : s.exam_results;
    if (!res || res.total_score == null) continue;
    const totalQ = (res.correct_count || 0) + (res.wrong_count || 0) + (res.unanswered_count || 0);
    if (totalQ !== spec.count) continue;
    candidates.push({ s, res });
  }
  await Promise.all(candidates.map(async ({ res }: any) => { await hydrateResult(c.env, res); }));
  const best = new Map<string, any>();
  for (const { s, res } of candidates) {
    const details: any[] = res.result_json?.details || [];
    if (!details.length) continue;
    if (scope === "all") {
      const cc: any = { TWK: 0, TIU: 0, TKP: 0 };
      for (const d of details) if (cc[d.category] != null) cc[d.category]++;
      if (!(cc.TWK === 30 && cc.TIU === 35 && cc.TKP === 45)) continue;
    } else if (!details.every((d: any) => d.category === scope)) continue;
    const score = Number(res.total_score);
    const cur = best.get(s.participant_id);
    if (!cur || score > cur.score) best.set(s.participant_id, { participant_id: s.participant_id, name: s.participants?.display_name || "-", score, correct: res.correct_count, wrong: res.wrong_count, unanswered: res.unanswered_count, category_scores: res.category_scores_json, submitted_at: s.submitted_at, session_id: s.id });
  }
  const data = [...best.values()].sort((a, b) => b.score - a.score).slice(0, 50).map((x, i) => ({ rank: i + 1, ...x }));
  return c.json({ data });
});
app.post("/api/v1/admin/questions/bulk-delete-texts", adminAuth, async c => {
  bustPubCache();
  const body:any = await c.req.json().catch(()=>null);
  const texts: string[] = Array.isArray(body?.texts) ? body.texts.slice(0,10) : [];
  if (!texts.length) return c.json({ error: { message: "Daftar teks kosong." } }, 400);
  const norm = (s:string)=>String(s||"").trim().replace(/\s+/g," ").toLowerCase();
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?status=neq.archived&select=id,question_text&limit=1000`, { headers: sbHeaders(c.env) });
  const rows:any[] = (await r.json().catch(()=>[])) as any[];
  if (!r.ok) return c.json({ error: { message: "Gagal memuat daftar soal." } }, 500);
  let deleted=0, hard=0, archived=0; const missed:string[]=[];
  for (const tx of texts) {
    const n = norm(tx);
    let q = rows.find((x:any)=>norm(x.question_text)===n);
    if (!q) { const pre=n.slice(0,40); const cand=rows.filter((x:any)=>norm(x.question_text).startsWith(pre)||pre.startsWith(norm(x.question_text).slice(0,40))); if (cand.length===1) q=cand[0]; }
    if (!q) { missed.push(String(tx).slice(0,60)); continue; }
    const mode = await deleteQuestion(c, q.id);
    if (mode==="hard") { deleted++; hard++; } else if (mode==="archived") { deleted++; archived++; } else missed.push(String(tx).slice(0,60));
  }
  return c.json({ data: { deleted, hard, archived, missed } });
});
app.delete("/api/v1/admin/participants/:id", adminAuth, async c => {
  const id = c.req.param("id");
  if (!isUuid(id)) return c.json({ error: { message: "Peserta tidak ditemukan." } }, 404);
  const check = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants?id=eq.${encodeURIComponent(id)}&select=id,display_name`, { headers: sbHeaders(c.env) });
  const rows: any[] = await check.json();
  if (!check.ok || !rows.length) return c.json({ error: { message: "Peserta tidak ditemukan." } }, 404);
  const sc = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?participant_id=eq.${encodeURIComponent(id)}&select=id&limit=1000`, { headers: sbHeaders(c.env) });
  const sRows: any[] = (await sc.json().catch(()=>[])) as any[];
  // Hapus semua sesi dulu: exam_session_questions, exam_answers, exam_results ikut terhapus (cascade).
  const ds = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?participant_id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: sbHeaders(c.env) });
  if (!ds.ok) return c.json({ error: { message: "Gagal menghapus sesi peserta." } }, 500); for (const sRow of (Array.isArray(sRows)?sRows:[])) { try{ await c.env.PDF_BUCKET.delete(snapKey(sRow.id)); }catch{} try{ await c.env.PDF_BUCKET.delete(resKey(sRow.id)); }catch{} try{ await c.env.PDF_BUCKET.delete(pauseKey(sRow.id)); }catch{} }
  const dp = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants?id=eq.${encodeURIComponent(id)}`, { method: "DELETE", headers: sbHeaders(c.env) });
  if (!dp.ok) return c.json({ error: { message: "Sesi terhapus, tetapi data peserta gagal dihapus." } }, 500);
  return c.json({ data: { deleted: true, name: rows[0].display_name, sessions: Array.isArray(sRows) ? sRows.length : 0 } });
});
app.get("/api/v1/admin/pdf/jobs", adminAuth, async c => {
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_processing_jobs?select=*,pdf_sources(original_filename)&order=created_at.desc&limit=50`, { headers: sbHeaders(c.env) });
  return c.json({ data: await r.json() }, r.status as any);
});
app.get("/api/v1/admin/pdf/jobs/:id/questions", adminAuth, async c => {
  const id = c.req.param("id");
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?source_pdf_id=eq.${encodeURIComponent(id)}&select=*,question_options(*),question_media(*)&order=source_page.asc`, { headers: sbHeaders(c.env) });
  return c.json({ data: await r.json() }, r.status as any);
});
app.notFound(c => c.json({ error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan." } }, 404));
app.onError((err, c) => { console.error("worker_error", err.message); return c.json({ error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." } }, 500); });
export default {
  fetch: app.fetch,
  async queue(batch: MessageBatch<any>, env: Bindings) {
    for (const message of batch.messages) {
      const job = message.body;
      try {
        let processorUrl = "";
        try { processorUrl = new URL(env.PDF_PROCESSOR_URL || "").toString().replace(/\/$/, ""); } catch { processorUrl = ""; }
        if (!processorUrl) throw new Error("PDF_PROCESSOR_URL belum dikonfigurasi sebagai URL yang valid");
        const response = await fetch(`${processorUrl}/jobs/process`, { method: "POST", headers: { ...jsonHeaders, "X-Processor-Secret": env.PDF_PROCESSOR_SECRET }, body: JSON.stringify(job) });
        if (!response.ok) throw new Error(`PDF processor returned ${response.status}`);
        message.ack();
      } catch (e) {
        const msg = e instanceof Error ? e.message : "unknown";
        console.error("pdf_job_dispatch_failed", job?.job_id, msg);
        if ((message as any).attempts >= 3 || msg.includes("belum dikonfigurasi")) {
          try {
            await fetch(`${env.SUPABASE_URL}/rest/v1/pdf_processing_jobs?id=eq.${encodeURIComponent(job?.job_id || "")}`, { method: "PATCH", headers: sbHeaders(env), body: JSON.stringify({ status: "failed", error_message: msg, finished_at: new Date().toISOString() }) });
          } catch {}
          message.ack();
        } else message.retry();
      }
    }
  }
};
