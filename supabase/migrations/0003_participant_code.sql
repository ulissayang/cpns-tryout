-- Kode peserta tetap lintas sesi (identitas peserta untuk riwayat & progres)
alter table participants add column if not exists access_code_hash text;
create index if not exists participants_name_code_idx on participants(display_name, access_code_hash);
