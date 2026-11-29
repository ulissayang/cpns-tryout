# ruangCPNS

Website latihan Try Out CPNS dengan kategori TWK, TIU, TKP. Stack: React + Vite + TypeScript, Supabase Auth/Postgres, Cloudflare Workers/R2/Queues, dan Python FastAPI PDF Processor.

## Mulai cepat

1. Baca [SETUP.md](./SETUP.md) untuk konfigurasi Supabase, Cloudflare, Render, dan Pages secara lengkap.
2. Salin `apps/web/.env.example` menjadi `apps/web/.env.local` dan isi URL Supabase, publishable key, serta URL Worker.
3. Jalankan `npm install` lalu `npm run dev`.
4. Deploy PDF Processor dari `services/pdf-processor` menggunakan Docker. Petunjuk ada di SETUP.md.
5. Terapkan `supabase/migrations/0001_initial_schema.sql` hanya jika tabel belum dibuat.

## Folder

- `apps/web`: React/Vite frontend.
- `apps/worker`: API admin, R2 upload, Queue producer/consumer.
- `services/pdf-processor`: ekstraksi PDF, OCR, ekstraksi media, penyimpanan draft ke Supabase.
- `supabase/migrations`: skema database.

## Keamanan

Jangan pernah memasukkan Supabase secret/service-role key, R2 secret, atau `PDF_PROCESSOR_SECRET` ke frontend. Jangan commit `.env`, `.env.local`, `.dev.vars`, `.git`, `node_modules`, atau `.venv`. Bucket R2 untuk PDF sumber harus private.

## Status fitur

Admin login dan role check melalui Worker, manajemen soal dasar, sesi peserta online, token pemulihan, jawaban server-side, deadline simulasi, scoring dan hasil server-side, upload PDF ke R2, Queue, serta parser/OCR dasar sudah disiapkan. Parser menghasilkan draft yang wajib direview. Sinkronisasi offline, dashboard peserta/analitik, editor review PDF lengkap, auto-submit deadline, dan hardening produksi masih perlu diselesaikan dan diuji. Lihat [SETUP.md](./SETUP.md).
