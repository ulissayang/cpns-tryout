import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  APP_ENV: string;
  PDF_BUCKET: R2Bucket;
  PDF_QUEUE: Queue;
  SUPABASE_URL: string;
  SUPABASE_SECRET_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  PDF_PROCESSOR_SECRET: string;
  PDF_PROCESSOR_URL?: string;
};

const app = new Hono<{ Bindings: Bindings }>();

app.use(
  "/api/*",
  cors({
   origin: ["http://localhost:5173", "https://cpns-tryout.pages.dev"],
    allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization", "X-Participant-Token"],
  })
);

function getSupabaseKey(env: Bindings) {
  return env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "";
}

async function verifyAdmin(c: any) {
  const authHeader = c.req.header("Authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) return null;

  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);

  // 1. Verifikasi JWT user ke Supabase Auth
  const userRes = await fetch(`${sbUrl}/auth/v1/user`, {
    headers: {
      apikey: sbKey,
      Authorization: `Bearer ${token}`,
    },
  });
  if (!userRes.ok) return null;
  const user: any = await userRes.json();

  // 2. Pastikan user_id terdaftar di tabel admin_profiles
  const profileRes = await fetch(
    `${sbUrl}/rest/v1/admin_profiles?user_id=eq.${user.id}&select=user_id,role`,
    {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
      },
    }
  );
  if (!profileRes.ok) return null;
  const profiles: any[] = await profileRes.json();
  if (!profiles.length || profiles[0].role !== "admin") return null;

  return user;
}

app.get("/api/v1/health", (c) =>
  c.json({ ok: true, service: "cpns-tryout-api", env: c.env.APP_ENV })
);

app.get("/api/v1/exams", (c) =>
  c.json({
    data: [
      { id: "demo-all", title: "Try Out Gabungan", exam_type: "all", is_active: true },
      { id: "demo-twk", title: "Latihan TWK", exam_type: "TWK", is_active: true },
      { id: "demo-tiu", title: "Latihan TIU", exam_type: "TIU", is_active: true },
      { id: "demo-tkp", title: "Latihan TKP", exam_type: "TKP", is_active: true },
    ],
  })
);

// Ambil daftar riwayat upload & status job PDF
app.get("/api/v1/admin/pdf", async (c) => {
  const admin = await verifyAdmin(c);
  if (!admin) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid." } }, 401);
  }

  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);

  const res = await fetch(
    `${sbUrl}/rest/v1/pdf_sources?select=id,original_filename,r2_key,file_size,status,created_at,pdf_processing_jobs(id,status,progress,error_message)&order=created_at.desc&limit=20`,
    {
      headers: {
        apikey: sbKey,
        Authorization: `Bearer ${sbKey}`,
      },
    }
  );
  const data = res.ok ? await res.json() : [];
  return c.json({ data });
});

