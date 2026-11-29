import { Hono } from "hono";
import { cors } from "hono/cors";

type Bindings = {
  APP_ENV: string;
  PDF_BUCKET: R2Bucket;
  PDF_QUEUE: Queue;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  PDF_PROCESSOR_SECRET: string;
};
const app = new Hono<{ Bindings: Bindings }>();

app.use("/api/*", cors({
  origin: ["http://localhost:5173"],
  allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowHeaders: ["Content-Type", "Authorization", "X-Participant-Token"]
}));

app.get("/api/v1/health", c => c.json({ ok: true, service: "cpns-tryout-api", env: c.env.APP_ENV }));

app.get("/api/v1/exams", c => c.json({
  data: [
    { id: "demo-all", title: "Try Out Gabungan", exam_type: "all", is_active: true },
    { id: "demo-twk", title: "Latihan TWK", exam_type: "TWK", is_active: true },
    { id: "demo-tiu", title: "Latihan TIU", exam_type: "TIU", is_active: true },
    { id: "demo-tkp", title: "Latihan TKP", exam_type: "TKP", is_active: true }
  ],
  note: "Endpoint demo. Hubungkan ke Supabase sebelum produksi."
}));

app.post("/api/v1/sessions", async c => {
  const body = await c.req.json().catch(() => null);
  if (!body?.participant_name || !body?.mode || !body?.exam_type) {
    return c.json({ error: { code: "INVALID_INPUT", message: "participant_name, mode, dan exam_type wajib diisi." } }, 400);
  }
  return c.json({
    error: {
      code: "NOT_CONFIGURED",
      message: "Pembuatan sesi online belum diaktifkan. Implementasikan participant token, pemilihan snapshot soal, dan penyimpanan database."
    }
  }, 501);
});

app.post("/api/v1/admin/pdf", async c => {
  return c.json({
    error: {
      code: "NOT_CONFIGURED",
      message: "Upload PDF membutuhkan autentikasi admin, signed upload URL R2, dan pencatatan job. Endpoint ini belum diaktifkan."
    }
  }, 501);
});

app.notFound(c => c.json({ error: { code: "NOT_FOUND", message: "Endpoint tidak ditemukan." } }, 404));
app.onError((err, c) => {
  // Jangan log headers atau credentials. Tambahkan observability aman untuk produksi.
  return c.json({ error: { code: "INTERNAL_ERROR", message: "Terjadi kesalahan pada server." } }, 500);
});

export default app;
