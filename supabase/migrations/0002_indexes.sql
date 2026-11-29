-- Indeks tambahan untuk beban peserta yang lebih besar.
-- Jalankan di Supabase Dashboard -> SQL Editor (aman dijalankan berulang).
create index if not exists exam_sessions_recovery_hash_idx on exam_sessions(recovery_token_hash);
create index if not exists exam_sessions_participant_idx on exam_sessions(participant_id);
create index if not exists exam_sessions_started_idx on exam_sessions(started_at desc);
create index if not exists question_options_question_idx on question_options(question_id);
create index if not exists question_media_question_idx on question_media(question_id);
create index if not exists exam_session_questions_question_idx on exam_session_questions(question_id);
create index if not exists exam_answers_question_idx on exam_answers(question_id);
create index if not exists pdf_processing_jobs_source_idx on pdf_processing_jobs(pdf_source_id);
