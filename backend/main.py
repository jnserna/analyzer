import os
import logging
import traceback
from typing import Optional

from fastapi import FastAPI, File, Form, UploadFile, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from dotenv import load_dotenv

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

from analyzer import analyze_pdf
from pdf_extractor import PDFPasswordRequired, PDFWrongPassword, PDFNoTextError

load_dotenv()

app = FastAPI(title="Credit Card Statement Analyzer")

# Allow requests from the Vite dev server and any localhost port during development.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

MAX_FILE_SIZE_BYTES = int(os.environ.get("MAX_FILE_SIZE_MB", "10")) * 1024 * 1024


@app.get("/api/health")
async def health_check():
    return {"status": "ok"}


@app.post("/api/analyze")
async def analyze(
    file: UploadFile = File(...),
    password: Optional[str] = Form(default=None),
):
    """
    Accepts a PDF credit card statement and returns a structured JSON result.

    Form fields:
      - file: the PDF file (required)
      - password: decryption password (optional)

    Possible HTTP responses:
      - 200: success with full analysis result
      - 400: user error (wrong password, unsupported bank, no text, etc.)
      - 422: file too large or not a PDF
      - 500: unexpected server error
    """
    # Validate file type
    if file.content_type not in ("application/pdf", "application/octet-stream"):
        filename = file.filename or ""
        if not filename.lower().endswith(".pdf"):
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "INVALID_FILE_TYPE",
                    "message": "Solo se aceptan archivos PDF.",
                },
            )

    pdf_bytes = await file.read()

    # Validate file size
    if len(pdf_bytes) > MAX_FILE_SIZE_BYTES:
        max_mb = MAX_FILE_SIZE_BYTES // (1024 * 1024)
        raise HTTPException(
            status_code=422,
            detail={
                "code": "FILE_TOO_LARGE",
                "message": f"El archivo supera el tamaño máximo permitido de {max_mb} MB.",
            },
        )

    try:
        result = analyze_pdf(pdf_bytes, password=password if password else None)
        return JSONResponse(content=result)

    except PDFPasswordRequired:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "PASSWORD_REQUIRED",
                "message": "Este PDF está protegido con contraseña. Por favor ingresa la contraseña para continuar.",
            },
        )

    except PDFWrongPassword:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "WRONG_PASSWORD",
                "message": "Contraseña incorrecta. Intenta de nuevo.",
            },
        )

    except PDFNoTextError:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "NO_TEXT",
                "message": (
                    "No pudimos leer el texto de este PDF. "
                    "Es posible que sea un documento escaneado. "
                    "Por ahora solo soportamos extractos digitales."
                ),
            },
        )

    except ValueError as exc:
        logger.exception("ValueError during analysis: %s", exc)
        error_code = str(exc)

        if error_code == "UNKNOWN_BANK":
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "UNKNOWN_BANK",
                    "message": (
                        "No pudimos identificar el banco emisor de este extracto. "
                        "Por ahora soportamos: Bancolombia, Davivienda, BBVA, Banco de Bogotá, "
                        "Scotiabank Colpatria, Nu, Banco de Occidente y Banco Popular."
                    ),
                },
            )

        if error_code == "LLM_PARSE_ERROR":
            raise HTTPException(
                status_code=500,
                detail={
                    "code": "LLM_PARSE_ERROR",
                    "message": "Hubo un error procesando el extracto. Por favor intenta de nuevo.",
                },
            )

        raise HTTPException(
            status_code=500,
            detail={
                "code": "INTERNAL_ERROR",
                "message": "Ocurrió un error inesperado. Por favor intenta de nuevo.",
            },
        )

    except Exception as exc:
        logger.exception("Unexpected error during analysis: %s", exc)
        raise HTTPException(
            status_code=500,
            detail={
                "code": "INTERNAL_ERROR",
                "message": "Ocurrió un error inesperado. Por favor intenta de nuevo.",
            },
        )
