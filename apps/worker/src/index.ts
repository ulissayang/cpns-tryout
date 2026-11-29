import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  APP_ENV: string;
  PDF_BUCKET: R2Bucket;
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

  const user: any = await userRes.json();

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
const allowedOrigins = ["https://cpns-tryout.pages.dev", "http://localhost:5173"];
app.use("/api/*", cors({
  origin: (origin) => (origin && allowedOrigins.includes(origin) ? origin : undefined),
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "apikey", "X-Participant-Token"],
  maxAge: 86400
}));
app.get("/api/v1/health", c => c.json({ ok: true, service: "cpns-tryout-api", env: c.env.APP_ENV }));
app.get("/api/v1/admin/me", adminAuth, c => c.json({ id: c.get("adminId"), email: c.get("adminEmail"), role: "admin" }));
async function sha256(value: string) { const bytes = new TextEncoder().encode(value); const digest = await crypto.subtle.digest("SHA-256", bytes); return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2,"0")).join(""); }
function randomToken() { const bytes = crypto.getRandomValues(new Uint8Array(32)); return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,""); }
function shuffle<T>(items: T[]): T[] { const a = [...items]; for(let i=a.length-1;i>0;i--){const j=crypto.getRandomValues(new Uint32Array(1))[0]%(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; }
async function participantSession(c: any, sessionId: string) {
  const token = c.req.header("X-Participant-Token") || ""; if(!token) return null;
  const hash = await sha256(token);
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${encodeURIComponent(sessionId)}&recovery_token_hash=eq.${hash}&select=*`, {headers:sbHeaders(c.env)});
  if(!r.ok) return null; const rows:any[] = await r.json(); return rows[0] || null;
}
app.post("/api/v1/sessions", async c => {
  const body:any = await c.req.json().catch(()=>null);
  const name = String(body?.participant_name||"").trim(); const category = body?.exam_type || "all"; const mode = body?.mode;
  const count = Number(body?.question_count || 30);
  if(name.length<2 || name.length>100 || !["all","TWK","TIU","TKP"].includes(category) || !["practice","simulation"].includes(mode) || !Number.isInteger(count) || count<1 || count>110) return c.json({error:{code:"INVALID_INPUT",message:"Nama, kategori, mode, atau jumlah soal tidak valid."}},400);
  const filter = category === "all" ? "" : `&category=eq.${category}`;
  const qr = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?status=eq.published${filter}&select=id,category,topic,question_text,explanation,tips,correct_option_label,question_options(option_label,option_text,score),question_media(id,media_type,alt_text,sort_order)&limit=1000`, {headers:sbHeaders(c.env)});
  const available:any[] = await qr.json(); if(!qr.ok) return c.json({error:{message:"Tidak dapat mengambil bank soal."}},500);
  const selected = shuffle(available).slice(0,count);
  if(selected.length<count) return c.json({error:{code:"NOT_ENOUGH_QUESTIONS",message:`Soal terbit tersedia ${selected.length}, sedangkan ${count} dibutuhkan.`}},409);
  const participantRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({display_name:name})});
  const participants:any[] = await participantRes.json(); if(!participantRes.ok) return c.json({error:{message:"Gagal membuat peserta."}},500);
  const participant = participants[0]; const recoveryToken = randomToken(); const tokenHash = await sha256(recoveryToken);
  const duration = mode === "simulation" ? Math.ceil(count * (100*60/110)) : 0;
  const expires = mode === "simulation" ? new Date(Date.now()+duration*1000).toISOString() : null;
  const sessionRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({participant_id:participant.id,mode,status:"in_progress",duration_seconds:duration,expires_at:expires,recovery_token_hash:tokenHash})});
  const sessions:any[] = await sessionRes.json(); if(!sessionRes.ok) return c.json({error:{message:"Gagal membuat sesi ujian."}},500);
  const session = sessions[0]; const rows = selected.map((q:any,i:number)=>({session_id:session.id,question_id:q.id,sequence_no:i+1,question_snapshot_json:{id:q.id,category:q.category,topic:q.topic,question_text:q.question_text,explanation:q.explanation,tips:q.tips,correct_option_label:q.correct_option_label,options:shuffle(q.question_options||[]),media:(q.question_media||[]).filter((m:any)=>m.media_type==="image").sort((a:any,b:any)=>(a.sort_order||0)-(b.sort_order||0)).map((m:any)=>({id:m.id,alt_text:m.alt_text||null,sort_order:m.sort_order||0}))},option_order_json:[]}));
  const insert = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions`,{method:"POST",headers:sbHeaders(c.env),body:JSON.stringify(rows)});
  if(!insert.ok) return c.json({error:{message:"Sesi dibuat tetapi snapshot soal gagal disimpan. Hubungi administrator."}},500);
  const questions = rows.map((r:any)=>({id:r.question_id,category:r.question_snapshot_json.category,topic:r.question_snapshot_json.topic,text:r.question_snapshot_json.question_text,media:r.question_snapshot_json.media||[],options:r.question_snapshot_json.options.map((o:any)=>({label:o.option_label,text:o.option_text}))}));
  return c.json({data:{id:session.id,name,mode,category,question_count:count,expires_at:expires,duration_seconds:duration,recovery_token:recoveryToken,questions}},201);
});
app.post("/api/v1/sessions/recover", async c=>{
  const body:any=await c.req.json().catch(()=>null);const name=String(body?.participant_name||"").trim();const token=String(body?.recovery_token||"").trim();if(name.length<2||token.length<20)return c.json({error:{message:"Nama dan token pemulihan wajib diisi."}},400);
  const hash=await sha256(token);const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?recovery_token_hash=eq.${hash}&select=id,participant_id,mode,status,expires_at,duration_seconds,started_at`,{headers:sbHeaders(c.env)});const rows:any[]=await r.json();if(!r.ok||!rows.length)return c.json({error:{message:"Sesi tidak ditemukan. Periksa nama dan token."}},404);
  const session=rows[0];const pr=await fetch(`${c.env.SUPABASE_URL}/rest/v1/participants?id=eq.${session.participant_id}&select=display_name`,{headers:sbHeaders(c.env)});const people:any[]=await pr.json();if(!people.length||people[0].display_name.trim().toLowerCase()!==name.toLowerCase())return c.json({error:{message:"Nama dan token tidak cocok."}},404);
  return c.json({data:{id:session.id,name:people[0].display_name,mode:session.mode,status:session.status,expires_at:session.expires_at,duration_seconds:session.duration_seconds,recovery_token:token}});
});
app.get("/api/v1/sessions/:id", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Sesi tidak ditemukan atau token pemulihan salah."}},401);
  const q = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions?session_id=eq.${session.id}&select=sequence_no,question_snapshot_json&order=sequence_no.asc`,{headers:sbHeaders(c.env)});
  const a = await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_answers?session_id=eq.${session.id}&select=question_id,selected_option_label`,{headers:sbHeaders(c.env)});
  const qs:any[] = await q.json(); const answers:any[] = await a.json();
  return c.json({data:{id:session.id,status:session.status,mode:session.mode,expires_at:session.expires_at,duration_seconds:session.duration_seconds,questions:qs.map((r:any)=>{const x=r.question_snapshot_json;return {id:x.id,category:x.category,topic:x.topic,text:x.question_text,media:x.media||[],options:(x.options||[]).map((o:any)=>({label:o.option_label,text:o.option_text}))}}),answers}});
});
app.put("/api/v1/sessions/:id/answers", async c => {
  const session = await participantSession(c,c.req.param("id")); if(!session) return c.json({error:{message:"Token peserta tidak valid."}},401);
  if(session.status!=="in_progress") return c.json({error:{message:"Sesi sudah ditutup."}},409);
  if(session.mode==="simulation" && new Date(session.expires_at).getTime()<=Date.now()) return c.json({error:{message:"Waktu ujian sudah habis."}},410);
  const body:any=await c.req.json().catch(()=>null); if(!body?.question_id || !["A","B","C","D","E"].includes(body.selected_option_label)) return c.json({error:{message:"Jawaban tidak valid."}},400);
  const check=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions?session_id=eq.${session.id}&question_id=eq.${encodeURIComponent(body.question_id)}&select=question_id`,{headers:sbHeaders(c.env)}); const allowed:any[]=await check.json(); if(!allowed.length)return c.json({error:{message:"Soal bukan bagian dari sesi ini."}},403);
  const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_answers?on_conflict=session_id,question_id`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify({session_id:session.id,question_id:body.question_id,selected_option_label:body.selected_option_label,answered_at:new Date().toISOString(),revision:1})});
  const data=await r.json(); return c.json({data},r.status as any);
});
app.post("/api/v1/sessions/:id/submit", async c => {
  const session=await participantSession(c,c.req.param("id")); if(!session)return c.json({error:{message:"Token peserta tidak valid."}},401);
  if(session.status!=="in_progress"){const rr=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_results?session_id=eq.${session.id}&select=*`,{headers:sbHeaders(c.env)});return c.json({data:(await rr.json())[0]||null});}
  const qr=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_session_questions?session_id=eq.${session.id}&select=question_id,question_snapshot_json`,{headers:sbHeaders(c.env)}); const questions:any[]=await qr.json();
  const ar=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_answers?session_id=eq.${session.id}&select=question_id,selected_option_label`,{headers:sbHeaders(c.env)}); const answers:any[]=await ar.json(); const answerMap=new Map(answers.map(a=>[a.question_id,a.selected_option_label]));
  let total=0,correct=0,wrong=0,unanswered=0;const cats:any={TWK:0,TIU:0,TKP:0};const detail:any[]=[];
  for(const row of questions){const q=row.question_snapshot_json;const selected=answerMap.get(row.question_id);const option=(q.options||[]).find((o:any)=>o.option_label===selected);let score=0;if(!selected)unanswered++;else if(q.category==="TKP"){score=Number(option?.score||0);}else if(selected===q.correct_option_label){score=5;correct++;}else wrong++;total+=score;cats[q.category]=(cats[q.category]||0)+score;detail.push({question_id:row.question_id,question_text:q.question_text,media:q.media||[],options:q.options,selected_option_label:selected||null,correct_option_label:q.correct_option_label,score,explanation:q.explanation,tips:q.tips,category:q.category});}
  const duration=Math.max(0,Math.floor((Date.now()-new Date(session.started_at).getTime())/1000));
  const result={total_score:total,category_scores_json:cats,correct_count:correct,wrong_count:wrong,unanswered_count:unanswered,duration_seconds:duration,result_json:{details:detail}};
  const rr=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_results`,{method:"POST",headers:{...sbHeaders(c.env),Prefer:"return=representation"},body:JSON.stringify({session_id:session.id,...result})});const results:any[]=await rr.json();if(!rr.ok)return c.json({error:{message:"Gagal menyimpan hasil ujian."}},500);
  await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_sessions?id=eq.${session.id}`,{method:"PATCH",headers:sbHeaders(c.env),body:JSON.stringify({status:"submitted",submitted_at:new Date().toISOString()})});
  return c.json({data:results[0]});
});
app.get("/api/v1/sessions/:id/result", async c=>{const session=await participantSession(c,c.req.param("id"));if(!session)return c.json({error:{message:"Token peserta tidak valid."}},401);if(session.status!=="submitted"&&session.status!=="expired")return c.json({error:{message:"Ujian belum selesai."}},409);const r=await fetch(`${c.env.SUPABASE_URL}/rest/v1/exam_results?session_id=eq.${session.id}&select=*`,{headers:sbHeaders(c.env)});const rows:any[]=await r.json();return c.json({data:rows[0]||null});});
app.get("/api/v1/admin/questions", adminAuth, async c => {
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?select=*,question_options(*),question_media(*)&order=created_at.desc&limit=200`, { headers: sbHeaders(c.env) });
  return c.json({ data: await r.json() }, r.status as any);
});
app.post("/api/v1/admin/questions", adminAuth, async c => {
  const body: any = await c.req.json().catch(() => null);
  if (!body?.category || !body?.question_text) return c.json({ error: { message: "Kategori dan teks soal wajib diisi." } }, 400);
  if (body.correct_option_label && !["A","B","C","D","E"].includes(body.correct_option_label)) return c.json({ error: { message: "Kunci jawaban harus A sampai E." } }, 400);
  if (Array.isArray(body.options) && (body.options.length > 5 || body.options.some((o: any) => o.option_label && !["A","B","C","D","E"].includes(o.option_label)))) return c.json({ error: { message: "Pilihan jawaban maksimal 5 dengan label A sampai E." } }, 400);
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions`, { method: "POST", headers, body: JSON.stringify({ category: body.category, topic: body.topic || null, question_text: body.question_text, explanation: body.explanation || null, tips: body.tips || null, correct_option_label: body.correct_option_label || null, status: "draft" }) });
  const rows: any = await r.json(); if (!r.ok) return c.json({ error: rows }, r.status as any);
  const question = rows[0];
  if (Array.isArray(body.options) && body.options.length) {
    const opts = body.options.map((o: any, i: number) => ({ question_id: question.id, option_label: o.option_label || String.fromCharCode(65+i), option_text: o.option_text || "", score: o.score ?? null, sort_order: i }));
    const or = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_options`, { method: "POST", headers: sbHeaders(c.env), body: JSON.stringify(opts) });
    if (!or.ok) return c.json({ error: await or.json(), question }, 500);
  }
  return c.json({ data: question }, 201);
});
app.post("/api/v1/admin/questions/:id/media", adminAuth, async c => {
  const id = c.req.param("id");
  const check = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}&select=id`, { headers: sbHeaders(c.env) });
  const rows: any[] = await check.json();
  if (!check.ok || !rows.length) return c.json({ error: { message: "Soal tidak ditemukan." } }, 404);
  const form = await c.req.formData(); const file: any = form.get("file");
  if (!(file instanceof File) || !file.type.startsWith("image/") || !file.size) return c.json({ error: { message: "Pilih file gambar yang valid." } }, 400);
  if (file.size > 5 * 1024 * 1024) return c.json({ error: { message: "Ukuran gambar maksimal 5 MB." } }, 413);
  const altText = String(form.get("alt_text") || "").trim() || null;
  const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100) || "gambar-soal";
  const key = `question-media/${id}/${crypto.randomUUID()}-${safe}`;
  await c.env.PDF_BUCKET.put(key, file.stream(), { httpMetadata: { contentType: file.type }, customMetadata: { uploadedBy: c.get("adminId"), questionId: id } });
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const mediaRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media`, { method: "POST", headers, body: JSON.stringify({ question_id: id, r2_key: key, media_type: "image", alt_text: altText, sort_order: 0 }) });
  const media: any = await mediaRes.json();
  if (!mediaRes.ok) { await c.env.PDF_BUCKET.delete(key); return c.json({ error: media }, 500); }
  return c.json({ data: media[0] }, 201);
});
app.get("/api/v1/media/:id", async c => {
  const id = c.req.param("id");
  if (!/^[0-9a-fA-F-]{36}$/.test(id)) return c.json({ error: { message: "Media tidak ditemukan." } }, 404);
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_media?id=eq.${encodeURIComponent(id)}&select=r2_key,media_type`, { headers: sbHeaders(c.env) });
  const rows: any[] = await r.json();
  if (!r.ok || !rows.length) return c.json({ error: { message: "Media tidak ditemukan." } }, 404);
  const obj = await c.env.PDF_BUCKET.get(rows[0].r2_key);
  if (!obj) return c.json({ error: { message: "File media tidak ditemukan." } }, 404);
  return new Response(obj.body, { headers: { "Content-Type": obj.httpMetadata?.contentType || "image/png", "Cache-Control": "public, max-age=86400" } });
});
app.patch("/api/v1/admin/questions/:id/publish", adminAuth, async c => {
  const id = c.req.param("id");
  const check = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}&select=id,category,question_text,correct_option_label`, { headers: sbHeaders(c.env) });
  const rows: any[] = await check.json();
  if (!check.ok || !rows.length) return c.json({ error: { message: "Soal tidak ditemukan." } }, 404);
  const q = rows[0];
  if (!q.question_text?.trim()) return c.json({ error: { message: "Teks soal wajib diisi." } }, 400);
  const optsRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/question_options?question_id=eq.${encodeURIComponent(id)}&select=option_label,score`, { headers: sbHeaders(c.env) });
  const opts: any[] = await optsRes.json();
  if (opts.length < 2) return c.json({ error: { message: "Minimal dua pilihan jawaban harus tersedia." } }, 400);
  if (q.category !== "TKP") {
    if (!q.correct_option_label) return c.json({ error: { message: "Kunci jawaban wajib diisi sebelum menerbitkan soal." } }, 400);
    if (!opts.some(o => o.option_label === q.correct_option_label)) return c.json({ error: { message: "Kunci jawaban tidak cocok dengan pilihan yang tersedia." } }, 400);
  } else if (opts.some(o => !Number.isInteger(o.score) || o.score < 1 || o.score > 5)) {
    return c.json({ error: { message: "Setiap pilihan TKP wajib memiliki skor 1 sampai 5." } }, 400);
  }
  const r = await fetch(`${c.env.SUPABASE_URL}/rest/v1/questions?id=eq.${encodeURIComponent(id)}`, { method: "PATCH", headers: { ...sbHeaders(c.env), Prefer: "return=representation" }, body: JSON.stringify({ status: "published", updated_at: new Date().toISOString() }) });
  const data = await r.json(); return c.json({ data }, r.status as any);
});
app.post("/api/v1/admin/pdf", adminAuth, async c => {
  const form = await c.req.formData(); const file = form.get("file");
  if (!(file instanceof File) || file.type !== "application/pdf" || !file.size) return c.json({ error: { message: "Pilih file PDF yang valid." } }, 400);
  if (file.size > 50 * 1024 * 1024) return c.json({ error: { message: "Ukuran PDF maksimal 50 MB." } }, 413);
  const id = crypto.randomUUID(); const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-100); const key = `pdf-sources/${id}/${safe}`;
  await c.env.PDF_BUCKET.put(key, file.stream(), { httpMetadata: { contentType: "application/pdf" }, customMetadata: { uploadedBy: c.get("adminId") } });
  const headers = { ...sbHeaders(c.env), Prefer: "return=representation" };
  const sourceRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_sources`, { method: "POST", headers, body: JSON.stringify({ original_filename: file.name, r2_key: key, file_size: file.size, status: "uploaded", uploaded_by: c.get("adminId") }) });
  const sources: any = await sourceRes.json();
  if (!sourceRes.ok) { await c.env.PDF_BUCKET.delete(key); return c.json({ error: sources }, 500); }
  const source = sources[0];
  const jobRes = await fetch(`${c.env.SUPABASE_URL}/rest/v1/pdf_processing_jobs`, { method: "POST", headers, body: JSON.stringify({ pdf_source_id: source.id, status: "queued", progress: 0 }) });
  const jobs: any = await jobRes.json();
  if (!jobRes.ok) return c.json({ error: jobs }, 500);
  await c.env.PDF_QUEUE.send({ job_id: jobs[0].id, pdf_source_id: source.id, r2_key: key });
  return c.json({ data: { source, job: jobs[0] } }, 202);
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
        if (!env.PDF_PROCESSOR_URL) throw new Error("PDF_PROCESSOR_URL belum dikonfigurasi");
        const response = await fetch(`${env.PDF_PROCESSOR_URL.replace(/\/$/, "")}/jobs/process`, { method: "POST", headers: { ...jsonHeaders, "X-Processor-Secret": env.PDF_PROCESSOR_SECRET }, body: JSON.stringify(job) });
        if (!response.ok) throw new Error(`PDF processor returned ${response.status}`);
        message.ack();
      } catch (e) { console.error("pdf_job_dispatch_failed", job?.job_id, e instanceof Error ? e.message : "unknown"); message.retry(); }
    }
  }
};
