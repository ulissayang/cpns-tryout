from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel
import os

app = FastAPI(title="CPNS PDF Processor", version="0.1.0")
PROCESSOR_SECRET = os.getenv("PDF_PROCESSOR_SECRET", "")

class ProcessJob(BaseModel):
    job_id: str
    pdf_source_id: str
    r2_key: str

@app.get("/health")
def health():
    return {"ok": True, "service": "cpns-pdf-processor"}

@app.post("/jobs/process")
def process_job(payload: ProcessJob, x_processor_secret: str | None = Header(default=None)):
    if not PROCESSOR_SECRET or x_processor_secret != PROCESSOR_SECRET:
        raise HTTPException(status_code=401, detail="Unauthorized")
    # TODO production:
    # 1. Download PDF object from private R2.
    # 2. Extract digital text with PyMuPDF.
    # 3. OCR only pages with insufficient text using Tesseract.
    # 4. Extract figures/images and upload assets to R2.
    # 5. Parse question blocks into structured draft records.
    # 6. Validate options, answer keys, TKP scores, and image associations.
    # 7. Persist draft records and set job status=review.
    return {
        "accepted": True,
        "job_id": payload.job_id,
        "status": "accepted",
        "message": "Processor skeleton only; PDF extraction pipeline must be implemented."
    }
