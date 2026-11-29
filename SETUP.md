# ruangCPNS — Panduan Setup dan Deployment

Dokumen ini menjelaskan konfigurasi untuk versi project yang telah diperbarui. Project menggunakan React/Vite, Supabase Auth + PostgreSQL, Cloudflare Workers/R2/Queues, dan layanan Python PDF Processor.

> **Status implementasi:** proteksi halaman admin, verifikasi role melalui Worker, CRUD soal dasar, sesi peserta online, pemilihan soal acak, token pemulihan, penyimpanan jawaban, timer simulasi berbasis deadline server, penilaian server, hasil/pembahasan, upload PDF ke R2, antrean Queue, dan pipeline ekstraksi PDF/OCR sudah disiapkan. Namun sinkronisasi offline, dashboard peserta/analitik lengkap, editor review PDF yang lengkap, pengujian end-to-end pada akun Cloudflare/Supabase Anda, rate limiting, dan audit keamanan produksi masih perlu diselesaikan. Jangan langsung gunakan untuk ujian resmi/berbayar sebelum seluruh acceptance test lulus.

## 0. Keamanan sebelum mulai

ZIP project lama pernah berisi `.env`, `.env.local`, `.git`, `node_modules`, dan `.venv`. Versi ZIP bersih tidak menyertakan file rahasia atau dependency. Karena kredensial pernah berada di arsip yang dibagikan, lakukan rotasi Supabase secret key dan R2 access key. Ganti juga `PDF_PROCESSOR_SECRET`. Jangan pernah commit `.env`, `.dev.vars`, atau kredensial.

## 1. Persyaratan

- Node.js 20+ dan npm 10+
- Python 3.11+ (untuk lokal)
- Akun Supabase
- Akun Cloudflare dengan Workers, R2, dan Queues aktif
- Akun Render (atau host Docker lain) untuk PDF Processor
- Git dan akun GitHub untuk deployment

## 2. Instalasi lokal

Di folder root project:

```bash
npm install
cp apps/web/.env.example apps/web/.env.local
```

Windows PowerShell:

```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
```

Isi `apps/web/.env.local`:

```env
VITE_API_URL=http://localhost:8787
VITE_SUPABASE_URL=https://PROJECT-REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Jangan masukkan Supabase secret/service-role key ke file frontend. Jalankan:

```bash
npm run dev
```

Website lokal: `http://localhost:5173`.

## 3. Supabase

### 3.1 Project dan migration

1. Buat project di https://supabase.com/dashboard.
2. Buka SQL Editor.
3. Untuk database baru, jalankan seluruh file `supabase/migrations/0001_initial_schema.sql`.
4. Jika project Anda sudah menjalankan migration ini sebelumnya, **jangan jalankan ulang**. Periksa Table Editor dan pastikan tabel `admin_profiles`, `questions`, `question_options`, `pdf_sources`, `pdf_processing_jobs`, `question_media`, dan tabel ujian sudah tersedia.
5. Pastikan RLS aktif. Migration sengaja tidak membuat policy publik: akses operasional dilakukan lewat Worker yang memverifikasi admin dan menggunakan secret backend.

### 3.2 Buat user admin

1. Authentication → Users → Add user.
2. Buat email/password administrator. Matikan pendaftaran publik bila tidak diperlukan.
3. Salin UUID user dari daftar Users.
4. SQL Editor:

```sql
insert into public.admin_profiles (user_id, display_name, role)
values ('GANTI-UUID-USER-AUTH', 'Administrator', 'admin')
on conflict (user_id) do update set role = 'admin';
```

Pastikan hanya akun yang memang berwenang memiliki baris di `admin_profiles`.

### 3.3 API key

Ambil Project URL, publishable key, dan secret key dari Project Settings → API Keys. Gunakan `sb_publishable_...` di frontend. Secret key (`sb_secret_...`) hanya untuk Worker/processor. Untuk project lama, key legacy `service_role` juga merupakan rahasia server dan tidak boleh masuk frontend.

## 4. Cloudflare R2 dan Queues

### 4.1 R2

1. Cloudflare Dashboard → R2 Object Storage → Create bucket.
2. Nama bucket produksi: `cpns-tryout-storage`.
3. Biarkan bucket private; jangan aktifkan public access untuk PDF sumber.
4. Buat R2 API token dengan izin minimum Object Read & Write untuk bucket tersebut.
5. Catat Account ID, Access Key ID, dan Secret Access Key. Secret hanya dipasang di Render, bukan browser.

### 4.2 Queues

Buat dua queue dengan nama persis:

- `cpns-pdf-jobs`
- `cpns-pdf-jobs-dlq`

File `apps/worker/wrangler.toml` sudah mendeklarasikan producer dan consumer. Ganti nilai `PDF_PROCESSOR_URL` dan `SUPABASE_PUBLISHABLE_KEY` di bagian `[vars]` dengan nilai Anda. Ubah daftar origin CORS di `apps/worker/src/index.ts` agar sesuai domain Pages Anda dan `http://localhost:5173` untuk pengembangan.

