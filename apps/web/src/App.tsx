import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams } from "react-router-dom";
import {
  ArrowRight, BookOpen, CheckCircle2, Clock3, FileText, Gauge, GraduationCap,
  LayoutDashboard, LogOut, Menu, ShieldCheck, UploadCloud, Users, X, Target,
  ChevronLeft, ChevronRight, Flag, Play, Sparkles, Settings, Search
} from "lucide-react";
import { demoQuestions, getSavedName } from "./lib/demo";

function Brand() {
  return <Link to="/" className="brand"><span className="brand-mark"><GraduationCap size={22}/></span><span>ruang<span className="brand-accent">CPNS</span></span></Link>;
}
function PublicHeader() {
  return <header className="topbar"><Brand/><nav><a href="#fitur">Fitur</a><a href="#kategori">Kategori</a><Link className="nav-cta" to="/mulai">Mulai Try Out <ArrowRight size={15}/></Link></nav></header>;
}
function Home() {
  return <div className="public-shell"><PublicHeader/><main>
    <section className="hero wrap">
      <div className="hero-copy"><div className="eyebrow"><span className="pulse"/> PLATFORM LATIHAN CPNS by Ulax 😉</div>
        <h1>Persiapkan diri.<br/><span>Raih hasil terbaik.</span></h1>
        <p>Latihan soal TWK, TIU, dan TKP dengan pengalaman try out yang terstruktur. Belajar dari pembahasan, ukur kemampuan, dan tingkatkan kesiapanmu.</p>
        <div className="hero-actions"><Link className="btn btn-primary" to="/mulai">Mulai Try Out <ArrowRight size={17}/></Link><a className="btn btn-light" href="#kategori">Lihat kategori</a></div>
        <div className="hero-proof"><span><CheckCircle2 size={16}/> Latihan fleksibel</span><span><CheckCircle2 size={16}/> Pembahasan soal</span><span><CheckCircle2 size={16}/> Simulasi waktu</span></div>
      </div>
      <div className="hero-art"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="mock-card main-mock"><div className="mock-top"><span className="mock-dot"/><span className="mock-dot"/><span className="mock-dot"/></div><div className="mock-label">PROGRES BELAJAR</div><div className="mock-score">78<span>%</span></div><div className="progress"><i style={{width:"78%"}}/></div><div className="mock-stats"><div><b>24</b><small>Benar</small></div><div><b>6</b><small>Salah</small></div><div><b>30</b><small>Total</small></div></div></div><div className="floating-card"><span className="float-icon"><Target size={18}/></span><div><b>Terus berkembang</b><small>Belajar satu soal setiap saat</small></div></div><div className="hero-symbol">✦</div></div>
    </section>
    <section className="stats-strip wrap"><div><b>3</b><span>Kategori utama</span></div><div><b>2</b><span>Mode pengerjaan</span></div><div><b>24/7</b><span>Akses latihan</span></div><div><b>100%</b><span>Fokus persiapan</span></div></section>
    <section className="section wrap" id="kategori"><div className="section-heading"><div className="eyebrow">MATERI UJIAN</div><h2>Kenali tiga kategori utama</h2><p>Latih kemampuan secara bertahap dan pahami karakter setiap jenis soal.</p></div><div className="category-grid">
      <CategoryCard tag="TWK" title="Tes Wawasan Kebangsaan" desc="Uji pemahaman Pancasila, UUD 1945, nasionalisme, dan integritas." color="blue" icon={<ShieldCheck/>}/>
      <CategoryCard tag="TIU" title="Tes Intelegensia Umum" desc="Asah kemampuan verbal, numerik, logika, dan penalaran figural." color="purple" icon={<Gauge/>}/>
      <CategoryCard tag="TKP" title="Tes Karakteristik Pribadi" desc="Latih pengambilan keputusan dan respons dalam situasi kerja." color="orange" icon={<Users/>}/>
    </div></section>
    <section className="feature-band" id="fitur"><div className="wrap feature-inner"><div><div className="eyebrow light-eyebrow">BELAJAR LEBIH TERARAH</div><h2>Ujian bukan sekadar<br/>menjawab soal.</h2><p>Gunakan mode latihan untuk memahami konsep, atau simulasi untuk melatih manajemen waktu seperti ujian sesungguhnya.</p><Link className="btn btn-white" to="/mulai">Coba sekarang <ArrowRight size={16}/></Link></div><div className="feature-list"><Feature icon={<BookOpen/>} title="Pembahasan & trik" desc="Pahami alasan jawaban dan strategi pengerjaan."/><Feature icon={<Clock3/>} title="Timer simulasi" desc="Latih ketepatan dan kecepatan menjawab."/><Feature icon={<CheckCircle2/>} title="Simpan progres" desc="Lanjutkan sesi setelah halaman dimuat ulang." /></div></div></section>
    <section className="final-cta wrap"><div><h2>Mulai persiapanmu hari ini.</h2><p>Langkah kecil yang konsisten membawa hasil besar.</p></div><Link className="btn btn-primary" to="/mulai">Mulai Try Out <ArrowRight size={16}/></Link></section>
  </main><footer className="footer"><div className="wrap"><Brand/><span>© 2026 ruangCPNS. Platform latihan mandiri by Ulax.</span></div></footer></div>;
}
function CategoryCard({tag,title,desc,color,icon}:any) {
  return <div className="category-card"><div className={`category-icon ${color}`}>{icon}</div><span className="tag">{tag}</span><h3>{title}</h3><p>{desc}</p></div>;
}
function Feature({icon,title,desc}:any) { return <div className="feature-item"><div>{icon}</div><section><b>{title}</b><p>{desc}</p></section></div>; }

