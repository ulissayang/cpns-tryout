# Website Try Out CPNS — Starter Project

Starter implementasi berdasarkan blueprint. Saat ini berisi:
- React + Vite + TypeScript untuk UI peserta dan dashboard admin.
- Mode demo agar alur tampilan bisa dicoba tanpa akun eksternal.
- Supabase client opsional melalui environment variable.
- Cloudflare Worker + Hono sebagai kerangka API.
- Migration SQL awal untuk database.
- Kerangka Python PDF processor.

## Kebutuhan
- Node.js 20+
- npm 10+
- (Opsional) akun Supabase dan Cloudflare
- Python 3.11+ untuk PDF processor

## Menjalankan frontend
```bash
npm install
npm run dev
```
Buka URL Vite yang ditampilkan di terminal.

Mode demo berjalan jika `VITE_SUPABASE_URL` dan `VITE_SUPABASE_PUBLISHABLE_KEY` belum diisi. Data demo disimpan di browser dan bukan untuk produksi.

## Environment frontend
Salin `apps/web/.env.example` menjadi `apps/web/.env.local`, lalu isi:
```env
VITE_API_URL=http://localhost:8787
VITE_SUPABASE_URL=
VITE_SUPABASE_PUBLISHABLE_KEY=
```
Jangan pernah memasukkan service-role key ke frontend.

## Menjalankan Worker
```bash
npm run dev:worker
```
Worker adalah kerangka awal. Sebelum digunakan untuk data sungguhan, lengkapi autentikasi peserta/admin, repository database, validasi kepemilikan sesi, rate limit, dan implementasi endpoint sesuai README.

## Database Supabase
Jalankan file `supabase/migrations/0001_initial_schema.sql` pada project Supabase baru. Buat akun admin melalui Supabase Auth, lalu masukkan UUID akun tersebut ke `admin_profiles`.
Aktifkan RLS. Migration ini adalah fondasi skema dan perlu direview/diuji pada project staging sebelum produksi.

## PDF processor
```bash
cd services/pdf-processor
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Processor saat ini menyediakan health endpoint dan endpoint job kerangka. Hubungkan R2, Supabase, OCR, ekstraksi gambar, parser, dan autentikasi internal sebelum dipakai.

## Tahap berikutnya
1. Sambungkan Supabase URL dan publishable key.
2. Implementasikan endpoint Worker dan verifikasi token peserta/admin.
3. Tambahkan upload PDF ke R2 + Queue + processor.
4. Implementasikan ekstraksi teks/OCR dan ekstraksi gambar figural.
5. Bangun review admin yang membandingkan PDF dengan hasil parsing.
6. Tambahkan test, audit keamanan, backup, dan deployment.
