import json
import os
from typing import Optional

from llm_provider import get_llm_provider
from pdf_extractor import extract_text_from_pdf, PDFPasswordRequired, PDFWrongPassword, PDFNoTextError
from bank_profile_loader import load_bank_profile, format_bank_profile_for_prompt, BankProfileNotFoundError
from validator import validate_results


SUPPORTED_BANKS = [
    "bancolombia",
    "davivienda",
    "bbva",
    "banco_de_bogota",
    "scotiabank_colpatria",
    "nu",
    "banco_de_occidente",
    "banco_popular",
]

BANK_DETECTION_SYSTEM_PROMPT = (
    "You are a Colombian bank statement identifier. You will receive the text from the first page "
    "of a credit card statement. Your job is to identify which bank issued this statement. "
    "Respond with ONLY a JSON object with a single key 'bank_id' and the value must be one of the "
    "following exact strings: bancolombia, davivienda, bbva, banco_de_bogota, scotiabank_colpatria, "
    "nu, banco_de_occidente, banco_popular, unknown. Do not include any other text in your response."
)

TRANSACTION_EXTRACTION_SYSTEM_PROMPT = """You are a financial document parser specialized in Colombian credit card statements. You will receive the raw text extracted from a credit card statement, along with specific instructions about how this bank formats its statements.

Your job is to extract every single transaction from the statement and return them in a structured JSON format.

Rules you must follow:

Extract ALL transactions. Do not skip any. Every purchase, fee, interest charge, insurance charge, cash advance, and any other line item with an amount must be included.

For each transaction, extract:
- date (in ISO format YYYY-MM-DD)
- original_description (exactly as it appears on the statement)
- cleaned_description (a human-readable version, for example convert 'RAPPI *MCDONALDS CO' to 'McDonald's - Rappi')
- amount (as a number, no currency symbols, no thousands separators, use dot as decimal separator)
- category (assign one from the predefined list)
- transaction_type (one of: purchase, fee, interest, insurance, cash_advance, tax, other)

Use these categories for classification: Restaurantes, Transporte, Entretenimiento, Salud, Educación, Compras en línea, Supermercado, Servicios (EPM, telefonía, internet, Simyo, etc.), Suscripciones (Netflix, Spotify, streaming platforms) Viajes, Hogar, Ropa y accesorios, Mascotas, Seguros, Cargos bancarios (cuota de manejo, intereses, etc.), Otros.
Tips for the classification:
- If the description includes a known merchant name like Isimo that goes to Supermercado.
- If the description includes a known merchant name like Somos Inter, Comcel pago de factura that goes to Servicios.
- If the description includes a known merchant name like Bicimed that goes to Entretenimiento.
- If the description includes a known merchant name like Somo Braun Provenza that goes to Restaurantes.
- If the description includes a known merchant name like Rappi that goes to Domicilios.
- If the description includes a name like Seguro Deudor Premium goes to Cargos bancarios.
- If the description includes a known merchant name like Namecheap that goes to Otros.

Also extract these summary fields from the statement:
- statement_period_start (YYYY-MM-DD)
- statement_period_end (YYYY-MM-DD)
- total_billed (the total amount the bank says is owed, as a number)
- minimum_payment (if present, as a number)
- payment_due_date (YYYY-MM-DD)
- card_last_four_digits (if visible on the statement)

If a transaction involves a currency conversion (international purchase), include additional fields:
- original_currency (ISO code like USD, EUR)
- original_amount (amount in original currency)
- exchange_rate (if shown)

Respond with ONLY a valid JSON object with this structure:
{
  "statement_info": {
    "bank": "string",
    "statement_period_start": "string",
    "statement_period_end": "string",
    "total_billed": number,
    "minimum_payment": number or null,
    "payment_due_date": "string",
    "card_last_four_digits": "string or null"
  },
  "transactions": [
    {
      "date": "string",
      "original_description": "string",
      "cleaned_description": "string",
      "amount": number,
      "installments": "string or null",
      "category": "string",
      "transaction_type": "string",
      "original_currency": "string or null",
      "original_amount": number or null,
      "exchange_rate": number or null,
      "one_installment_transaction": boolean
    }
  ]
}
Do not include any text outside the JSON. Do not include markdown formatting or code fences. Just the raw JSON."""


