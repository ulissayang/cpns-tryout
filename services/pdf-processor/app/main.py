import io
import os
import re
import shutil
from datetime import datetime, timezone
from typing import Any

import boto3
import fitz  # PyMuPDF
import pytesseract
from dotenv import load_dotenv
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException
from PIL import Image
from pydantic import BaseModel
from supabase import Client, create_client

load_dotenv()

app = FastAPI(title="CPNS PDF Processor", version="1.0.2")

PROCESSOR_SECRET = os.getenv("PDF_PROCESSOR_SECRET", "")
SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
R2_ENDPOINT = os.getenv("R2_ENDPOINT_URL", "")
R2_ACCESS_KEY = os.getenv("R2_ACCESS_KEY_ID", "")
R2_SECRET_KEY = os.getenv("R2_SECRET_ACCESS_KEY", "")
R2_BUCKET = os.getenv("R2_BUCKET_NAME", "cpns-tryout-storage")

if os.name == "nt" and not shutil.which("tesseract"):
    default_tesseract = r"C:\Program Files\Tesseract-OCR\tesseract.exe"
    if os.path.exists(default_tesseract):
        pytesseract.pytesseract.tesseract_cmd = default_tesseract


class ProcessJob(BaseModel):
    job_id: str
    pdf_source_id: str
    r2_key: str


def get_supabase() -> Client:
    return create_client(SUPABASE_URL, SUPABASE_KEY)


def get_r2_client():
    return boto3.client(
        "s3",
        endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY,
        aws_secret_access_key=R2_SECRET_KEY,
        region_name="auto",
    )


def update_job(sb: Client, job_id: str, **fields: Any):
    sb.table("pdf_processing_jobs").update(fields).eq("id", job_id).execute()


def detect_category(r2_key: str, text_block: str, question_number: int = 0) -> str:
    upper_text = text_block.upper()
    for cat in ("TWK", "TIU", "TKP"):
        if f"[{cat}]" in upper_text or f"({cat})" in upper_text or f"SUBTES {cat}" in upper_text:
            return cat
    for cat in ("TWK", "TIU", "TKP"):
        if f"/{cat.lower()}/" in r2_key.lower():
            return cat
    if "/all/" in r2_key.lower() and question_number > 0:
        if question_number <= 30:
            return "TWK"
        elif question_number <= 65:
            return "TIU"
        else:
            return "TKP"
    return "TWK"


def parse_questions_from_text(full_text: str, default_category: str) -> list[dict[str, Any]]:
    cleaned = re.sub(r"\r\n?", "\n", full_text)
    # Hapus penanda halaman internal agar tidak ikut masuk ke teks pembahasan soal terakhir di halaman tersebut
    cleaned = re.sub(r"\n?--- PAGE \d+ ---\n?", "\n", cleaned)
    blocks = re.split(r"\n(?=\s*\d{1,3}[\.\)]\s+)", cleaned)

    parsed: list[dict[str, Any]] = []
    for block in blocks:
        block = block.strip()
        num_match = re.match(r"^(\d{1,3})[\.\)]\s+(.*)", block, re.DOTALL)
        if not num_match:
            continue

        q_num = int(num_match.group(1))
        body = num_match.group(2).strip()

        explanation = None
        correct_label = None

        # 1. Pisahkan Pembahasan terlebih dahulu (mendukung awal baris maupun inline setelah kunci jawaban)
        exp_split = re.split(r"(?:\n\s*|\s+)(?:Pembahasan|PEMBAHASAN)\s*[:\-]\s*", body, maxsplit=1)
        if len(exp_split) == 2:
            body = exp_split[0].strip()
            explanation = exp_split[1].strip()

        # 2. Ekstrak kunci jawaban (mendukung pola 'Jawaban: A', 'Kunci Jawaban: B', dll.)
        ans_pattern = r"(?:Jawaban|Kunci(?:\s+Jawaban)?|JAWABAN)\s*[:\-]?\s*\(?([A-Ea-e])\)?"
        ans_match = re.search(ans_pattern, body)
        if ans_match:
            correct_label = ans_match.group(1).upper()
            body = body[: ans_match.start()].strip()
        elif explanation:
            ans_in_exp = re.search(ans_pattern, explanation)
            if ans_in_exp:
                correct_label = ans_in_exp.group(1).upper()
                # Bersihkan label 'Jawaban: X' jika berada tepat di baris pertama pembahasan
                explanation = re.sub(r"^" + ans_pattern + r"\s*[\.\-]?\s*", "", explanation).strip()

        # 3. Pisahkan teks pertanyaan dengan opsi A - E
        option_splits = re.split(r"\n\s*([A-Ea-e])[\.\)]\s+", body)
        if len(option_splits) < 5:
            continue

        question_text = option_splits[0].strip()
        options: list[dict[str, Any]] = []

        for idx in range(1, len(option_splits) - 1, 2):
            label = option_splits[idx].upper()
            opt_text = option_splits[idx + 1].strip()
            score = None
            score_match = re.search(r"(?:\(Skor\s*[:=]?\s*([1-5])\)|\[([1-5])\])\s*$", opt_text, re.IGNORECASE)
            if score_match:
                score = int(score_match.group(1) or score_match.group(2))
                opt_text = opt_text[: score_match.start()].strip()

            options.append(
                {
                    "option_label": label,
                    "option_text": opt_text,
                    "score": score,
                    "sort_order": len(options),
                }
            )

        if question_text and len(options) >= 2:
            category = detect_category(default_category, question_text, q_num)
            if category == "TKP" and all(o["score"] is None for o in options):
                for i, opt in enumerate(options):
                    opt["score"] = max(1, 5 - i)

            parsed.append(
                {
                    "category": category,
                    "question_text": question_text,
                    "explanation": explanation,
                    "correct_option_label": correct_label if category != "TKP" else None,
                    "options": options,
                }
            )

    return parsed


