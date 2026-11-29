import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, Route, Routes, useNavigate, useParams, useLocation } from "react-router-dom";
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
  const [name,setName]=useState(getSavedName()); const [category,setCategory]=useState("all"); const [mode,setMode]=useState("practice"); const [count,setCount]=useState("30"); const [busy,setBusy]=useState(false); const [error,setError]=useState(""); const nav=useNavigate();
  async function start() {
    if(!name.trim()) return; setBusy(true);setError("");
    try { const api=import.meta.env.VITE_API_URL||"http://localhost:8787"; const r=await fetch(`${api}/api/v1/sessions`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({participant_name:name.trim(),exam_type:category,mode,question_count:Number(count)})}); const d=await r.json(); if(!r.ok) throw new Error(d.error?.message||"Tidak dapat membuat sesi ujian.");
      const s=d.data; localStorage.setItem("cpns_participant_name",name.trim()); localStorage.setItem("cpns_active_session",JSON.stringify({id:s.id,name:name.trim(),category,mode,count,token:s.recovery_token,expiresAt:s.expires_at,durationSeconds:s.duration_seconds}));
      window.alert(`SIMPAN TOKEN PEMULIHAN INI. Token hanya ditampilkan sekali.\n\n${s.recovery_token}\n\nSimpan di tempat aman untuk memulihkan sesi.`); nav(`/ujian/${s.id}`);
    } catch(e:any){setError(e.message||"Terjadi kesalahan");} finally{setBusy(false);}
  }
  return <div className="app-shell"><header className="simple-header"><Brand/><Link to="/" className="back-link"><ChevronLeft size={16}/> Kembali ke beranda</Link></header><main className="form-wrap"><div className="form-intro"><div className="eyebrow">MULAI PERJALANAN</div><h1>Siap untuk<br/><span>uji kemampuanmu?</span></h1><p>Lengkapi pengaturan berikut sebelum memulai sesi try out.</p></div><div className="setup-card"><div className="step-label">01 <span>IDENTITAS PESERTA</span></div><label className="field-label">Nama peserta</label><input className="text-input" placeholder="Masukkan nama lengkap" value={name} onChange={e=>setName(e.target.value)}/><p className="field-help">Simpan token pemulihan yang diberikan setelah sesi dibuat. <Link to="/pulihkan-sesi">Pulihkan sesi yang sudah ada</Link>.</p>
    <div className="step-label space-top">02 <span>PILIH KATEGORI UJIAN</span></div><div className="choice-grid">{[["all","Gabungan","TWK + TIU + TKP"],["TWK","TWK","Wawasan kebangsaan"],["TIU","TIU","Intelegensia umum"],["TKP","TKP","Karakteristik pribadi"]].map(([v,t,d])=><button key={v} className={`choice ${category===v?"selected":""}`} onClick={()=>setCategory(v)}><b>{t}</b><small>{d}</small></button>)}</div>
    <div className="step-label space-top">03 <span>MODE PENGERJAAN</span></div><div className="mode-grid"><button className={`mode-choice ${mode==="practice"?"selected":""}`} onClick={()=>setMode("practice")}><BookOpen/><b>Mode latihan</b><small>Tanpa batas waktu. Hasil dan pembahasan setelah selesai.</small></button><button className={`mode-choice ${mode==="simulation"?"selected":""}`} onClick={()=>setMode("simulation")}><Clock3/><b>Mode simulasi</b><small>Timer server dan pembahasan setelah selesai.</small></button></div>
    <div className="step-label space-top">04 <span>JUMLAH SOAL</span></div><select className="text-input" value={count} onChange={e=>setCount(e.target.value)}><option value="10">10 soal — pemanasan</option><option value="30">30 soal — latihan fokus</option><option value="60">60 soal — latihan intensif</option><option value="110">110 soal — simulasi panjang</option></select>{error&&<div className="error-text">{error}</div>}<button className="btn btn-primary btn-wide" disabled={!name.trim()||busy} onClick={start}>{busy?"Menyiapkan ujian...":"Mulai ujian"} <ArrowRight size={17}/></button><p className="demo-note">Sesi dibuat dan jawaban disimpan melalui server.</p>
  </div></main></div>;
}

function RecoverSession(){
 const [name,setName]=useState("");const [token,setToken]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);const nav=useNavigate();
 async function recover(e:any){e.preventDefault();setBusy(true);setError("");try{const api=import.meta.env.VITE_API_URL||"http://localhost:8787";const r=await fetch(`${api}/api/v1/sessions/recover`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({participant_name:name,recovery_token:token})});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Sesi tidak ditemukan");const s=d.data;localStorage.setItem("cpns_active_session",JSON.stringify({id:s.id,name:s.name,mode:s.mode,token:s.recovery_token,expiresAt:s.expires_at,durationSeconds:s.duration_seconds}));if(s.status==="submitted")nav(`/hasil/${s.id}`);else nav(`/ujian/${s.id}`);}catch(e:any){setError(e.message);}finally{setBusy(false);}}
 return <div className="login-page"><div className="login-card"><Brand/><div className="eyebrow">PEMULIHAN SESI</div><h1>Pulihkan ujian</h1><p>Masukkan nama peserta dan token pemulihan yang diberikan saat sesi dibuat.</p><form onSubmit={recover}><label>Nama peserta</label><input className="text-input" value={name} onChange={e=>setName(e.target.value)} required/><label>Token pemulihan</label><textarea className="text-input" rows={3} value={token} onChange={e=>setToken(e.target.value)} required/>{error&&<div className="error-text">{error}</div>}<button className="btn btn-primary btn-wide" disabled={busy}>{busy?"Memeriksa...":"Pulihkan sesi"}</button></form><Link to="/mulai" className="back-link centered">Kembali</Link></div></div>;
}

