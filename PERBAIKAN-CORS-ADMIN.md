# Perbaikan CORS login admin

## Penyebab yang ditemukan

Website yang terlihat pada browser memakai origin `https://cpns-tryout.pages.dev`, sedangkan Worker sebelumnya hanya mengizinkan `https://ruangcpns.pages.dev`. Akibatnya Worker mengirim `Access-Control-Allow-Origin: null` dan browser memblokir pemeriksaan `GET /api/v1/admin/me`.

## File yang diperbaiki

`apps/worker/src/index.ts` — middleware CORS di dekat bagian awal file, tepat sebelum route `/api/v1/health` dan `/api/v1/admin/me`.

## Deploy

1. Ekstrak ZIP ini.
2. Buka terminal pada folder utama proyek (folder yang memiliki `package.json`).
3. Jalankan `npm install` bila dependency belum terpasang.
4. Jalankan `npm run deploy --workspace @cpns/worker`.
5. Pastikan deploy berhasil ke Worker `cpns-tryout-api`.

## Endpoint

Endpoint admin tidak perlu diubah pada file terpisah. Route sudah didefinisikan di `apps/worker/src/index.ts`:

`app.get("/api/v1/admin/me", adminAuth, ...)`

Frontend memanggilnya dengan menambahkan `/api/v1/admin/me` ke base URL `VITE_API_URL`.

## Cloudflare Pages variable

Pada Cloudflare Dashboard → Workers & Pages → Pages → proyek `cpns-tryout` → Settings → Environment variables, pastikan:

`VITE_API_URL = https://cpns-tryout-api.ulissleksmart.workers.dev`

Setelah mengubah variable Pages, lakukan redeploy Pages agar nilai Vite masuk ke build frontend.

## Catatan kredensial

R2 Access Key ID dan R2 Secret Access Key hanya untuk akses S3/R2; keduanya tidak memperbaiki login admin atau CORS.
Worker juga memerlukan secrets Supabase yang sesuai dengan kode proyek, terutama `SUPABASE_URL`, `SUPABASE_SECRET_KEY` (atau `SUPABASE_SERVICE_ROLE_KEY`), dan `SUPABASE_PUBLISHABLE_KEY`. Jangan menaruh service-role/secret key di frontend atau membagikannya di chat.