def run_pdf_pipeline(payload: ProcessJob):
    sb = get_supabase()
    r2 = get_r2_client()
    now_iso = datetime.now(timezone.utc).isoformat()

    try:
        update_job(sb, payload.job_id, status="processing", progress=10, started_at=now_iso)

        obj = r2.get_object(Bucket=R2_BUCKET, Key=payload.r2_key)
        pdf_bytes = obj["Body"].read()
        update_job(sb, payload.job_id, progress=25)

        doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        total_pages = max(1, len(doc))
        extracted_pages: list[str] = []
        extracted_images: list[dict[str, Any]] = []

        for page_index in range(len(doc)):
            page = doc[page_index]
            page_num = page_index + 1
            text = page.get_text("text").strip()

            if len(text) < 40:
                pix = page.get_pixmap(dpi=250)
                img = Image.open(io.BytesIO(pix.tobytes("png")))
                text = pytesseract.image_to_string(img, lang="ind+eng").strip()

            extracted_pages.append(f"\n--- PAGE {page_num} ---\n{text}")

            for img_idx, img_info in enumerate(page.get_images(full=True)):
                xref = img_info[0]
                base_img = doc.extract_image(xref)
                img_bytes = base_img["image"]
                ext = base_img.get("ext", "png")
                if len(img_bytes) < 4096:
                    continue

                media_key = f"question-media/figural/{payload.pdf_source_id}/p{page_num}_img{img_idx + 1}.{ext}"
                r2.put_object(
                    Bucket=R2_BUCKET,
                    Key=media_key,
                    Body=img_bytes,
                    ContentType=f"image/{ext}",
                )
                extracted_images.append(
                    {
                        "r2_key": media_key,
                        "source_page": page_num,
                        "sort_order": img_idx,
                    }
                )

            progress_val = 25 + int(((page_index + 1) / total_pages) * 45)
            update_job(sb, payload.job_id, progress=progress_val)

        full_text = "\n".join(extracted_pages)
        questions = parse_questions_from_text(full_text, payload.r2_key)
        update_job(sb, payload.job_id, progress=80)

        first_question_id: str | None = None
        for idx, q in enumerate(questions):
            q_res = (
                sb.table("questions")
                .insert(
                    {
                        "category": q["category"],
                        "question_text": q["question_text"],
                        "explanation": q["explanation"],
                        "correct_option_label": q["correct_option_label"],
                        "status": "review",
                        "source_pdf_id": payload.pdf_source_id,
                        "confidence": 0.85,
                    }
                )
                .execute()
            )
            if not q_res.data:
                continue

            question_id = q_res.data[0]["id"]
            if idx == 0:
                first_question_id = question_id

            option_rows = [
                {
                    "question_id": question_id,
                    "option_label": opt["option_label"],
                    "option_text": opt["option_text"],
                    "score": opt["score"],
                    "sort_order": opt["sort_order"],
                }
                for opt in q["options"]
            ]
            if option_rows:
                sb.table("question_options").insert(option_rows).execute()

        if extracted_images and first_question_id:
            media_rows = [
                {
                    "question_id": first_question_id,
                    "r2_key": m["r2_key"],
                    "media_type": "image",
                    "source_page": m["source_page"],
                    "sort_order": m["sort_order"],
                }
                for m in extracted_images
            ]
            sb.table("question_media").insert(media_rows).execute()

        sb.table("pdf_sources").update({"status": "processed"}).eq("id", payload.pdf_source_id).execute()
        update_job(
            sb,
            payload.job_id,
            status="review",
            progress=100,
finished_at=datetime.now(timezone.utc).isoformat(),
)
except Exception as exc:
print("PDF PIPELINE ERROR:", exc)
update_job(
sb,
payload.job_id,
status="failed",
error_message=str(exc)[:1000],
finished_at=datetime.now(timezone.utc).isoformat(),
)
@app.get("/health")
def health():
return {"ok": True, "service": "cpns-pdf-processor"}
@app.post("/jobs/process")
def process_job(
payload: ProcessJob,
background_tasks: BackgroundTasks,
x_processor_secret: str | None = Header(default=None),
):
if not PROCESSOR_SECRET or x_processor_secret != PROCESSOR_SECRET:
raise HTTPException(status_code=401, detail="Unauthorized")
background_tasks.add_task(run_pdf_pipeline, payload)
return {
"ok": True,
"message": "Processing job started in background",
"job_id": payload.job_id,
}
