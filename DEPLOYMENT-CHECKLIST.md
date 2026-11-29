# Checklist deployment ruangCPNS

## Secrets & safety
- [ ] Supabase secret key lama dirotasi
- [ ] R2 access key lama dirotasi
- [ ] PDF_PROCESSOR_SECRET diganti
- [ ] Tidak ada `.env`, `.env.local`, `.dev.vars`, `.git`, `node_modules`, `.venv` dalam commit/ZIP
- [ ] Bucket R2 private

## Supabase
- [ ] Migration sudah diterapkan (jangan rerun pada DB yang sudah punya tabel)
- [ ] Auth user admin dibuat
- [ ] UUID admin ada di `admin_profiles`
- [ ] RLS aktif pada tabel

## Cloudflare
- [ ] R2 bucket `cpns-tryout-storage`
- [ ] Queue `cpns-pdf-jobs`
- [ ] Queue `cpns-pdf-jobs-dlq`
- [ ] Worker secrets terpasang
- [ ] `PDF_PROCESSOR_URL` benar
- [ ] CORS origin sesuai domain Pages
- [ ] Worker deployed

## PDF Processor
- [ ] Render Docker service deployed
- [ ] Supabase/R2 env terpasang
- [ ] Secret sama dengan Worker
- [ ] `/health` menunjukkan configured=true
- [ ] OCR Indonesia/English terpasang

## Pages
- [ ] Build command `npm install && npm run build --workspace @cpns/web`
- [ ] Output `apps/web/dist`
- [ ] VITE_API_URL menunjuk Worker
- [ ] Supabase URL dan publishable key benar
- [ ] Pages redeployed

## Acceptance tests
- [ ] URL `/admin/pdf` tanpa login redirect ke `/admin/login`
- [ ] Admin terdaftar dapat login
- [ ] User non-admin ditolak
- [ ] Logout memutus akses admin
- [ ] Upload PDF membuat object di R2
- [ ] Queue memanggil processor
- [ ] Soal masuk status `review`
- [ ] Admin memeriksa hasil sebelum publish

## Sebelum ujian online produksi
- [ ] Sesi peserta online dan recovery token selesai
- [ ] Jawaban tersimpan server-side
- [ ] Timer/auto-submit ditegakkan server
- [ ] Penilaian server-side selesai
- [ ] Hasil ujian online selesai
- [ ] Uji beban, backup, dan audit keamanan selesai
