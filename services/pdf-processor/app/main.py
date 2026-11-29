from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
from typing import Optional
import os, re, io, uuid, hashlib
from datetime import datetime, timezone
import fitz
import pytesseract
from PIL import Image
import boto3
import httpx

app = FastAPI(title="ruangCPNS PDF Processor", version="1.0.0")
SECRET = os.getenv("PDF_PROCESSOR_SECRET", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_KEY = os.getenv("SUPABASE_SECRET_KEY", "")
R2_ACCOUNT_ID = os.getenv("R2_ACCOUNT_ID", "")
R2_ACCESS_KEY_ID = os.getenv("R2_ACCESS_KEY_ID", "")
R2_SECRET_ACCESS_KEY = os.getenv("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET = os.getenv("R2_BUCKET", "cpns-tryout-storage")
R2_ENDPOINT = f"https://{R2_ACCOUNT_ID}.r2.cloudflarestorage.com" if R2_ACCOUNT_ID else ""

class ProcessJob(BaseModel):
    job_id: str
    pdf_source_id: str
    r2_key: str

@app.get("/health")
def health():
    return {"ok": True, "service": "ruangcpns-pdf-processor", "configured": bool(SECRET and SUPABASE_URL and SUPABASE_KEY and R2_ENDPOINT)}

def sb_headers(prefer: Optional[str] = None):
    h = {"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Content-Type": "application/json"}
    if prefer: h["Prefer"] = prefer
    return h

def update_job(job_id: str, **fields):
    with httpx.Client(timeout=30) as client:
        r = client.patch(f"{SUPABASE_URL}/rest/v1/pdf_processing_jobs?id=eq.{job_id}", headers=sb_headers(), json=fields)
        r.raise_for_status()

def r2_client():
    if not all([R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY]):
        raise RuntimeError("Konfigurasi R2 belum lengkap")
    return boto3.client("s3", endpoint_url=R2_ENDPOINT, aws_access_key_id=R2_ACCESS_KEY_ID, aws_secret_access_key=R2_SECRET_ACCESS_KEY, region_name="auto")

def extract_page_text(page):
    text = page.get_text("text") or ""
    if len(re.sub(r"\s+", "", text)) < 35:
        pix = page.get_pixmap(matrix=fitz.Matrix(2, 2), alpha=False)
        image = Image.open(io.BytesIO(pix.tobytes("png")))
        try: ocr = pytesseract.image_to_string(image, lang=os.getenv("OCR_LANG", "ind+eng"))
        except Exception: ocr = pytesseract.image_to_string(image, lang="eng")
        if len(ocr.strip()) > len(text.strip()): text = ocr
    return text

def split_questions(text):
    # Segmentasi heuristik untuk dokumen bernomor. Hasil tetap draft untuk verifikasi admin.
    matches = list(re.finditer(r"(?m)^\s*(\d{1,3})[.)]\s+", text))
    blocks = []
    if not matches:
        chunks = [x.strip() for x in re.split(r"\n\s*\n", text) if len(x.strip()) > 80]
        return chunks[:100]
    for i, m in enumerate(matches):
        start = m.start(); end = matches[i+1].start() if i+1 < len(matches) else len(text)
        block = text[start:end].strip()
        if len(block) > 25: blocks.append(block)
    return blocks[:200]

def parse_block(block):
    lines = [re.sub(r"\s+", " ", x).strip() for x in block.splitlines() if x.strip()]
    joined = "\n".join(lines)
    opt_matches = list(re.finditer(r"(?m)^\s*([A-E])[.)]\s*(.+?)\s*$", joined))
    options, question_text = [], joined
    if opt_matches:
        first = opt_matches[0].start(); question_text = joined[:first].strip()
        for i, m in enumerate(opt_matches):
            end = opt_matches[i+1].start() if i+1 < len(opt_matches) else len(joined)
            val = joined[m.end():end].strip()
            score_match = re.search(r"(?:\(\s*([1-5])\s*\)|skor\s*[:=]?\s*([1-5])\b)", val, re.I)
            score = int(next(g for g in score_match.groups() if g)) if score_match else None
            clean_val = re.sub(r"(?:\(\s*[1-5]\s*\)|skor\s*[:=]?\s*[1-5]\b)", "", val, flags=re.I).strip()
            options.append({"option_label": m.group(1), "option_text": re.sub(r"\s+", " ", clean_val), "score": score})
    question_text = re.sub(r"^\s*\d{1,3}[.)]\s*", "", question_text).strip()
    key_match = re.search(r"(?:kunci\s*jawaban|jawaban\s*benar|answer\s*key)\s*[:=]?\s*([A-E])\b", joined, re.I)
    exp_match = re.search(r"(?:pembahasan|penjelasan)\s*[:.]?\s*(.+)$", joined, re.I | re.S)
    explanation = exp_match.group(1).strip() if exp_match else None
    tips_match = re.search(r"(?:tips|trik|strategi)\s*[:.]?\s*(.+)$", joined, re.I | re.S)
    tips = tips_match.group(1).strip() if tips_match else None
    if re.search(r"\b(TKP|pelayanan publik|integritas|profesionalisme)\b", joined, re.I): category = "TKP"
    elif re.search(r"\b(TIU|deret|analogi|silogisme|penalaran|figural|numerik)\b", joined, re.I): category = "TIU"
    else: category = "TWK"
    # Bersihkan blok penjelasan dari teks soal jika tertangkap bersama.
    question_text = re.split(r"(?:pembahasan|penjelasan)\s*[:.]", question_text, flags=re.I)[0].strip()
    return question_text, category, options, key_match.group(1).upper() if key_match else None, explanation, tips

@app.post("/jobs/process")
def process_job(payload: ProcessJob, x_processor_secret: str | None = Header(default=None)):
    if not SECRET or x_processor_secret != SECRET: raise HTTPException(status_code=401, detail="Unauthorized")
    if not all([SUPABASE_URL, SUPABASE_KEY]): raise HTTPException(status_code=503, detail="Supabase processor credentials not configured")
    try:
        update_job(payload.job_id, status="processing", progress=5, started_at=datetime.now(timezone.utc).isoformat())
        s3 = r2_client()
        obj = s3.get_object(Bucket=R2_BUCKET, Key=payload.r2_key)
        raw = obj["Body"].read()
        doc = fitz.open(stream=raw, filetype="pdf")
        questions_created = 0; media_created = 0; pages_processed = 0
        with httpx.Client(timeout=60) as client:
            for page_index, page in enumerate(doc):
                text = extract_page_text(page); pages_processed += 1
                blocks = split_questions(text)
                # Extract embedded raster images from this page and store in private R2.
                media_keys = []
                for img in page.get_images(full=True):
                    try:
                        extracted = doc.extract_image(img[0]); ext = extracted.get("ext", "png"); data = extracted["image"]
                        key = f"question-media/{payload.pdf_source_id}/page-{page_index+1}/{uuid.uuid4().hex}.{ext}"
                        s3.put_object(Bucket=R2_BUCKET, Key=key, Body=data, ContentType=f"image/{ext if ext != 'jpg' else 'jpeg'}")
                        media_keys.append(key)
                    except Exception: continue
                # Diagram/figural PDF elements may be vector drawings rather than embedded raster images.
                # Save a page preview as review evidence when the page contains vector graphics or scan-like text.
                if page.get_drawings() or len(text.strip()) < 100:
                    try:
                        pix = page.get_pixmap(matrix=fitz.Matrix(1.5, 1.5), alpha=False)
                        key = f"question-media/{payload.pdf_source_id}/page-{page_index+1}/page-preview.png"
                        s3.put_object(Bucket=R2_BUCKET, Key=key, Body=pix.tobytes("png"), ContentType="image/png")
                        if key not in media_keys: media_keys.append(key)
                    except Exception: pass
                for block in blocks:
                    qtext, category, options, answer, explanation, tips = parse_block(block)
                    if len(qtext) < 12: continue
                    qdata = {"category": category, "question_text": qtext[:12000], "source_pdf_id": payload.pdf_source_id, "source_page": page_index+1, "status": "review", "confidence": 0.55 if options else 0.3, "correct_option_label": answer, "explanation": explanation, "tips": tips}
                    qr = client.post(f"{SUPABASE_URL}/rest/v1/questions", headers=sb_headers("return=representation"), json=qdata); qr.raise_for_status()
                    qid = qr.json()[0]["id"]
                    if options:
                        for opt in options:
                            opt["question_id"] = qid
                            if category != "TKP": opt["score"] = None
                        orr = client.post(f"{SUPABASE_URL}/rest/v1/question_options", headers=sb_headers(), json=options); orr.raise_for_status()
                    for media_key in media_keys:
                        mr = client.post(f"{SUPABASE_URL}/rest/v1/question_media", headers=sb_headers(), json={"question_id": qid, "r2_key": media_key, "media_type": "image", "alt_text": f"Gambar sumber halaman {page_index+1}", "source_page": page_index+1})
                        if mr.is_success: media_created += 1
                    questions_created += 1
                update_job(payload.job_id, progress=min(95, int(5 + 90*(page_index+1)/max(1,len(doc)))))
        update_job(payload.job_id, status="review", progress=100, finished_at=datetime.now(timezone.utc).isoformat())
        return {"accepted": True, "job_id": payload.job_id, "status": "review", "pages": pages_processed, "questions_created": questions_created, "media_links_created": media_created, "message": "Ekstraksi selesai. Semua soal masuk status review dan wajib diperiksa admin."}
    except Exception as exc:
        try: update_job(payload.job_id, status="failed", error_message=str(exc)[:1000], finished_at=datetime.now(timezone.utc).isoformat())
        except Exception: pass
        raise HTTPException(status_code=500, detail=f"PDF processing failed: {type(exc).__name__}")
