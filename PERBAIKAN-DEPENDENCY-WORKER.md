# Perbaikan error Hono saat deploy Worker

Error `Could not resolve "hono"` / `hono/cors` berarti package Hono tidak tersedia pada instalasi dependency yang dipakai Wrangler.

1. Buka terminal pada folder utama proyek yang memiliki `package.json` dan `package-lock.json`.
2. Jalankan `npm install`.
3. Jalankan `npm run deploy:worker`.

Jangan menjalankan `npx wrangler deploy` sebelum dependency workspace dipasang. Hono sudah dideklarasikan sebagai dependency di `apps/worker/package.json`; tidak perlu mengubah kode import, URL API, konfigurasi Supabase, maupun environment variable untuk mengatasi error resolusi package ini.

Pemeriksaan opsional: `npm ls hono --workspace @cpns/worker`.
