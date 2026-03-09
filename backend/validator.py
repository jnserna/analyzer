from decimal import Decimal, ROUND_HALF_UP
from datetime import date, timedelta
from typing import Optional


# Transaction types considered "cargos bancarios" (bank charges).
# These are excluded from the purchase count but included in reconciliation.
CARGO_TYPES = {"fee", "insurance", "tax"}

SUSPICIOUS_DATE_THRESHOLD_DAYS = 45
RECONCILIATION_MATCH_THRESHOLD = Decimal("99.0")  # percentage


def _to_decimal(value) -> Optional[Decimal]:
    """Safely convert a value to Decimal, returning None on failure."""
    if value is None:
        return None
    try:
        return Decimal(str(value))
    except Exception:
        return None


def _parse_date(date_str: str) -> Optional[date]:
    """Parse an ISO date string (YYYY-MM-DD), returning None on failure."""
    if not date_str:
        return None
    try:
        return date.fromisoformat(date_str)
    except (ValueError, TypeError):
        return None


def _similar_description(a: str, b: str) -> bool:
    """Return True if two description strings match after lowercasing and stripping."""
    return a.strip().lower() == b.strip().lower()


def check_total_match(statement_info: dict, transactions: list[dict]) -> dict:
    """
    Reconcile the sum of all transaction amounts against Pago Mínimo.

    Logic:
      Pago Mínimo ≈ sum(transaction amounts)
                    + Intereses Corrientes   (transaction_type = 'interest')
                    + Cargos Bancarios       (transaction_type = 'fee' | 'insurance' | 'tax')

    Since all these are already included as individual transactions, we simply
    sum every transaction amount and compare to minimum_payment.

    Returns a reconciliation percentage instead of a fixed tolerance.
    A run is considered matched when reconciliation >= 99%.
    """
    minimum_payment = _to_decimal(statement_info.get("minimum_payment"))

    calculated = Decimal("0")
    for tx in transactions:
        amount = _to_decimal(tx.get("amount"))
        if amount is not None:
            calculated += amount

    calculated_rounded = calculated.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    if minimum_payment is None or minimum_payment == 0:
        return {
            "total_match": False,
            "calculated_total": str(calculated_rounded),
            "reported_total": None,
            "difference": None,
            "reconciliation_pct": None,
            "note": "Pago Mínimo no encontrado en el extracto.",
        }

    minimum_payment_rounded = minimum_payment.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    difference = (calculated - minimum_payment).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    larger = max(calculated, minimum_payment)
    smaller = min(calculated, minimum_payment)
    reconciliation_pct = (smaller / larger * 100).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)

    matched = reconciliation_pct >= RECONCILIATION_MATCH_THRESHOLD

    return {
        "total_match": matched,
        "calculated_total": str(calculated_rounded),
        "reported_total": str(minimum_payment_rounded),
        "difference": str(difference),
        "reconciliation_pct": str(reconciliation_pct),
    }


def check_duplicates(transactions: list[dict]) -> list[dict]:
    """
    Detect potential duplicate transactions (same date, amount, and description).

    Returns a list of flagged duplicate pairs with index_a, index_b, date, amount, description.
    """
    flagged = []
    n = len(transactions)
    for i in range(n):
        for j in range(i + 1, n):
            tx_a = transactions[i]
            tx_b = transactions[j]
            if tx_a.get("date") != tx_b.get("date"):
                continue
            amt_a = _to_decimal(tx_a.get("amount"))
            amt_b = _to_decimal(tx_b.get("amount"))
            if amt_a is None or amt_b is None or amt_a != amt_b:
                continue
            if _similar_description(
                tx_a.get("original_description", ""),
                tx_b.get("original_description", ""),
            ):
                flagged.append({
                    "index_a": i,
                    "index_b": j,
                    "date": tx_a.get("date"),
                    "amount": str(amt_a),
                    "description": tx_a.get("original_description", ""),
                })
    return flagged


def check_suspicious_dates(statement_info: dict, transactions: list[dict]) -> list[dict]:
    """
    Flag transactions whose date falls more than 45 days outside the statement period.

    Returns a list of flagged entries, each containing the full transaction dict
    plus an 'index' field and a 'reason' string.
    """
    period_start = _parse_date(statement_info.get("statement_period_start"))
    period_end = _parse_date(statement_info.get("statement_period_end"))

    if period_start is None or period_end is None:
        return []

    lower_bound = period_start - timedelta(days=SUSPICIOUS_DATE_THRESHOLD_DAYS)
    upper_bound = period_end + timedelta(days=SUSPICIOUS_DATE_THRESHOLD_DAYS)

    flagged = []
    for i, tx in enumerate(transactions):
        tx_date = _parse_date(tx.get("date"))
        if tx_date is None:
            continue
        if tx_date < lower_bound or tx_date > upper_bound:
            flagged.append({
                **tx,
                "index": i,
                "reason": (
                    f"Fecha {tx.get('date')} está a más de {SUSPICIOUS_DATE_THRESHOLD_DAYS} días "
                    f"fuera del período del extracto "
                    f"({statement_info.get('statement_period_start')} — "
                    f"{statement_info.get('statement_period_end')})."
                ),
            })
    return flagged


def validate_results(statement_info: dict, transactions: list[dict]) -> dict:
    """Run all validation checks and return a combined result dict."""
    total_check = check_total_match(statement_info, transactions)
    duplicates = check_duplicates(transactions)
    suspicious = check_suspicious_dates(statement_info, transactions)

    return {
        **total_check,
        "duplicates_flagged": duplicates,
        "suspicious_dates": suspicious,
    }