def _get_temperature() -> float:
    return float(os.environ.get("LLM_TEMPERATURE", "0"))


def _get_max_tokens() -> int:
    return int(os.environ.get("LLM_MAX_TOKENS", "4096"))


def _clean_json_response(raw: str) -> str:
    """Strip markdown code fences and surrounding whitespace from an LLM JSON response."""
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        # Remove first line (```json or ```) and last line (```)
        inner = lines[1:] if lines[-1].strip() == "```" else lines[1:]
        if inner and inner[-1].strip() == "```":
            inner = inner[:-1]
        text = "\n".join(inner).strip()
    return text


def _parse_llm_json(raw: str) -> dict:
    """
    Try to parse the LLM response as JSON.
    Attempts cleanup if the first parse fails.
    Returns the parsed dict or raises ValueError.
    """
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        cleaned = _clean_json_response(raw)
        return json.loads(cleaned)


def detect_bank(first_page_text: str, llm) -> str:
    """
    Use the LLM to detect the bank from the first page of the statement.

    Returns the bank_id string or raises ValueError if unknown.
    """
    response = llm.complete(
        system_prompt=BANK_DETECTION_SYSTEM_PROMPT,
        user_message=first_page_text,
        temperature=_get_temperature(),
        max_tokens=64,
    )
    parsed = _parse_llm_json(response)
    bank_id = parsed.get("bank_id", "unknown")
    return bank_id


def extract_transactions(pages: list[dict], bank_profile_text: str, llm) -> dict:
    """
    Send the full extracted text plus bank profile context to the LLM.
    Returns the parsed JSON result dict, retrying once on parse failure.
    """
    full_text = "\n\n".join(
        f"[Page {p['page']}]\n{p['text']}" for p in pages
    )
    user_message = (
        f"BANK-SPECIFIC INSTRUCTIONS:\n{bank_profile_text}\n\n"
        f"RAW STATEMENT TEXT:\n{full_text}"
    )

    temperature = _get_temperature()
    max_tokens = _get_max_tokens()

    raw_response = llm.complete(
        system_prompt=TRANSACTION_EXTRACTION_SYSTEM_PROMPT,
        user_message=user_message,
        temperature=temperature,
        max_tokens=max_tokens,
    )

    try:
        return _parse_llm_json(raw_response)
    except (json.JSONDecodeError, ValueError):
        # Retry once
        raw_response = llm.complete(
            system_prompt=TRANSACTION_EXTRACTION_SYSTEM_PROMPT,
            user_message=user_message,
            temperature=temperature,
            max_tokens=max_tokens,
        )
        return _parse_llm_json(raw_response)


def analyze_pdf(pdf_bytes: bytes, password: Optional[str] = None) -> dict:
    """
    Full analysis pipeline: extract → detect bank → structure → validate.

    Returns a dict with keys:
      - statement_info
      - transactions
      - validation
      - bank_id

    Raises descriptive exceptions that the API layer converts to user-facing errors.
    """
    # Stage 1 & 2: decrypt and extract text
    pages = extract_text_from_pdf(pdf_bytes, password=password)

    llm = get_llm_provider()

    # Stage 3a: detect bank
    first_page_text = pages[0]["text"]
    bank_id = detect_bank(first_page_text, llm)

    if bank_id == "unknown":
        raise ValueError("UNKNOWN_BANK")

    # Stage 3b: load bank profile
    try:
        profile = load_bank_profile(bank_id)
    except BankProfileNotFoundError:
        # Profile missing — still attempt extraction without bank-specific guidance
        bank_profile_text = f"Bank ID: {bank_id}. No specific profile available."
    else:
        bank_profile_text = format_bank_profile_for_prompt(profile)

    # Stage 3c: extract transactions
    try:
        llm_result = extract_transactions(pages, bank_profile_text, llm)
    except (json.JSONDecodeError, ValueError):
        raise ValueError("LLM_PARSE_ERROR")

    statement_info = llm_result.get("statement_info", {})
    transactions = llm_result.get("transactions", [])

    # Stage 4: validate
    validation = validate_results(statement_info, transactions)

    return {
        "bank_id": bank_id,
        "statement_info": statement_info,
        "transactions": transactions,
        "validation": validation,
    }