function Start() {
  const [name,setName]=useState(getSavedName()); const [category,setCategory]=useState("ALL"); const [mode,setMode]=useState("practice"); const [count,setCount]=useState("30"); const nav=useNavigate();
  function start() { if(!name.trim()) return; localStorage.setItem("cpns_participant_name",name.trim()); const id="demo-"+Date.now(); localStorage.setItem("cpns_active_session",JSON.stringify({id,name:name.trim(),category,mode,count,startedAt:Date.now()})); nav(`/ujian/${id}`); }
  return <div className="app-shell"><header className="simple-header"><Brand/><Link to="/" className="back-link"><ChevronLeft size={16}/> Kembali ke beranda</Link></header><main className="form-wrap"><div className="form-intro"><div className="eyebrow">MULAI PERJALANAN</div><h1>Siap untuk<br/><span>uji kemampuanmu?</span></h1><p>Lengkapi pengaturan berikut sebelum memulai sesi try out.</p></div><div className="setup-card"><div className="step-label">01 <span>IDENTITAS PESERTA</span></div><label className="field-label">Nama peserta</label><input className="text-input" placeholder="Masukkan nama lengkap" value={name} onChange={e=>setName(e.target.value)}/><p className="field-help">Tidak perlu membuat akun. Simpan token pemulihan saat fitur sesi online diaktifkan.</p>
    <div className="step-label space-top">02 <span>PILIH KATEGORI UJIAN</span></div><div className="choice-grid">{[["ALL","Gabungan","TWK + TIU + TKP"],["TWK","TWK","Wawasan kebangsaan"],["TIU","TIU","Intelegensia umum"],["TKP","TKP","Karakteristik pribadi"]].map(([v,t,d])=><button key={v} className={`choice ${category===v?"selected":""}`} onClick={()=>setCategory(v)}><b>{t}</b><small>{d}</small></button>)}</div>
    <div className="step-label space-top">03 <span>MODE PENGERJAAN</span></div><div className="mode-grid"><button className={`mode-choice ${mode==="practice"?"selected":""}`} onClick={()=>setMode("practice")}><BookOpen/><b>Mode latihan</b><small>Tanpa batas waktu, pembahasan dapat dipelajari.</small></button><button className={`mode-choice ${mode==="simulation"?"selected":""}`} onClick={()=>setMode("simulation")}><Clock3/><b>Mode simulasi</b><small>Dengan timer dan pembahasan setelah selesai.</small></button></div>
    <div className="step-label space-top">04 <span>JUMLAH SOAL</span></div><select className="text-input" value={count} onChange={e=>setCount(e.target.value)}><option value="10">10 soal — pemanasan</option><option value="30">30 soal — latihan fokus</option><option value="60">60 soal — latihan intensif</option><option value="110">110 soal — simulasi panjang</option></select>
    <button className="btn btn-primary btn-wide" disabled={!name.trim()} onClick={start}>Lanjutkan ke ujian <ArrowRight size={17}/></button><p className="demo-note">Mode preview: sesi saat ini menggunakan data contoh di browser.</p>
  </div></main></div>;
}