function Exam() {
  const {sessionId}=useParams(); const nav=useNavigate(); const [idx,setIdx]=useState(0); const [answers,setAnswers]=useState<Record<string,string>>({}); const [seconds,setSeconds]=useState(0); const [showSubmit,setShowSubmit]=useState(false); const [questions,setQuestions]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [saving,setSaving]=useState(false);
  const session=JSON.parse(localStorage.getItem("cpns_active_session")||"{}"); const api=import.meta.env.VITE_API_URL||"http://localhost:8787";
  async function request(path:string,method="GET",body?:any){return fetch(`${api}${path}`,{method,headers:{"Content-Type":"application/json","X-Participant-Token":session.token||""},body:body?JSON.stringify(body):undefined});}
  useEffect(()=>{let alive=true;(async()=>{try{const r=await request(`/api/v1/sessions/${sessionId}`);const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Sesi tidak ditemukan. Periksa token pemulihan.");if(!alive)return;setQuestions(d.data.questions||[]);setAnswers(Object.fromEntries((d.data.answers||[]).map((a:any)=>[a.question_id,a.selected_option_label])));if(d.data.expires_at)setSeconds(Math.max(0,Math.floor((new Date(d.data.expires_at).getTime()-Date.now())/1000)));}catch(e:any){if(alive)setError(e.message);}finally{if(alive)setLoading(false);}})();return()=>{alive=false;};},[sessionId]);
  useEffect(()=>{if(session.mode!=="simulation"||loading||error)return;const t=setInterval(()=>setSeconds(s=>Math.max(0,s-1)),1000);return()=>clearInterval(t);},[session.mode,loading,error]);
  const q=questions[idx]; const mm=String(Math.floor(seconds/60)).padStart(2,"0"), ss=String(seconds%60).padStart(2,"0");
  async function choose(questionId:string,label:string){setSaving(true);try{const r=await request(`/api/v1/sessions/${sessionId}/answers`,"PUT",{question_id:questionId,selected_option_label:label});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Jawaban gagal disimpan");setAnswers(a=>({...a,[questionId]:label}));}catch(e:any){setError(e.message);}finally{setSaving(false);}}
  async function submit(){try{const r=await request(`/api/v1/sessions/${sessionId}/submit`,"POST",{});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gagal menyelesaikan ujian");localStorage.setItem("cpns_last_result",JSON.stringify({session, result:d.data}));nav(`/hasil/${sessionId}`);}catch(e:any){setError(e.message);setShowSubmit(false);}}
  if(loading)return <div className="login-page"><div className="login-card">Memuat sesi ujian...</div></div>;
  if(error&&!questions.length)return <div className="login-page"><div className="login-card"><h2>Sesi tidak dapat dibuka</h2><p>{error}</p><Link to="/mulai" className="btn btn-primary">Mulai sesi baru</Link></div></div>;
  if(!q)return <div className="login-page"><div className="login-card">Tidak ada soal pada sesi ini.</div></div>;
  return <div className="exam-shell"><header className="exam-header"><Brand/><div className="exam-person"><span className="avatar">{(session.name||"P").slice(0,1).toUpperCase()}</span><span>{session.name||"Peserta"}</span></div></header><main className="exam-layout"><aside className="exam-side"><div className="exam-side-title">LEMBAR UJIAN</div><h3>{session.category==="all"?"Ujian Gabungan":session.category||"Try Out CPNS"}</h3><p>{session.mode==="simulation"?"Mode simulasi":"Mode latihan"}</p><div className="side-progress"><div><span>Terjawab</span><b>{Object.keys(answers).length}/{questions.length}</b></div><div className="progress"><i style={{width:`${Object.keys(answers).length/questions.length*100}%`}}/></div></div><div className="number-grid">{questions.map((item,i)=><button key={item.id} className={`${idx===i?"active":""} ${answers[item.id]?"answered":""}`} onClick={()=>setIdx(i)}>{i+1}</button>)}</div><div className="legend"><span><i className="legend-active"/> Aktif</span><span><i className="legend-done"/> Dijawab</span></div><button className="btn btn-outline btn-wide" onClick={()=>setShowSubmit(true)}>Selesaikan ujian</button></aside><section className="question-area"><div className="question-top"><span className="question-category">{q.category} <i/> {q.topic}</span>{session.mode==="simulation"?<span className="timer"><Clock3 size={16}/>{mm}:{ss}</span>:<span className="practice-pill"><BookOpen size={15}/> Mode latihan</span>}</div><div className="question-card"><div className="question-number">PERTANYAAN {idx+1} DARI {questions.length}</div><h2>{q.text}</h2>{q.media?.map((m:any)=><img key={m.id} className="question-image" src={`${api}/api/v1/media/${m.id}`} alt={m.alt_text||"Gambar soal"}/>)}<div className="answer-list">{q.options.map((o:any)=><button key={o.label} disabled={saving||seconds===0&&session.mode==="simulation"} onClick={()=>choose(q.id,o.label)} className={`answer-option ${answers[q.id]===o.label?"chosen":""}`}><span>{o.label}</span><p>{o.text}</p>{answers[q.id]===o.label&&<CheckCircle2 size={18}/>}</button>)}</div>{saving&&<small>Menyimpan jawaban...</small>}{error&&<div className="error-text">{error}</div>}</div><div className="question-footer"><button className="btn btn-light" disabled={idx===0} onClick={()=>setIdx(i=>i-1)}><ChevronLeft size={17}/> Sebelumnya</button><button className="btn btn-primary" onClick={()=>idx<questions.length-1?setIdx(i=>i+1):setShowSubmit(true)}>{idx===questions.length-1?"Periksa jawaban":"Soal berikutnya"} <ChevronRight size={17}/></button></div></section></main>
    {showSubmit&&<div className="modal-backdrop"><div className="confirm-modal"><button className="modal-close" onClick={()=>setShowSubmit(false)}><X/></button><div className="modal-icon"><Flag/></div><h2>Selesaikan ujian?</h2><p>Jawaban tersimpan di server. Setelah dikirim, sesi tidak dapat dilanjutkan.</p><div className="modal-actions"><button className="btn btn-light" onClick={()=>setShowSubmit(false)}>Kembali</button><button className="btn btn-primary" onClick={submit}>Ya, selesaikan</button></div></div></div>}
  </div>;
}

function Result() {
  const {sessionId}=useParams(); const [result,setResult]=useState<any>(JSON.parse(localStorage.getItem("cpns_last_result")||"{}").result||null); const [error,setError]=useState(""); const session=JSON.parse(localStorage.getItem("cpns_active_session")||"{}"); const api=import.meta.env.VITE_API_URL||"http://localhost:8787";
  useEffect(()=>{(async()=>{try{const r=await fetch(`${api}/api/v1/sessions/${sessionId}/result`,{headers:{"X-Participant-Token":session.token||""}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Hasil belum tersedia");setResult(d.data);}catch(e:any){setError(e.message);}})();},[sessionId]);
  const details=result?.result_json?.details||[];
  return <div className="app-shell"><header className="simple-header"><Brand/><Link to="/" className="back-link">Beranda</Link></header><main className="result-wrap"><div className="result-icon"><CheckCircle2 size={34}/></div><div className="eyebrow">SESI SELESAI</div><h1>Terima kasih telah<br/><span>menyelesaikan ujian.</span></h1>{error&&!result&&<p className="error-text">{error}</p>}{result&&<><p className="result-lead">Hasil dihitung oleh server dan tersimpan di database.</p><div className="result-card"><div><span>Nama peserta</span><b>{session.name||"Peserta"}</b></div><div><span>Total nilai</span><b>{result.total_score}</b></div><div><span>Terjawab</span><b>{result.correct_count+result.wrong_count+details.filter((d:any)=>d.category==="TKP"&&d.selected_option_label).length}/{details.length}</b></div></div><h2>Pembahasan soal</h2>{details.map((d:any,i:number)=><div className="review-card" key={d.question_id}><span className="question-category">{d.category} · Soal {i+1} · Skor {d.score}</span><h3>{d.question_text}</h3>{d.media?.map((m:any)=><img key={m.id} className="question-image" src={`${api}/api/v1/media/${m.id}`} alt={m.alt_text||"Gambar soal"}/>)}{d.options?.map((o:any)=><p key={o.option_label}><b>{o.option_label}.</b> {o.option_text} {o.option_label===d.correct_option_label?"✓":""}</p>)}<p>Jawaban Anda: <b>{d.selected_option_label||"Tidak dijawab"}</b></p>{d.correct_option_label&&<p>Kunci jawaban: <b>{d.correct_option_label}</b></p>}<p>{d.explanation||"Pembahasan belum tersedia."}</p>{d.tips&&<div className="tip-box"><Sparkles size={16}/><span><b>Trik:</b> {d.tips}</span></div>}</div>)}</>}{!result&&!error&&<p>Memuat hasil...</p>}<Link className="btn btn-primary" to="/mulai">Coba sesi baru <ArrowRight size={16}/></Link></main></div>;
}

function AdminLogin() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState(""); const [error,setError]=useState(""); const nav=useNavigate();

async function login(e: any) {
  e.preventDefault();
  setError("");

  if (!email || !password) {
    setError("Masukkan email dan password.");
    return;
  }

  try {
    const {
      supabase,
      isSupabaseConfigured
    } = await import("./lib/supabase");

    if (!isSupabaseConfigured || !supabase) {
      throw new Error("Konfigurasi Supabase belum lengkap.");
    }

    const { data, error } =
      await supabase.auth.signInWithPassword({
        email: email.trim(),
        password
      });

    if (error) {
      throw new Error(error.message);
    }

    const accessToken = data.session?.access_token;

    if (!accessToken) {
      throw new Error(
        "Login berhasil tetapi access token tidak ditemukan."
      );
    }

    const api =
      import.meta.env.VITE_API_URL ||
      "http://localhost:8787";

    console.info("Memeriksa akses administrator:", {
      api,
      hasAuthorization: Boolean(accessToken)
    });

    const check = await fetch(
      `${api}/api/v1/admin/me`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: "application/json"
        },
        cache: "no-store"
      }
    );

    const response = await check.json();

    if (!check.ok) {
      if (check.status === 403) {
        throw new Error(
          "Akun belum terdaftar sebagai administrator. Periksa admin_profiles."
        );
      }

      if (check.status === 401) {
        throw new Error(
          "Worker tidak menerima atau tidak dapat memvalidasi token. HTTP 401."
        );
      }

      throw new Error(
        response.error?.message ||
        `Pemeriksaan admin gagal: HTTP ${check.status}`
      );
    }

    nav("/admin/dashboard", { replace: true });

  } catch (err: any) {
    setError(err.message || "Terjadi kesalahan saat login.");
  }
}

  return <div className="login-page"><div className="login-card"><Brand/><div className="eyebrow">AREA ADMINISTRATOR</div><h1>Masuk ke dashboard</h1><p>Gunakan akun admin utama yang sudah dibuat di Supabase Auth.</p><form onSubmit={login}><label>Email admin</label><input className="text-input" type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="admin@email.com"/><label>Password</label><input className="text-input" type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Password"/>{error&&<div className="error-text">{error}</div>}<button className="btn btn-primary btn-wide">Masuk <ArrowRight size={16}/></button></form><Link to="/" className="back-link centered">Kembali ke website</Link></div></div>;
}
function AdminLayout({children}:any) {
  const [open,setOpen]=useState(false); const nav=useNavigate();
  async function logout(){ const {supabase}=await import("./lib/supabase"); if(supabase) await supabase.auth.signOut(); nav("/admin/login",{replace:true}); }
  const links=[["/admin/dashboard","Dashboard",<LayoutDashboard/>],["/admin/questions","Bank soal",<BookOpen/>],["/admin/pdf","Impor PDF",<UploadCloud/>],["/admin/participants","Peserta",<Users/>],["/admin/settings","Pengaturan",<Settings/>]];
  return <div className="admin-shell"><aside className={`admin-sidebar ${open?"open":""}`}><Brand/><div className="admin-label">MENU UTAMA</div>{links.map(([to,label,icon]:any)=><Link key={to} to={to} onClick={()=>setOpen(false)} className="admin-nav">{icon}{label}</Link>)}<div className="sidebar-bottom"><button type="button" className="admin-nav" onClick={logout}><LogOut/>Keluar dari admin</button><Link to="/" className="admin-nav">Kembali ke website</Link></div></aside><main className="admin-main"><header className="admin-top"><button className="mobile-menu" onClick={()=>setOpen(!open)}><Menu/></button><span>Administrator / <b>Overview</b></span><span className="admin-avatar">A</span></header>{children}</main></div>;
}
function AdminDashboard() {
  const [pdfName,setPdfName]=useState("");
  return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">RINGKASAN PLATFORM</div><h1>Dashboard admin</h1><p>Pantau bank soal, peserta, dan aktivitas try out.</p></div><Link className="btn btn-primary" to="/admin/pdf"><UploadCloud size={16}/> Impor soal PDF</Link></div><div className="admin-stat-grid"><AdminStat label="Total bank soal" value="0" note="Belum ada soal diterbitkan" icon={<BookOpen/>}/><AdminStat label="Peserta terdaftar" value="0" note="Data akan tampil dari API" icon={<Users/>}/><AdminStat label="Sesi ujian" value="0" note="Belum ada sesi online" icon={<Clock3/>}/><AdminStat label="PDF diproses" value="0" note="Menunggu integrasi processor" icon={<FileText/>}/></div><div className="admin-panel"><div className="panel-heading"><div><h2>Mulai dengan mengimpor soal</h2><p>Unggah PDF, periksa hasil ekstraksi, lalu publikasikan ke bank soal.</p></div><span className="status-badge">Langkah pertama</span></div><div className="upload-drop"><UploadCloud size={32}/><h3>Area impor PDF</h3><p>Pilih file PDF sumber soal. Proses OCR dan ekstraksi gambar akan diaktifkan setelah backend tersambung.</p><Link to="/admin/pdf" className="btn btn-primary">Buka impor PDF</Link></div></div><div className="admin-panel"><div className="panel-heading"><div><h2>Aktivitas terbaru</h2><p>Aktivitas akan muncul setelah API dan database terhubung.</p></div></div><div className="empty-state"><div><Search/></div><b>Belum ada aktivitas</b><span>Data aktivitas akan ditampilkan di sini.</span></div></div></div></AdminLayout>;
}
function AdminStat({label,value,note,icon}:any){return <div className="admin-stat"><div className="stat-icon">{icon}</div><span>{label}</span><b>{value}</b><small>{note}</small></div>}

function AdminQuestions(){
 const [items,setItems]=useState<any[]>([]); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [category,setCategory]=useState("TWK"); const [question,setQuestion]=useState(""); const [topic,setTopic]=useState(""); const [options,setOptions]=useState(["","","","",""]); const [scores,setScores]=useState([3,3,3,3,3]); const [explanation,setExplanation]=useState(""); const [tips,setTips]=useState(""); const [imageFile,setImageFile]=useState<File|null>(null); const [imagePreview,setImagePreview]=useState(""); const [answer,setAnswer]=useState("A"); const [bulkText,setBulkText]=useState(""); const [bulkParsed,setBulkParsed]=useState<any[]>([]); const [bulkErrors,setBulkErrors]=useState<string[]>([]); const [bulkMsg,setBulkMsg]=useState(""); const [bulkBusy,setBulkBusy]=useState(false); const api=import.meta.env.VITE_API_URL||"http://localhost:8787";
 async function auth(){const {supabase}=await import("./lib/supabase");const {data}=await supabase!.auth.getSession();return data.session?.access_token||"";}
 async function load(){setLoading(true);try{const t=await auth();const r=await fetch(`${api}/api/v1/admin/questions`,{headers:{Authorization:`Bearer ${t}`}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gagal memuat soal");setItems(d.data||[]);}catch(e:any){setError(e.message);}finally{setLoading(false);}}
 useEffect(()=>{load();},[]);
 async function create(e:any){e.preventDefault();setError("");try{const t=await auth();const body={category,topic,question_text:question,explanation:explanation.trim()||null,tips:tips.trim()||null,correct_option_label:category==="TKP"?null:answer,options:options.map((x,i)=>({x,i})).filter(v=>v.x.trim()).map(v=>({option_label:String.fromCharCode(65+v.i),option_text:v.x,score:category==="TKP"?scores[v.i]:null}))};const r=await fetch(`${api}/api/v1/admin/questions`,{method:"POST",headers:{Authorization:`Bearer ${t}`,"Content-Type":"application/json"},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gagal menyimpan soal");if(imageFile&&d.data?.id){const form=new FormData();form.append("file",imageFile);const mr=await fetch(`${api}/api/v1/admin/questions/${d.data.id}/media`,{method:"POST",headers:{Authorization:`Bearer ${t}`},body:form});const md=await mr.json();if(!mr.ok)throw new Error(`Soal tersimpan sebagai draft, tetapi gambar gagal diunggah: ${md.error?.message||"upload gagal"}`);}setQuestion("");setTopic("");setExplanation("");setTips("");setImageFile(null);setImagePreview("");setOptions(["","","","",""]);setScores([3,3,3,3,3]);await load();}catch(e:any){setError(e.message);}}
 function parseBulkText(text:string){const blocks=text.split(/^###\s+/m).map(s=>s.trim()).filter(Boolean);const out:any[]=[];const errors:string[]=[];blocks.forEach((b,idx)=>{const lines=b.split(/\r?\n/);const head=(lines[0]||"").replace(/\*\*/g,"");const m=head.match(/(TWK|TIU|TKP)\s*\/\s*(.+)$/i);const cat=m?m[1].toUpperCase():"TWK";const topic=m?m[2].trim():"";let qtext="";const opts:Record<string,string>={};let key="";const scores:Record<string,number>={};let expl="";let tip="";let mode="";for(const raw of lines.slice(1)){const line=raw.replace(/\*\*/g,"").trim();if(!line)continue;const pm=line.match(/^Pertanyaan:\s*(.*)$/i);if(pm){qtext=pm[1];mode="q";continue;}const om=line.match(/^([A-E])[.)]\s+(.*)$/);if(om){opts[om[1]]=om[2];mode="o";continue;}const km=line.match(/^Kunci:\s*([A-E])/i);if(km){key=km[1].toUpperCase();mode="";continue;}const sm=line.match(/^Skor:\s*(.*)$/i);if(sm){for(const part of sm[1].split(/\s+/)){const kv=part.match(/^([A-E])\s*=\s*([1-5])$/i);if(kv)scores[kv[1].toUpperCase()]=Number(kv[2]);}mode="";continue;}const em=line.match(/^Pembahasan:\s*(.*)$/i);if(em){expl=em[1];mode="e";continue;}const tm=line.match(/^Trik:\s*(.*)$/i);if(tm){tip=tm[1];mode="t";continue;}if(/^Deskripsi Gambar:/i.test(line)){mode="";continue;}if(mode==="q")qtext+=" "+line;else if(mode==="e")expl+=" "+line;else if(mode==="t")tip+=" "+line;}const labels=["A","B","C","D","E"].filter(l=>opts[l]);if(!qtext||labels.length<2){errors.push(`Blok ${idx+1} (${head.slice(0,40)}): pertanyaan/pilihan tidak lengkap`);return;}if(cat!=="TKP"&&!key){errors.push(`Blok ${idx+1}: kunci belum ada`);return;}if(cat==="TKP"&&labels.some(l=>!scores[l])){errors.push(`Blok ${idx+1}: skor TKP belum lengkap`);return;}out.push({category:cat,topic,question_text:qtext,explanation:expl||null,tips:tip||null,correct_option_label:cat==="TKP"?null:key,options:labels.map(l=>({option_label:l,option_text:opts[l],score:cat==="TKP"?scores[l]:null}))});});return{out,errors};}
 function parseBulkAny(text:string){const trimmed=text.trim();if(trimmed.startsWith("[")){try{const arr=JSON.parse(trimmed);const out:any[]=[];const errors:string[]=[];arr.forEach((q:any,i:number)=>{const cat=String(q.category||"TWK").toUpperCase();const rawOpts=q.options||[];const options=rawOpts.map((o:any,j:number)=>typeof o==="string"?{option_label:String.fromCharCode(65+j),option_text:o,score:cat==="TKP"?3:null}:{option_label:String(o.option_label||o.label||String.fromCharCode(65+j)).toUpperCase(),option_text:String(o.option_text||o.text||""),score:o.score!=null?Number(o.score):(cat==="TKP"?3:null)});const qtext=String(q.question_text||q.question||"");if(!qtext||options.length<2){errors.push(`Item ${i+1}: pertanyaan/pilihan tidak lengkap`);return;}out.push({category:cat,topic:q.topic||"",question_text:qtext,explanation:q.explanation||null,tips:q.tips||q.trik||null,correct_option_label:cat==="TKP"?null:String(q.correct_option_label||q.answer||q.key||"A").toUpperCase(),options});});return{out,errors};}catch(e:any){return{out:[],errors:["JSON tidak valid: "+e.message]};}}return parseBulkText(text);}
 async function extractPdfText(file:File){const pdfjs:any=await import("pdfjs-dist");const workerUrl=(await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;const buf=await file.arrayBuffer();const doc=await pdfjs.getDocument({data:buf}).promise;let text="";for(let pg=1;pg<=doc.numPages;pg++){const page=await doc.getPage(pg);const tc=await page.getTextContent();let lastY:any=null;for(const item of tc.items){if(lastY!==null&&item.transform[5]!==lastY)text+="\n";text+=item.str+" ";lastY=item.transform[5];}text+="\n";}return text;}
 async function handleBulkFile(f:File|null){if(!f)return;setBulkMsg("Membaca berkas...");setBulkParsed([]);setBulkErrors([]);try{let text="";if(f.name.toLowerCase().endsWith(".pdf"))text=await extractPdfText(f);else text=await f.text();setBulkText(text);const r=parseBulkAny(text);setBulkParsed(r.out);setBulkErrors(r.errors);setBulkMsg(`${r.out.length} soal terbaca, ${r.errors.length} blok bermasalah.`);}catch(e:any){setBulkMsg("Gagal membaca berkas: "+e.message);}}
 function readBulkText(){const r=parseBulkAny(bulkText);setBulkParsed(r.out);setBulkErrors(r.errors);setBulkMsg(`${r.out.length} soal terbaca, ${r.errors.length} blok bermasalah.`);}
 async function importBulk(){if(!bulkParsed.length||bulkBusy)return;setBulkBusy(true);let ok=0;const fails:string[]=[];try{const t=await auth();for(let i=0;i<bulkParsed.length;i++){try{const r=await fetch(`${api}/api/v1/admin/questions`,{method:"POST",headers:{Authorization:`Bearer ${t}`,"Content-Type":"application/json"},body:JSON.stringify(bulkParsed[i])});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"gagal");ok++;}catch(e:any){fails.push(`Soal ${i+1}: ${e.message}`);}setBulkMsg(`Mengimpor... ${ok}/${bulkParsed.length}`);}}finally{setBulkBusy(false);}setBulkMsg(`Impor selesai: ${ok} berhasil, ${fails.length} gagal.`);setBulkErrors(fails);await load();}
 async function uploadMedia(id:string,file:File){try{const t=await auth();const form=new FormData();form.append("file",file);const r=await fetch(`${api}/api/v1/admin/questions/${id}/media`,{method:"POST",headers:{Authorization:`Bearer ${t}`},body:form});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gagal mengunggah gambar");await load();}catch(e:any){setError(e.message);}}
 async function publish(id:string){try{const t=await auth();const r=await fetch(`${api}/api/v1/admin/questions/${id}/publish`,{method:"PATCH",headers:{Authorization:`Bearer ${t}`}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Tidak dapat menerbitkan soal");await load();}catch(e:any){setError(e.message);}}
 return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">MANAJEMEN</div><h1>Bank soal</h1><p>Kelola soal TWK, TIU, dan TKP. Soal baru tersimpan sebagai draft.</p></div></div><div className="admin-panel"><h2>Tambah soal manual</h2><form onSubmit={create}><label className="field-label">Kategori</label><select className="text-input" value={category} onChange={e=>setCategory(e.target.value)}><option>TWK</option><option>TIU</option><option>TKP</option></select><label className="field-label">Topik</label><input className="text-input" value={topic} onChange={e=>setTopic(e.target.value)} placeholder="Contoh: Pancasila / Numerik"/><label className="field-label">Pertanyaan</label><textarea className="text-input" rows={4} value={question} onChange={e=>setQuestion(e.target.value)} required/><label className="field-label">Gambar soal (opsional, untuk figural)</label><input className="text-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{const f=e.target.files?.[0]||null;setImageFile(f);setImagePreview(f?URL.createObjectURL(f):"");}}/>{imagePreview&&<img className="question-image" src={imagePreview} alt="Pratinjau gambar soal"/>}<label className="field-label">Pembahasan</label><textarea className="text-input" rows={3} value={explanation} onChange={e=>setExplanation(e.target.value)} placeholder="Penjelasan jawaban yang benar"/><label className="field-label">Trik cepat (opsional)</label><textarea className="text-input" rows={2} value={tips} onChange={e=>setTips(e.target.value)} placeholder="Trik cepat menjawab soal ini"/><label className="field-label">Pilihan jawaban (A-E)</label>{options.map((v,i)=><div key={i}><input className="text-input" value={v} onChange={e=>setOptions(old=>old.map((x,j)=>j===i?e.target.value:x))} placeholder={`Pilihan ${String.fromCharCode(65+i)}`}/>{category==="TKP"&&<select className="text-input" value={scores[i]} onChange={e=>setScores(old=>old.map((x,j)=>j===i?Number(e.target.value):x))}><option value={1}>Skor 1</option><option value={2}>Skor 2</option><option value={3}>Skor 3</option><option value={4}>Skor 4</option><option value={5}>Skor 5</option></select>}</div>)}{category!=="TKP"&&<><label className="field-label">Kunci jawaban</label><select className="text-input" value={answer} onChange={e=>setAnswer(e.target.value)}>{options.map((_,i)=><option key={i} value={String.fromCharCode(65+i)}>{String.fromCharCode(65+i)}</option>)}</select></>}<button className="btn btn-primary" type="submit">Simpan sebagai draft</button></form></div><div className="admin-panel"><h2>Impor banyak soal</h2><p>Unggah berkas .txt, .md, .json, atau .pdf, atau tempel teks langsung. Format teks per soal: baris "### Soal N — TWK/TIU/TKP / Topik", lalu "Pertanyaan:", pilihan "A." sampai "E.", "Kunci:" (TWK/TIU) atau "Skor: A=.. B=.. C=.. D=.. E=.." (TKP), "Pembahasan:", dan "Trik:" (opsional). PDF dibaca teksnya di browser; PDF hasil scan tidak terbaca.</p><label className="field-label">Berkas soal</label><input className="text-input" type="file" accept=".txt,.md,.json,.pdf" onChange={e=>handleBulkFile(e.target.files?.[0]||null)}/><label className="field-label">Atau tempel teks soal</label><textarea className="text-input" rows={6} value={bulkText} onChange={e=>setBulkText(e.target.value)} placeholder="Tempel teks soal dengan format di atas"/><button className="btn btn-light" type="button" onClick={readBulkText}>Baca teks</button>{bulkMsg&&<p role="status">{bulkMsg}</p>}{bulkErrors.length>0&&<div>{bulkErrors.slice(0,10).map((er,i)=><p className="error-text" key={i}>{er}</p>)}</div>}{bulkParsed.length>0&&<><p>Pratinjau {bulkParsed.length} soal:</p>{bulkParsed.slice(0,5).map((q:any,i:number)=><div className="review-card" key={i}><span className="question-category">{q.category} · {q.topic||"Tanpa topik"}</span><h3>{q.question_text}</h3><p>{q.options.length} pilihan{q.correct_option_label?` · Kunci ${q.correct_option_label}`:""}{q.tips?" · ada trik":""}</p></div>)}<button className="btn btn-primary" type="button" disabled={bulkBusy} onClick={importBulk}>{bulkBusy?"Mengimpor...":`Impor ${bulkParsed.length} soal sebagai draft`}</button></>}</div><div className="admin-panel"><div className="panel-heading"><div><h2>Daftar soal</h2><p>{items.length} soal ditemukan</p></div><button className="btn btn-light" onClick={load}>Muat ulang</button></div>{error&&<p className="error-text">{error}</p>}{loading?<p>Memuat...</p>:items.length?items.map(q=><div className="review-card" key={q.id}><span className="question-category">{q.category} · {q.status}</span><h3>{q.question_text}</h3><p>{q.topic||"Tanpa topik"} · {q.question_options?.length||0} pilihan</p>{q.question_media?.map((m:any)=><img key={m.id} className="question-image" src={`${api}/api/v1/media/${m.id}`} alt={m.alt_text||"Gambar soal"}/>)}{q.status!=="published"&&<button className="btn btn-primary" onClick={()=>publish(q.id)}>Terbitkan</button>}<label className="field-label">Tambah gambar soal</label><input className="text-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{const f=e.target.files?.[0];if(f)uploadMedia(q.id,f);}}/></div>):<div className="empty-state"><div><BookOpen/></div><b>Belum ada soal</b><span>Tambahkan soal manual atau impor dari PDF.</span></div>}</div></div></AdminLayout>
}

function AdminPage({title,desc}:any){return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">MANAJEMEN</div><h1>{title}</h1><p>{desc}</p></div></div><div className="admin-panel"><div className="empty-state"><div><FileText/></div><b>Modul belum tersambung</b><span>Halaman ini sudah disiapkan. Integrasikan endpoint Worker dan database untuk mengaktifkan datanya.</span></div></div></div></AdminLayout>}
function PdfAdmin(){
  const [file,setFile]=useState<File|null>(null); const [busy,setBusy]=useState(false); const [message,setMessage]=useState(""); const [jobs,setJobs]=useState<any[]>([]); const [review,setReview]=useState<Record<string,any[]>>({});
  const api=import.meta.env.VITE_API_URL||"http://localhost:8787";
  async function token(){const {supabase}=await import("./lib/supabase"); const {data}=await supabase!.auth.getSession(); return data.session?.access_token||"";}
  async function refresh(){try{const t=await token();const r=await fetch(`${api}/api/v1/admin/pdf/jobs`,{headers:{Authorization:`Bearer ${t}`}});if(r.ok){const d=await r.json();setJobs(d.data||[]);}}catch{}}
  useEffect(()=>{refresh();},[]);
  async function inspect(sourceId:string){try{const t=await token();const r=await fetch(`${api}/api/v1/admin/pdf/jobs/${sourceId}/questions`,{headers:{Authorization:`Bearer ${t}`}});const d=await r.json();if(!r.ok)throw new Error("Gagal memuat hasil ekstraksi");setReview(old=>({...old,[sourceId]:d.data||[]}));}catch(e:any){setMessage(e.message);}}
  async function publishQuestion(id:string){try{const t=await token();const r=await fetch(`${api}/api/v1/admin/questions/${id}/publish`,{method:"PATCH",headers:{Authorization:`Bearer ${t}`}});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"Gagal menerbitkan");setMessage("Soal berhasil diterbitkan.");}catch(e:any){setMessage(e.message);}}
  async function upload(){if(!file)return;setBusy(true);setMessage("");try{const t=await token();const form=new FormData();form.append("file",file);const r=await fetch(`${api}/api/v1/admin/pdf`,{method:"POST",headers:{Authorization:`Bearer ${t}`},body:form});const d=await r.json();if(!r.ok)throw new Error(d.error?.message||d.error?.details||"Upload gagal");setMessage("PDF berhasil diunggah dan masuk antrean pemrosesan.");setFile(null);await refresh();}catch(e:any){setMessage(e.message||"Terjadi kesalahan");}finally{setBusy(false);}}
  return <AdminLayout><div className="admin-content"><div className="admin-welcome"><div><div className="eyebrow">BANK SOAL</div><h1>Impor PDF</h1><p>Unggah PDF untuk diekstrak menjadi draft bank soal. Semua hasil wajib diperiksa sebelum diterbitkan.</p></div></div><div className="admin-panel"><div className="upload-drop"><UploadCloud size={36}/><h3>Unggah PDF sumber soal</h3><p>PDF maksimal 50 MB. PDF teks akan diekstrak langsung; PDF scan akan dicoba menggunakan OCR Bahasa Indonesia dan Inggris.</p><input type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<p>{file.name} · {(file.size/1024/1024).toFixed(2)} MB</p>}<button className="btn btn-primary" disabled={!file||busy} onClick={upload}>{busy?"Mengunggah...":"Unggah dan proses PDF"}</button>{message&&<p role="status">{message}</p>}</div></div><div className="admin-panel"><div className="panel-heading"><div><h2>Riwayat pemrosesan</h2><p>Status antrean dan jumlah halaman/soal akan tampil di sini.</p></div><button className="btn btn-light" onClick={refresh}>Muat ulang</button></div>{jobs.length?jobs.map(j=><div className="review-card" key={j.id}><b>{j.pdf_sources?.original_filename||j.pdf_source_id}</b><p>Status: {j.status} · Progres: {j.progress}%</p>{j.error_message&&<p>{j.error_message}</p>}<button className="btn btn-light" onClick={()=>inspect(j.pdf_source_id)}>Lihat hasil ekstraksi</button>{review[j.pdf_source_id]?.map(q=><div className="review-card" key={q.id}><span className="question-category">Halaman {q.source_page} · {q.category} · {q.status}</span><h3>{q.question_text}</h3><p>{q.question_options?.map((o:any)=>`${o.option_label}. ${o.option_text}`).join(" | ")}</p><p>Kunci: {q.correct_option_label||"Belum terdeteksi"}</p><p>{q.explanation||"Pembahasan perlu diisi saat review."}</p><button className="btn btn-primary" onClick={()=>publishQuestion(q.id)}>Terbitkan soal</button></div>)}</div>):<div className="empty-state"><div><FileText/></div><b>Belum ada PDF</b><span>Unggah PDF pertama untuk memulai.</span></div>}</div><div className="admin-panel"><h2>Alur review</h2><div className="review-steps"><span>1. Upload PDF</span><ArrowRight/><span>2. Ekstraksi teks & gambar</span><ArrowRight/><span>3. Review admin</span><ArrowRight/><span>4. Publish</span></div></div></div></AdminLayout>
}
function AdminGuard({children}: any){
  const [state,setState]=useState<"loading"|"ok"|"denied">("loading"); const location=useLocation();
  useEffect(()=>{let alive=true;(async()=>{const {supabase}=await import("./lib/supabase");if(!supabase){if(alive)setState("denied");return;}const {data}=await supabase.auth.getSession();if(!data.session){if(alive)setState("denied");return;}const api=import.meta.env.VITE_API_URL||"http://localhost:8787";try{const r=await fetch(`${api}/api/v1/admin/me`,{headers:{Authorization:`Bearer ${data.session.access_token}`}});if(alive)setState(r.ok?"ok":"denied");}catch{if(alive)setState("denied");}})();return()=>{alive=false;};},[location.pathname]);
  if(state==="loading")return <div className="login-page"><div className="login-card">Memeriksa sesi administrator...</div></div>;
  if(state==="denied")return <Navigate to="/admin/login" replace state={{from:location.pathname}}/>;
  return <>{children}</>;
}
export default function App(){
  return <Routes><Route path="/" element={<Home/>}/><Route path="/mulai" element={<Start/>}/><Route path="/pulihkan-sesi" element={<RecoverSession/>}/><Route path="/ujian/:sessionId" element={<Exam/>}/><Route path="/hasil/:sessionId" element={<Result/>}/><Route path="/admin/login" element={<AdminLogin/>}/><Route path="/admin" element={<Navigate to="/admin/dashboard" replace/>}/>
  <Route path="/admin/dashboard" element={<AdminGuard><AdminDashboard/></AdminGuard>}/><Route path="/admin/questions" element={<AdminGuard><AdminQuestions/></AdminGuard>}/><Route path="/admin/pdf" element={<AdminGuard><PdfAdmin/></AdminGuard>}/><Route path="/admin/participants" element={<AdminGuard><AdminPage title="Peserta" desc="Daftar peserta dan riwayat aktivitas."/ ></AdminGuard>}/><Route path="/admin/settings" element={<AdminGuard><AdminPage title="Pengaturan ujian" desc="Atur kategori, jumlah soal, durasi, dan skema penilaian."/ ></AdminGuard>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>;
}