// Upload PDF ke R2, simpan metadata ke Supabase, dan jalankan PDF Processor
app.post("/api/v1/admin/pdf", async (c) => {
  const admin = await verifyAdmin(c);
  if (!admin) {
    return c.json({ error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid." } }, 401);
  }

  const formData = await c.req.formData().catch(() => null);
  const file = formData?.get("file") as File | null;
  const category = String(formData?.get("category") || "general").toLowerCase();

  if (!file || typeof file === "string") {
    return c.json({ error: { code: "INVALID_FILE", message: "File PDF wajib dipilih." } }, 400);
  }
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
    return c.json({ error: { code: "INVALID_TYPE", message: "Hanya file berformat PDF yang diizinkan." } }, 400);
  }

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const r2Key = `pdf-sources/${category}/${Date.now()}_${safeName}`;

  // 1. Simpan file PDF langsung ke private R2 bucket
  const arrayBuffer = await file.arrayBuffer();
  await c.env.PDF_BUCKET.put(r2Key, arrayBuffer, {
    httpMetadata: { contentType: "application/pdf" },
  });

  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);
  const sbHeaders = {
    apikey: sbKey,
    Authorization: `Bearer ${sbKey}`,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };

  // 2. Catat di tabel pdf_sources
  const srcRes = await fetch(`${sbUrl}/rest/v1/pdf_sources`, {
    method: "POST",
    headers: sbHeaders,
    body: JSON.stringify({
      original_filename: file.name,
      r2_key: r2Key,
      file_size: file.size,
      status: "uploaded",
      uploaded_by: admin.id,
    }),
  });
  if (!srcRes.ok) {
    const errText = await srcRes.text();
    return c.json({ error: { code: "DB_ERROR", message: `Gagal menyimpan pdf_sources: ${errText}` } }, 500);
  }
  const [pdfSource]: any = await srcRes.json();

  // 3. Catat di tabel pdf_processing_jobs
  const jobRes = await fetch(`${sbUrl}/rest/v1/pdf_processing_jobs`, {
    method: "POST",
    headers: sbHeaders,
    body: JSON.stringify({
      pdf_source_id: pdfSource.id,
      status: "queued",
      progress: 0,
    }),
  });
  if (!jobRes.ok) {
    const errText = await jobRes.text();
    return c.json({ error: { code: "DB_ERROR", message: `Gagal membuat job: ${errText}` } }, 500);
  }
  const [job]: any = await jobRes.json();

  // 4. Panggil PDF Processor (jika PDF_PROCESSOR_URL sudah diset)
  let processorNote = "Tersimpan di R2 & antrean database.";
  if (c.env.PDF_PROCESSOR_URL) {
    const procUrl = c.env.PDF_PROCESSOR_URL.replace(/\/+$/, "");
    try {
      const procRes = await fetch(`${procUrl}/jobs/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-processor-secret": c.env.PDF_PROCESSOR_SECRET,
        },
        body: JSON.stringify({
          job_id: job.id,
          pdf_source_id: pdfSource.id,
          r2_key: r2Key,
        }),
      });
      processorNote = procRes.ok
        ? "File berhasil dikirim ke PDF Processor untuk ekstraksi OCR!"
        : `Tersimpan di R2, namun PDF Processor merespons status ${procRes.status}.`;
    } catch {
      processorNote = "Tersimpan di R2, namun gagal menghubungi PDF_PROCESSOR_URL (pastikan tunnel menyala).";
    }
  }

  return c.json({
    ok: true,
    message: processorNote,
    source: pdfSource,
    job,
  });
});


// 1. Ambil daftar soal untuk Admin (status review & published)
app.get("/api/v1/admin/questions", async (c) => {
  const admin = await verifyAdmin(c);
  if (!admin) return c.json({ error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid." } }, 401);

  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);
  const res = await fetch(
    `${sbUrl}/rest/v1/questions?select=id,category,topic,question_text,explanation,correct_option_label,status,created_at,question_options(id,option_label,option_text,score,sort_order)&order=created_at.desc&limit=200`,
    { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
  );
  const data = res.ok ? await res.json() : [];
  return c.json({ data });
});

// 2. Publish soal (atau semua soal status review sekaligus)
app.post("/api/v1/admin/questions/publish", async (c) => {
  const admin = await verifyAdmin(c);
  if (!admin) return c.json({ error: { code: "UNAUTHORIZED", message: "Sesi admin tidak valid." } }, 401);

  const body = await c.req.json().catch(() => ({}));
  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);
  const filter = body?.id ? `id=eq.${body.id}` : `status=eq.review`;

  const res = await fetch(`${sbUrl}/rest/v1/questions?${filter}`, {
    method: "PATCH",
    headers: {
      apikey: sbKey,
      Authorization: `Bearer ${sbKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ status: "published" }),
  });
  if (!res.ok) return c.json({ error: { code: "DB_ERROR", message: "Gagal memublikasikan soal." } }, 500);
  return c.json({ ok: true });
});

// 3. Ambil soal berstatus 'published' untuk Peserta Ujian
app.get("/api/v1/questions", async (c) => {
  const category = (c.req.query("category") || "ALL").toUpperCase();
  const limit = Math.min(110, Math.max(1, Number(c.req.query("limit") || 30)));
  const sbUrl = c.env.SUPABASE_URL.replace(/\/+$/, "");
  const sbKey = getSupabaseKey(c.env);

  const catFilter = category !== "ALL" && ["TWK", "TIU", "TKP"].includes(category) ? `&category=eq.${category}` : "";
  const res = await fetch(
    `${sbUrl}/rest/v1/questions?select=id,category,topic,question_text,explanation,tips,correct_option_label,question_options(option_label,option_text,score,sort_order)&status=eq.published${catFilter}&order=created_at.asc&limit=${limit}`,
    { headers: { apikey: sbKey, Authorization: `Bearer ${sbKey}` } }
  );
  const rows: any[] = res.ok ? await res.json() : [];

  const formatted = rows.map((q) => ({
    id: q.id,
    category: q.category,
    topic: q.topic || "Umum",
    text: q.question_text,
    answer: q.correct_option_label || "",
    explanation: q.explanation || "Belum ada pembahasan.",
    trick: q.tips || "Baca pertanyaan dengan teliti sebelum memilih jawaban.",
    options: (q.question_options || [])
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((o: any) => ({ label: o.option_label, text: o.option_text, score: o.score })),
  }));

  return c.json({ data: formatted });
});



app.notFound((c) => c.json({ error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan." } }, 404));
app.onError((err, c) => {
  return c.json({ error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." } }, 500);
});

export default app;
