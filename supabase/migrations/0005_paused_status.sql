-- 0005: tambah status 'paused' untuk fitur Pause sesi ujian
-- Jalankan di Supabase SQL Editor (satu baris ini saja).
alter type exam_status add value if not exists 'paused';
