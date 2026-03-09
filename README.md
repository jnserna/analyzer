# Analizador de Extractos de Tarjeta de Crédito

A web application that extracts, structures, and categorizes transactions from Colombian bank credit card statements (PDF). The interface is in Spanish; backend code is in English.

## Supported Banks (Phase 1)

Bancolombia, Davivienda, BBVA Colombia, Banco de Bogotá, Scotiabank Colpatria, Nu Colombia, Banco de Occidente, Banco Popular.

---

## Project Structure

```
analyzer/
├── backend/
│   ├── main.py                  # FastAPI app, endpoints
│   ├── analyzer.py              # Full pipeline orchestration
│   ├── pdf_extractor.py         # PyMuPDF text extraction
│   ├── validator.py             # Total matching, duplicate detection, date checks
│   ├── bank_profile_loader.py   # Reads and formats bank YAML profiles
│   ├── requirements.txt
│   ├── .env.example
│   ├── llm_provider/
│   │   ├── base.py              # Abstract LLMProvider
│   │   ├── gemini_provider.py   # Google Gemini implementation
│   │   ├── claude_provider.py   # Anthropic Claude implementation
│   │   └── factory.py           # get_llm_provider() factory
│   └── bank_profiles/
│       ├── _template.yaml       # Documented template for new banks
│       └── bancolombia.yaml     # Bancolombia profile
└── frontend/
    └── src/
        ├── App.jsx
        ├── components/
        │   ├── UploadZone.jsx
        │   ├── PasswordPrompt.jsx
        │   ├── LoadingState.jsx
        │   ├── SummaryCard.jsx
        │   ├── TransactionTable.jsx
        │   ├── CategoryChart.jsx
        │   └── ExportButton.jsx
        └── utils/
            └── format.js
```

---

## Prerequisites

- Python 3.11+
- Node.js 18+
- A Google Gemini API key **or** an Anthropic Claude API key

---

## Backend Setup

```bash
cd backend

# Create and activate a virtual environment
python -m venv venv
source venv/bin/activate        # macOS/Linux
# venv\Scripts\activate         # Windows

# Install dependencies
pip install -r requirements.txt

# Copy the example env file and fill in your API key(s)
cp .env.example .env
```

Edit `backend/.env`:

```env
# Choose your LLM provider: "gemini" or "claude"
LLM_PROVIDER=gemini

# Gemini API key (required if LLM_PROVIDER=gemini)
GEMINI_API_KEY=your_key_here

# Claude API key (required if LLM_PROVIDER=claude)
ANTHROPIC_API_KEY=your_key_here
```

Start the backend:

```bash
uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Verify it's running: [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health)

---

## Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Start the dev server
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) in your browser.

> The Vite dev server proxies `/api/*` requests to `http://127.0.0.1:8000` automatically, so no CORS configuration is needed for local development.

---

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `LLM_PROVIDER` | `gemini` | LLM to use: `gemini` or `claude` |
| `GEMINI_API_KEY` | — | Google API key (required for Gemini) |
| `ANTHROPIC_API_KEY` | — | Anthropic API key (required for Claude) |
| `MAX_FILE_SIZE_MB` | `10` | Maximum PDF upload size in MB |
| `LLM_TEMPERATURE` | `0` | LLM temperature (0 = deterministic) |
| `LLM_MAX_TOKENS` | `4096` | Maximum tokens in LLM response |

---

## Adding a New Bank

1. Copy `backend/bank_profiles/_template.yaml` to `backend/bank_profiles/<bank_id>.yaml`.
2. Fill in all fields based on a real statement from that bank.
3. Add the new `bank_id` to the `SUPPORTED_BANKS` list in `backend/analyzer.py`.
4. No other code changes are needed.

---

## API Endpoints

### `POST /api/analyze`

Accepts a multipart form with:
- `file`: PDF file (required)
- `password`: PDF password (optional)

Returns:
```json
{
  "bank_id": "bancolombia",
  "statement_info": { ... },
  "transactions": [ ... ],
  "validation": {
    "total_match": true,
    "calculated_total": "1350000.00",
    "reported_total": "1350000.00",
    "difference": "0.00",
    "duplicates_flagged": [],
    "suspicious_dates": []
  }
}
```

### `GET /api/health`

Returns `{"status": "ok"}`.

---

## Security Notes

- PDF passwords are never stored — used only in memory to decrypt, then discarded.
- Decrypted PDFs are never written to disk; all processing is in memory.
- API keys live only on the backend; the frontend never has access to them.
- No user data is persisted in Phase 1.
