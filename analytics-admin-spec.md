# Analytics Admin Panel — Implementation Specification

## Overview

A lightweight, internal-only analytics panel to track usage of the analyzer.
No external services, no new dependencies. Uses SQLite (Python standard library) on the backend
and a protected page on the frontend.

---

## Goal

Answer these questions at a glance:
- How many successful analyses have been run?
- Which banks are being analyzed most?
- How large (and costly) are typical runs?
- What percentage of runs succeed vs. fail?

---

## Backend

### 1. Database

**File:** `backend/analytics.db` (SQLite, created automatically on first run)

**Table: `runs`**

| Column | Type | Description |
|---|---|---|
| `id` | INTEGER PRIMARY KEY AUTOINCREMENT | |
| `timestamp` | TEXT | ISO 8601 UTC timestamp of the run |
| `bank_id` | TEXT | Detected bank identifier (e.g. `bancolombia`). NULL if detection failed. |
| `success` | INTEGER | 1 if the full pipeline completed, 0 if it failed at any stage |
| `failure_stage` | TEXT | Which stage failed: `pdf_extraction`, `bank_detection`, `llm_extraction`, `validation`, NULL if success |
| `transaction_count` | INTEGER | Number of transactions extracted. NULL on failure. |
| `total_match` | INTEGER | 1 if reconciliation passed (≥99%), 0 if not, NULL on failure |
| `reconciliation_pct` | REAL | Reconciliation percentage (0–100). NULL on failure. |
| `difference` | REAL | Difference between calculated total and Pago Mínimo. NULL on failure. |
| `input_tokens` | INTEGER | Tokens sent to the LLM (prompt). NULL if not available from provider. |
| `output_tokens` | INTEGER | Tokens received from the LLM (completion). NULL if not available from provider. |
| `llm_provider` | TEXT | Provider used: `gemini` or `claude` |
| `llm_model` | TEXT | Exact model name used (e.g. `gemini-2.0-flash`, `gemini-2.5-flash`) |
| `duration_seconds` | REAL | Total wall-clock time for the full pipeline in seconds |

### 2. New file: `backend/analytics.py`

Responsibilities:
- `init_db()` — create the `runs` table if it doesn't exist. Called once at app startup.
- `record_run(data: dict)` — insert one row into `runs`. Called at the end of `analyze_pdf()` in `analyzer.py`, both on success and failure.
- `get_stats()` — return aggregated stats as a dict (see API response below).

### 3. Token tracking

The LLM providers need to expose token counts from each call.
- Update `LLMProvider.complete()` to return a dict instead of a plain string:
  ```
  { "text": str, "input_tokens": int | None, "output_tokens": int | None, "model": str }
  ```
- `GeminiProvider`: extract from `response.usage_metadata` (fields: `prompt_token_count`, `candidates_token_count`)
- `ClaudeProvider`: extract from `message.usage` (fields: `input_tokens`, `output_tokens`)
- `analyzer.py` accumulates total tokens across the bank detection call and the extraction call.

### 4. New endpoint: `GET /api/admin/stats`

**Protection:** requires query parameter `?key=<ADMIN_KEY>`.
`ADMIN_KEY` is read from the environment variable `ADMIN_KEY`. If the key is missing or wrong, return 403.

**Response:**
```json
{
  "total_runs": 142,
  "successful_runs": 138,
  "failed_runs": 4,
  "success_rate_pct": 97.2,
  "by_bank": [
    { "bank_id": "banco_de_bogota", "runs": 89, "success_rate_pct": 98.9 },
    { "bank_id": "bancolombia",     "runs": 41, "success_rate_pct": 95.1 },
    { "bank_id": "nu",              "runs": 12, "success_rate_pct": 100.0 }
  ],
  "reconciliation": {
    "passed": 121,
    "failed": 17,
    "pass_rate_pct": 87.7,
    "avg_reconciliation_pct": 98.3
  },
  "tokens": {
    "total_input_tokens": 4812300,
    "total_output_tokens": 987400,
    "avg_input_tokens_per_run": 34872,
    "avg_output_tokens_per_run": 7155
  },
  "performance": {
    "avg_duration_seconds": 18.4,
    "p95_duration_seconds": 34.1
  },
  "recent_runs": [
    {
      "timestamp": "2026-03-09T14:32:11Z",
      "bank_id": "banco_de_bogota",
      "success": true,
      "transaction_count": 47,
      "reconciliation_pct": 99.8,
      "output_tokens": 8210,
      "duration_seconds": 21.3
    }
  ]
}
```
`recent_runs` returns the last 20 runs, ordered by timestamp descending.

### 5. Environment variable

Add to `.env.example`:
```
# Admin panel access key (any string you choose)
ADMIN_KEY=change_me_before_use
```

---

## Frontend

### New page: `/admin`

A single React component rendered when the URL path is `/admin?key=<ADMIN_KEY>`.

**No routing library needed.** Read `window.location.search` on mount, extract `key`, and pass it
as a query parameter to `/api/admin/stats`. If the API returns 403, show an "Acceso denegado" message.

**Layout (top to bottom):**

1. **Header row** — title "Panel de administración", last-updated timestamp, refresh button.

2. **Summary tiles (4 across)**
   - Total análisis
   - Análisis exitosos (with % success rate)
   - Promedio cuotas de reconciliación (avg reconciliation %)
   - Promedio duración (seconds)

3. **Análisis por banco** — horizontal bar chart (reuse Recharts already installed).
   Each bar = total runs for that bank, colored by success rate.

4. **Tokens por análisis** — two simple stat boxes:
   - Promedio tokens de entrada
   - Promedio tokens de salida
   (These give a rough cost proxy. No actual cost calculation needed.)

5. **Últimos 20 análisis** — table with columns:
   Fecha | Banco | Estado | Transacciones | Reconciliación % | Tokens salida | Duración

**State:** no local state persistence needed. Fetch on load, add a manual refresh button.

---

## Minimal viable scope

If time is short, implement in this order:
1. `analytics.py` with `init_db()` and `record_run()` — pure backend, no UI needed yet
2. `GET /api/admin/stats` returning raw JSON — testable in browser immediately
3. Frontend admin page — can come last

The raw JSON endpoint alone is already useful: navigate to
`http://localhost:8000/api/admin/stats?key=yourkey` in a browser to see everything.

---

## What NOT to build (yet)

- No date-range filtering in the UI (query all data for now)
- No authentication beyond the `?key=` parameter
- No deletion or editing of run records
- No export of analytics data
- No cost estimation in currency (too provider-specific and changes frequently)