function Exam() {
  const { sessionId } = useParams();
  const nav = useNavigate();
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [seconds, setSeconds] = useState(30 * 60);
  const [showSubmit, setShowSubmit] = useState(false);
  const [qs, setQs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const session = JSON.parse(localStorage.getItem("cpns_active_session") || "{}");
  const requestedCount = Number(session.count || 30);

  useEffect(() => {
    const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
    if (!apiUrl) {
      setLoading(false);
      return;
    }
    const cat = session.category || "ALL";
    fetch(`${apiUrl}/api/v1/questions?category=${cat}&limit=${requestedCount}`)
      .then((r) => r.json())
      .then((j) => {
        if (Array.isArray(j.data)) {
          setQs(j.data);
          localStorage.setItem("cpns_active_questions", JSON.stringify(j.data));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [session.category, requestedCount]);

  useEffect(() => {
    if (session.mode !== "simulation") return;
    const t = setInterval(() => setSeconds((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [session.mode]);

  useEffect(() => {
    localStorage.setItem("cpns_answers_" + sessionId, JSON.stringify(answers));
  }, [answers, sessionId]);

  if (loading) {
    return (
      <div className="app-shell">
        <header className="simple-header"><Brand /></header>
        <main className="result-wrap"><p>Memuat soal ujian dari server...</p></main>
      </div>
    );
  }

  if (qs.length === 0) {
    return (
      <div className="app-shell">
        <header className="simple-header"><Brand /><Link to="/mulai" className="back-link">Kembali</Link></header>
        <main className="result-wrap">
          <div className="eyebrow">BANK SOAL KOSONG</div>
          <h1>Belum ada soal untuk kategori ini.</h1>
          <p className="result-lead">Admin belum memublikasikan soal untuk kategori <b>{session.category || "yang dipilih"}</b>. Silakan pilih kategori lain atau hubungi administrator.</p>
          <Link className="btn btn-primary" to="/mulai">Pilih Kategori Lain <ArrowRight size={16} /></Link>
        </main>
      </div>
    );
  }

  const q = qs[idx % qs.length];
  const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
  const ss = String(seconds % 60).padStart(2, "0");

  function submit() {
    localStorage.setItem(
      "cpns_last_result",
      JSON.stringify({ answers, session, questions: qs, submittedAt: Date.now() })
    );
    nav(`/hasil/${sessionId}`);
  }

  return (
    <div className="exam-shell">
      <header className="exam-header">
        <Brand />
        <div className="exam-person">
          <span className="avatar">{(session.name || "P").slice(0, 1).toUpperCase()}</span>
          <span>{session.name || "Peserta"}</span>
        </div>
      </header>

      {qs.length < requestedCount && (
        <div style={{ background: "#fef3c7", color: "#92400e", padding: "10px 16px", textAlign: "center", fontSize: "14px", borderBottom: "1px solid #fde68a" }}>
          Catatan: Bank soal untuk kategori ini saat ini baru tersedia <b>{qs.length} soal</b> (dari target {requestedCount} soal yang dipilih).
        </div>
      )}

      <main className="exam-layout">
        <aside className="exam-side">
          <div className="exam-side-title">LEMBAR UJIAN</div>
          <h3>{session.category === "ALL" ? "Ujian Gabungan" : session.category || "Try Out CPNS"}</h3>
          <p>{session.mode === "simulation" ? "Mode simulasi" : "Mode latihan"}</p>
          <div className="side-progress">
            <div><span>Terjawab</span><b>{Object.keys(answers).length}/{qs.length}</b></div>
            <div className="progress"><i style={{ width: `${(Object.keys(answers).length / qs.length) * 100}%` }} /></div>
          </div>
          <div className="number-grid">
            {qs.map((item, i) => (
              <button
                key={item.id}
                className={`${idx === i ? "active" : ""} ${answers[item.id] ? "answered" : ""}`}
                onClick={() => setIdx(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          <div className="legend"><span><i className="legend-active" /> Aktif</span><span><i className="legend-done" /> Dijawab</span></div>
          <button className="btn btn-outline btn-wide" onClick={() => setShowSubmit(true)}>Selesaikan ujian</button>
        </aside>

        <section className="question-area">
          <div className="question-top">
            <span className="question-category">{q.category} <i /> {q.topic}</span>
            {session.mode === "simulation" ? (
              <span className="timer"><Clock3 size={16} />{mm}:{ss}</span>
            ) : (
              <span className="practice-pill"><BookOpen size={15} /> Mode latihan</span>
            )}
          </div>
          <div className="question-card">
            <div className="question-number">PERTANYAAN {idx + 1} DARI {qs.length}</div>
            <h2>{q.text}</h2>
            <div className="answer-list">
              {q.options.map((o: any) => (
                <button
                  key={o.label}
                  onClick={() => setAnswers((a) => ({ ...a, [q.id]: o.label }))}
                  className={`answer-option ${answers[q.id] === o.label ? "chosen" : ""}`}
                >
                  <span>{o.label}</span>
                  <p>{o.text}</p>
                  {answers[q.id] === o.label && <CheckCircle2 size={18} />}
                </button>
              ))}
            </div>
          </div>
          <div className="question-footer">
            <button className="btn btn-light" disabled={idx === 0} onClick={() => setIdx((i) => i - 1)}>
              <ChevronLeft size={17} /> Sebelumnya
            </button>
            <button className="btn btn-primary" onClick={() => (idx < qs.length - 1 ? setIdx((i) => i + 1) : setShowSubmit(true))}>
              {idx === qs.length - 1 ? "Periksa jawaban" : "Soal berikutnya"} <ChevronRight size={17} />
            </button>
          </div>
        </section>
      </main>

      {showSubmit && (
        <div className="modal-backdrop">
          <div className="confirm-modal">
            <button className="modal-close" onClick={() => setShowSubmit(false)}><X /></button>
            <div className="modal-icon"><Flag /></div>
            <h2>Selesaikan ujian?</h2>
            <p>Jawaban Anda akan dikoreksi dan menampilkan pembahasan resmi dari bank soal.</p>
            <div className="modal-actions">
              <button className="btn btn-light" onClick={() => setShowSubmit(false)}>Kembali</button>
              <button className="btn btn-primary" onClick={submit}>Ya, selesaikan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Result() {
  const result = JSON.parse(localStorage.getItem("cpns_last_result") || "{}");
  const session = result.session || {};
  const answers: Record<string, string> = result.answers || {};
  const qs: any[] = result.questions || [];

  const correctCount = qs.filter((q) => q.answer && answers[q.id] === q.answer).length;

  return (
    <div className="app-shell">
      <header className="simple-header"><Brand /><Link to="/" className="back-link">Beranda</Link></header>
      <main className="result-wrap">
        <div className="result-icon"><CheckCircle2 size={34} /></div>
        <div className="eyebrow">SESI SELESAI</div>
        <h1>Terima kasih telah<br /><span>menyelesaikan latihan.</span></h1>
        <p className="result-lead">Berikut ringkasan skor dan pembahasan soal yang telah Anda kerjakan.</p>

        <div className="result-card">
          <div><span>Nama peserta</span><b>{session.name || "Peserta"}</b></div>
          <div><span>Soal terjawab</span><b>{Object.keys(answers).length} / {qs.length}</b></div>
          <div><span>Jawaban benar</span><b>{correctCount} soal</b></div>
          <div><span>Mode</span><b>{session.mode === "simulation" ? "Simulasi" : "Latihan"}</b></div>
        </div>

        <h2>Pembahasan Soal</h2>
        {qs.length === 0 ? (
          <p>Data soal tidak ditemukan pada sesi ini.</p>
        ) : (
          qs.map((q, i) => {
            const userAns = answers[q.id];
            const isCorrect = q.answer && userAns === q.answer;
            return (
              <div className="review-card" key={q.id}>
                <span className="question-category">Soal #{i + 1} · {q.category} · {q.topic}</span>
                <h3>{q.text}</h3>
                <p>
                  Jawaban Anda: <b>{userAns || "Tidak dijawab"}</b>{" "}
                  {q.answer && (
                    <span style={{ color: isCorrect ? "#15803d" : "#dc2626", fontWeight: 600 }}>
                      ({isCorrect ? "Benar" : `Salah · Kunci: ${q.answer}`})
                    </span>
                  )}
                </p>
                <p style={{ marginTop: "8px", whiteSpace: "pre-line" }}>{q.explanation}</p>
                {q.trick && (
                  <div className="tip-box">
                    <Sparkles size={16} />
                    <span><b>Catatan:</b> {q.trick}</span>
                  </div>
                )}
              </div>
            );
          })
        )}

        <Link className="btn btn-primary" to="/mulai">Coba sesi baru <ArrowRight size={16} /></Link>
      </main>
    </div>
  );
}

function AdminLogin() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const nav=useNavigate();
  async function login(e:any){e.preventDefault();setError(""); if(!email||!password){setError("Masukkan email dan password.");return;}
    const {supabase,isSupabaseConfigured}=await import("./lib/supabase");
    if(!isSupabaseConfigured||!supabase){setError("Supabase belum dikonfigurasi. Isi VITE_SUPABASE_URL dan VITE_SUPABASE_PUBLISHABLE_KEY terlebih dahulu.");return;}
    const {error}=await supabase.auth.signInWithPassword({email,password});
    if(error){setError(error.message);return;} nav("/admin/dashboard");
  }
  return <div className="login-page"><div className="login-card"><Brand/><div className="eyebrow">AREA ADMINISTRATOR</div><h1>Masuk ke dashboard</h1><p>Gunakan akun admin utama yang sudah dibuat di Supabase Auth.</p><form onSubmit={login}><label>Email admin</label><input className="text-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@email.com"/><label>Password</label><input className="text-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password"/>{error&&<div className="error-text">{error}</div>}<button className="btn btn-primary btn-wide">Masuk <ArrowRight size={16}/></button></form><Link to="/" className="back-link centered">Kembali ke website</Link></div></div>;
}
function AdminLayout({children}:any) {
  const [open,setOpen]=useState(false);
  const links=[["/admin/dashboard","Dashboard",<LayoutDashboard/>],["/admin/questions","Bank soal",<BookOpen/>],["/admin/pdf","Impor PDF",<UploadCloud/>],["/admin/participants","Peserta",<Users/>],["/admin/settings","Pengaturan",<Settings/>]];
  return <div className="admin-shell"><aside className={`admin-sidebar ${open?"open":""}`}><Brand/><div className="admin-label">MENU UTAMA</div>{links.map(([to,label,icon]:any)=><Link key={to} to={to} onClick={()=>setOpen(false)} className="admin-nav">{icon}{label}</Link>)}<div className="sidebar-bottom"><Link to="/" className="admin-nav"><LogOut/>Kembali ke website</Link></div></aside><main className="admin-main"><header className="admin-top"><button className="mobile-menu" onClick={()=>setOpen(!open)}><Menu/></button><span>Administrator / <b>Overview</b></span><span className="admin-avatar">A</span></header>{children}</main></div>;
}
function AdminDashboard() {
  const [pdfName,setPdfName]=useState("");
  return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">RINGKASAN PLATFORM</div><h1>Dashboard admin</h1><p>Pantau bank soal, peserta, dan aktivitas try out.</p></div><Link className="btn btn-primary" to="/admin/pdf"><UploadCloud size={16}/> Impor soal PDF</Link></div><div className="admin-stat-grid"><AdminStat label="Total bank soal" value="0" note="Belum ada soal diterbitkan" icon={<BookOpen/>}/><AdminStat label="Peserta terdaftar" value="0" note="Data akan tampil dari API" icon={<Users/>}/><AdminStat label="Sesi ujian" value="0" note="Belum ada sesi online" icon={<Clock3/>}/><AdminStat label="PDF diproses" value="0" note="Menunggu integrasi processor" icon={<FileText/>}/></div><div className="admin-panel"><div className="panel-heading"><div><h2>Mulai dengan mengimpor soal</h2><p>Unggah PDF, periksa hasil ekstraksi, lalu publikasikan ke bank soal.</p></div><span className="status-badge">Langkah pertama</span></div><div className="upload-drop"><UploadCloud size={32}/><h3>Area impor PDF</h3><p>Pilih file PDF sumber soal. Proses OCR dan ekstraksi gambar akan diaktifkan setelah backend tersambung.</p><Link to="/admin/pdf" className="btn btn-primary">Buka impor PDF</Link></div></div><div className="admin-panel"><div className="panel-heading"><div><h2>Aktivitas terbaru</h2><p>Aktivitas akan muncul setelah API dan database terhubung.</p></div></div><div className="empty-state"><div><Search/></div><b>Belum ada aktivitas</b><span>Data aktivitas akan ditampilkan di sini.</span></div></div></div></AdminLayout>;
}
function AdminStat({label,value,note,icon}:any){return <div className="admin-stat"><div className="stat-icon">{icon}</div><span>{label}</span><b>{value}</b><small>{note}</small></div>}
function AdminPage({title,desc}:any){return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">MANAJEMEN</div><h1>{title}</h1><p>{desc}</p></div></div><div className="admin-panel"><div className="empty-state"><div><FileText/></div><b>Modul belum tersambung</b><span>Halaman ini sudah disiapkan. Integrasikan endpoint Worker dan database untuk mengaktifkan datanya.</span></div></div></div></AdminLayout>}

function QuestionsAdmin() {
  const [questions, setQuestions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

  async function loadQuestions() {
    if (!apiUrl) return;
    setLoading(true);
    const { supabase } = await import("./lib/supabase");
    const { data: s } = (await supabase?.auth.getSession()) || { data: { session: null } };
    const token = s.session?.access_token;
    if (!token) { setLoading(false); return; }

    const res = await fetch(`${apiUrl}/api/v1/admin/questions`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setQuestions(json.data || []);
    }
    setLoading(false);
  }

  async function publishAll(id?: string) {
    const { supabase } = await import("./lib/supabase");
    const { data: s } = (await supabase?.auth.getSession()) || { data: { session: null } };
    const token = s.session?.access_token;
    if (!token) return;

    const res = await fetch(`${apiUrl}/api/v1/admin/questions/publish`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(id ? { id } : {}),
    });
    if (res.ok) {
      setMsg(id ? "Soal berhasil dipublikasikan!" : "Semua soal draf berhasil dipublikasikan!");
      loadQuestions();
    }
  }

  useEffect(() => { loadQuestions(); }, []);

  return (
    <AdminLayout>
      <div className="admin-content">
        <div className="admin-welcome">
          <div>
            <div className="eyebrow">BANK SOAL</div>
            <h1>Bank soal ({questions.length})</h1>
            <p>Periksa hasil ekstraksi PDF dan publikasikan agar muncul di ujian peserta.</p>
          </div>
          <button className="btn btn-primary" onClick={() => publishAll()} type="button">
            Publish Semua Draf
          </button>
        </div>

        {msg && <p style={{ color: "#15803d", fontWeight: 600, marginBottom: "12px" }}>{msg}</p>}

        <div className="admin-panel">
          {loading ? (
            <p>Memuat soal dari database...</p>
          ) : questions.length === 0 ? (
            <p>Belum ada soal. Pastikan proses Impor PDF sudah berstatus REVIEW (100%).</p>
          ) : (
            <div style={{ display: "grid", gap: "14px" }}>
              {questions.map((q, i) => (
                <div key={q.id} style={{ padding: "14px", border: "1px solid #e2e8f0", borderRadius: "10px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                    <span className="question-category">#{i + 1} · {q.category}</span>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <span className="status-badge">{q.status.toUpperCase()}</span>
                      {q.status !== "published" && (
                        <button className="btn btn-primary" style={{ padding: "4px 10px", fontSize: "12px" }} onClick={() => publishAll(q.id)}>
                          Publish
                        </button>
                      )}
                    </div>
                  </div>
                  <b>{q.question_text}</b>
                  <ul style={{ marginTop: "8px", paddingLeft: "18px", fontSize: "14px" }}>
                    {(q.question_options || [])
                      .sort((a: any, b: any) => a.sort_order - b.sort_order)
                      .map((o: any) => (
                        <li key={o.id} style={{ fontWeight: o.option_label === q.correct_option_label ? 700 : 400 }}>
                          {o.option_label}. {o.option_text} {o.option_label === q.correct_option_label ? "✓" : ""}
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}


function PdfAdmin() {
  const [file, setFile] = useState<File | null>(null);
  const [category, setCategory] = useState("TWK");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [items, setItems] = useState<any[]>([]);

  const apiUrl = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

  async function loadHistory() {
    if (!apiUrl) return;
    const { supabase } = await import("./lib/supabase");
    const { data: sessionData } = (await supabase?.auth.getSession()) || { data: { session: null } };
    const token = sessionData.session?.access_token;
    if (!token) return;

    const res = await fetch(`${apiUrl}/api/v1/admin/pdf`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json = await res.json();
      setItems(json.data || []);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    if (!file) {
      setErr("Pilih file PDF terlebih dahulu.");
      return;
    }
    if (!apiUrl) {
      setErr("VITE_API_URL belum dikonfigurasi.");
      return;
    }

    setLoading(true);
    try {
      const { supabase } = await import("./lib/supabase");
      const { data: sessionData } = (await supabase?.auth.getSession()) || { data: { session: null } };
      const token = sessionData.session?.access_token;
      if (!token) {
        setErr("Sesi admin habis. Silakan login ulang di /admin/login.");
        setLoading(false);
        return;
      }

      const fd = new FormData();
      fd.append("file", file);
      fd.append("category", category);

      const res = await fetch(`${apiUrl}/api/v1/admin/pdf`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const json = await res.json();
      if (!res.ok) {
        setErr(json?.error?.message || "Gagal mengunggah PDF.");
      } else {
        setMsg(json.message || "PDF berhasil diunggah dan sedang diproses.");
        setFile(null);
        await loadHistory();
      }
    } catch (error: any) {
      setErr(error?.message || "Gagal terhubung ke server API.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AdminLayout>
      <div className="admin-content">
        <div className="admin-welcome">
          <div>
            <div className="eyebrow">BANK SOAL</div>
            <h1>Impor PDF</h1>
            <p>Unggah sumber soal untuk diproses menjadi draft bank soal.</p>
          </div>
          <button className="btn btn-light" onClick={loadHistory} type="button">
            Segarkan status
          </button>
        </div>

        <div className="admin-panel">
          <form className="upload-drop" onSubmit={handleUpload}>
            <UploadCloud size={36} />
            <h3>Unggah PDF sumber soal</h3>
            <p>Pilih kategori utama dan file PDF. File akan disimpan ke R2 lalu diekstrak oleh PDF Processor.</p>

            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center", margin: "12px 0" }}>
            <select
  className="text-input"
  style={{ width: "auto" }}
  value={category}
  onChange={(e) => setCategory(e.target.value)}
>
  <option value="ALL">Gabungan (TWK + TIU + TKP)</option>
  <option value="TWK">Kategori: TWK</option>
  <option value="TIU">Kategori: TIU</option>
  <option value="TKP">Kategori: TKP</option>
</select>


              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>

            <button className="btn btn-primary" type="submit" disabled={!file || loading}>
              {loading ? "Mengunggah & memproses..." : "Upload & Proses PDF"}
            </button>

            {msg && <p style={{ color: "#15803d", fontWeight: 600, marginTop: "10px" }}>{msg}</p>}
            {err && <div className="error-text" style={{ marginTop: "10px" }}>{err}</div>}
          </form>
        </div>

        <div className="admin-panel">
          <h2>Riwayat Impor PDF</h2>
          {items.length === 0 ? (
            <p style={{ color: "#64748b", marginTop: "8px" }}>Belum ada file PDF yang diunggah.</p>
          ) : (
            <div style={{ marginTop: "12px", display: "grid", gap: "10px" }}>
              {items.map((item) => {
                const job = item.pdf_processing_jobs?.[0];
                return (
                  <div
                    key={item.id}
                    style={{
                      padding: "12px 16px",
                      border: "1px solid #e2e8f0",
                      borderRadius: "10px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div>
                      <b>{item.original_filename}</b>
                      <div style={{ fontSize: "13px", color: "#64748b" }}>
                        Key: {item.r2_key}
                      </div>
                      {job?.error_message && (
                        <div style={{ fontSize: "12px", color: "#dc2626", marginTop: "4px" }}>
                          Error: {job.error_message}
                        </div>
                      )}
                    </div>
                    <span className="status-badge">
                      {job ? `${job.status.toUpperCase()} (${job.progress}%)` : item.status}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}


function AdminGuard({children}: any){return <>{children}</>;}
export default function App(){
  return <Routes>
    <Route path="/" element={<Home/>}/>
    <Route path="/mulai" element={<Start/>}/>
    <Route path="/ujian/:sessionId" element={<Exam/>}/>
    <Route path="/hasil/:sessionId" element={<Result/>}/>
    <Route path="/admin/login" element={<AdminLogin/>}/>
    <Route path="/admin" element={<Navigate to="/admin/dashboard" replace/>}/>
    <Route path="/admin/dashboard" element={<AdminGuard><AdminDashboard/></AdminGuard>}/>
    <Route path="/admin/questions" element={<AdminGuard><QuestionsAdmin/></AdminGuard>}/>
    <Route path="/admin/pdf" element={<AdminGuard><PdfAdmin/></AdminGuard>}/>
    <Route path="/admin/participants" element={<AdminGuard><AdminPage title="Peserta" desc="Daftar peserta dan riwayat aktivitas."/></AdminGuard>}/>
    <Route path="/admin/settings" element={<AdminGuard><AdminPage title="Pengaturan ujian" desc="Atur kategori, jumlah soal, durasi, dan skema penilaian."/></AdminGuard>}/>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>;
}