## 5. PDF Processor (Render Docker)

Processor adalah server Python terpisah. Cloudflare Worker tidak menjalankan PyMuPDF/Tesseract secara langsung.

### 5.1 Deploy Render

1. Push repository project ke GitHub (pastikan file rahasia tidak ikut).
2. Render Dashboard → New → Web Service → pilih repository.
3. Root Directory: `services/pdf-processor`.
4. Runtime: Docker.
5. Dockerfile path: `./Dockerfile` (relatif root directory).
6. Instance: pilih plan yang mendukung proses PDF; untuk percobaan boleh mulai dari instance kecil, tetapi instance free dapat sleep dan kurang cocok untuk antrean produksi.
7. Deploy. Catat URL service, misalnya `https://ruangcpns-pdf.onrender.com`.

### 5.2 Environment variables di Render

Salin nama variabel dari `services/pdf-processor/.env.example` ke Environment:

- `PDF_PROCESSOR_SECRET`: secret acak panjang.
- `SUPABASE_URL`: Project URL.
- `SUPABASE_SECRET_KEY`: Supabase secret key terbaru.
- `R2_ACCOUNT_ID`: Cloudflare Account ID.
- `R2_ACCESS_KEY_ID`: R2 Access Key ID.
- `R2_SECRET_ACCESS_KEY`: R2 Secret Access Key.
- `R2_BUCKET`: `cpns-tryout-storage`.
- `OCR_LANG`: `ind+eng`.

Deploy ulang setelah variabel disimpan. Tes `https://URL-RENDER/health`. Hasil `configured` harus `true`.

### 5.3 Apa yang dilakukan parser

- Mengunduh PDF dari bucket R2 private melalui S3-compatible API.
- Mengekstrak teks langsung dengan PyMuPDF.
- Jika teks pada halaman terlalu sedikit, merender halaman dan menjalankan Tesseract OCR Bahasa Indonesia/Inggris.
- Mengekstrak gambar raster yang tertanam dan menyimpan ke R2.
- Mencoba memecah blok soal bernomor dan pilihan A–E.
- Mendeteksi kategori dengan heuristik kata kunci, kunci jawaban/pembahasan/tips jika pola teksnya cocok.
- Menyimpan soal berstatus `review`, bukan langsung `published`.

Parser bersifat heuristik, bukan AI yang memahami semua tata letak PDF. PDF dengan kolom, tabel, diagram, urutan nomor yang tidak standar, atau gambar figural yang kompleks perlu pemeriksaan manual. Gambar dari halaman yang sama ditautkan sebagai kandidat media; admin harus memeriksa apakah gambar benar milik soal yang tepat. Kunci jawaban yang tidak terdeteksi harus diisi sebelum publikasi. Untuk TKP, skor tiap opsi 1–5 harus diverifikasi dan dilengkapi.

## 6. Cloudflare Worker

### 6.1 Pasang dependency dan login

```bash
cd apps/worker
npm install
npx wrangler login
```

Buat `apps/worker/.dev.vars` berdasarkan `.dev.vars.example` untuk lokal. Jangan commit file ini.

### 6.2 Pasang secrets produksi

Dari `apps/worker`:

```bash
npx wrangler secret put SUPABASE_URL
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put PDF_PROCESSOR_SECRET
```

Masukkan nilai satu per satu saat diminta. `PDF_PROCESSOR_SECRET` harus sama persis dengan nilai di Render. `SUPABASE_PUBLISHABLE_KEY` adalah variable non-secret di `wrangler.toml`.

### 6.3 Local development

Jalankan PDF processor secara lokal di terminal pertama:

```bash
cd services/pdf-processor
python -m venv .venv
# Windows: .venv\\Scripts\\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
```

Pastikan Tesseract OCR (termasuk bahasa `ind` dan `eng`) terpasang di komputer. Salin `.env.example` ke `.env`, isi kredensial server dan jalankan:

```bash
uvicorn app.main:app --reload --port 8000
```

Terminal kedua, dari `apps/worker`:

```bash
npx wrangler dev
```

Worker lokal akan tersedia di `http://localhost:8787`. Pastikan `PDF_PROCESSOR_URL=http://localhost:8000` ada di `.dev.vars`.

### 6.4 Deploy Worker

```bash
npx wrangler deploy
```

Catat URL Worker. Perbarui `VITE_API_URL` pada Pages dengan URL tersebut.

## 7. Cloudflare Pages

Untuk monorepo ini gunakan:

- Root directory: `/`
- Build command: `npm install && npm run build --workspace @cpns/web`
- Build output directory: `apps/web/dist`
- Environment variables:
  - `VITE_API_URL=https://URL-WORKER-ANDA`
  - `VITE_SUPABASE_URL=https://PROJECT-REF.supabase.co`
  - `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`

