-- Identitas peserta (nama + kode) harus unik agar riwayat tidak terbelah
-- bila dua sesi dibuat bersamaan dengan nama+kode yang sama.
create unique index if not exists participants_name_code_uniq
  on public.participants (display_name, access_code_hash)
  where access_code_hash is not null;