Jangan tambahkan Supabase secret key atau PDF processor secret ke Pages frontend. Setelah variabel diubah, lakukan redeploy.

## 8. Tes penerimaan

### Admin login

1. Buka `/admin/pdf` di browser incognito tanpa login. Harus diarahkan ke `/admin/login`.
2. Login dengan user Auth yang UUID-nya ada di `admin_profiles`.
3. Buka `/admin/pdf` lagi. Halaman harus terbuka.
4. Logout. Buka URL admin langsung. Harus kembali ke login.
5. Login dengan user Auth lain yang tidak ada di `admin_profiles`. Worker harus menolak akses dengan 403.

### API admin

Tanpa header Authorization, `GET /api/v1/admin/me` harus 401. Dengan JWT admin valid harus 200. Dengan JWT user non-admin harus 403.

### Upload PDF

1. Login admin.
2. Buka menu Impor PDF dan pilih PDF berukuran kurang dari 50 MB.
3. Klik Unggah dan proses PDF.
4. Pastikan file muncul di bucket R2.
5. Pastikan baris `pdf_sources` dan `pdf_processing_jobs` tercatat di Supabase.
6. Pastikan pesan muncul di Queue `cpns-pdf-jobs`.
7. Periksa log Render. Job harus selesai dan status menjadi `review`.
8. Di halaman Impor PDF klik Lihat hasil ekstraksi.
9. Periksa teks, pilihan, halaman, dan gambar. Jangan terbitkan sebelum koreksi.

## 9. Batasan yang masih harus diselesaikan sebelum produksi ujian

Versi project ini mengamankan area admin dan menambahkan alur impor PDF dasar. Namun beberapa modul starter tetap belum menjadi sistem ujian online penuh:

- Pembuatan sesi ujian peserta yang tersimpan di database dan token pemulihan.
- Pemilihan snapshot soal acak dari bank soal di server.
- Penyimpanan jawaban online dan sinkronisasi offline.
- Timer dan auto-submit yang ditegakkan server.
- Perhitungan nilai TWK/TIU/TKP di server serta halaman hasil dari database.
- Dashboard statistik peserta/sesi dan konfigurasi ujian yang benar-benar dinamis.
- Editor review PDF lengkap untuk mengubah teks, pilihan, kunci, pembahasan, skor TKP, dan asosiasi gambar sebelum publish.
- Test otomatis, rate limiting, audit log, backup, dan hardening produksi.

Frontend ujian yang ada masih menggunakan data contoh di browser. Jangan gunakan untuk ujian nyata atau menerima pembayaran sampai daftar ini selesai.

## 10. Troubleshooting singkat

- **Login berhasil tetapi kembali ke login:** cek `VITE_API_URL`, Worker URL, CORS origin, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, serta apakah UID Auth tercatat di `admin_profiles`.
- **Worker 401:** JWT tidak ada/kedaluwarsa atau Worker tidak dapat memvalidasi Supabase Auth.
- **Worker 403:** user berhasil login tetapi tidak memiliki row `admin_profiles` dengan role `admin`.
- **Upload 500:** periksa secret Supabase Worker, nama bucket binding, grants/foreign key `uploaded_by`, dan log Worker.
- **Queue tidak memproses:** pastikan consumer queue terpasang di Wrangler, nama queue sama, Worker sudah deploy ulang, dan dead-letter queue tersedia.
- **Processor 401:** `PDF_PROCESSOR_SECRET` di Render dan Worker harus sama.
- **Processor 503:** cek Supabase dan R2 environment variables.
- **OCR gagal:** pastikan Docker image memuat `tesseract-ocr-ind` dan `tesseract-ocr-eng`.
- **Soal tidak terdeteksi:** format PDF mungkin tidak mengikuti pola nomor soal dan pilihan A–E; hasil ekstraksi harus diperiksa manual.


## Memperbaiki deployment Worker: `Could not resolve hono`

Jika Wrangler menampilkan `Could not resolve "hono"` atau `Could not resolve "hono/cors"`, dependency Worker belum terpasang di instalasi npm workspace. Jalankan perintah dari folder utama proyek (folder yang berisi `package.json` dan `package-lock.json` utama), bukan dari folder `apps/worker`:

```bash
npm install
npm run deploy:worker
```

Perintah pertama memasang dependency seluruh workspace, termasuk `hono` yang dideklarasikan pada `apps/worker/package.json`. Perintah kedua menjalankan deployment Worker melalui workspace. Jangan menghapus `apps/worker/package.json`, `apps/worker/package-lock.json`, atau dependency `hono`. Jika masih gagal, pastikan terminal berada di folder utama proyek dan jalankan `npm ls hono --workspace @cpns/worker` untuk memeriksa instalasi.
