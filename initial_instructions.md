# PROJECT: CREDIT CARD STATEMENT ANALYZER FOR COLOMBIAN BANKS

## OVERVIEW

This is a web application that allows users to upload their Colombian bank credit card statements in PDF format, and receive a structured, categorized breakdown of all transactions. The application uses a combination of deterministic PDF text extraction (Python) and LLM-powered interpretation to deliver accurate results. The interface and all user-facing text must be in Spanish. The backend logic, variable names, comments, and documentation should be in English.
The project is divided into two phases. Phase 1 is the MVP: a functional pipeline that extracts and categorizes transactions from a single uploaded PDF, with no user accounts, no database, and no saved history. Phase 2 adds user accounts, persistence, dashboards, and statistics. This document covers both phases, but the coding agent should build Phase 1 only unless explicitly told otherwise. Phase 2 sections are clearly marked.
TARGET BANKS (initial scope, expandable)
Bancolombia, Davivienda, BBVA Colombia, Banco de Bogotá, Scotiabank Colpatria, Nu Colombia, Banco de Occidente, Banco Popular. The system must be designed so adding a new bank requires only creating a new bank profile file, with zero code changes.

## TECH STACK
Frontend: React (single page application), responsive design (mobile first), Tailwind CSS for styling. Backend: Python (FastAPI). PDF Processing: PyMuPDF (fitz) for text extraction. LLM Integration: multi-provider, supporting Google Gemini (primary) and Anthropic Claude (secondary). The active provider must be selectable via a single environment variable. Database (Phase 2 only): Supabase (PostgreSQL). Authentication (Phase 2 only): Supabase Auth. Deployment: not in scope for any phase. The frontend is a React app built with Vite that can be deployed to any static hosting. The backend is a Python FastAPI application that can be deployed to any platform that supports Python. All configuration must come from environment variables. Do not include platform-specific deployment files (no vercel.json, no railway.toml, no Dockerfile) unless explicitly requested.

## LLM PROVIDER ABSTRACTION
This is a critical architectural requirement. The codebase must support multiple LLM providers through a clean abstraction layer.
Create a module called llm_provider in the backend. This module must contain the following.
A base abstract class called LLMProvider with a single method: complete(system_prompt: str, user_message: str, temperature: float, max_tokens: int) that returns a string. This method sends a prompt to the LLM and returns the text response.
A concrete implementation called GeminiProvider that uses the Google Generative AI Python SDK (package: google-generativeai) to call the Gemini API. Use the model gemini-2.5-flash or whatever the latest stable model is. The API key comes from the environment variable GEMINI_API_KEY.
A concrete implementation called ClaudeProvider that uses the Anthropic Python SDK (package: anthropic) to call the Claude API. Use the model claude-sonnet-4-20250514. The API key comes from the environment variable ANTHROPIC_API_KEY.
A factory function called get_llm_provider() that reads the environment variable LLM_PROVIDER (possible values: "gemini" or "claude") and returns the appropriate provider instance. Default to "gemini" if not set.
All code in the rest of the application calls get_llm_provider() and uses the complete() method. No other part of the codebase should import Google or Anthropic SDKs directly. This way, switching providers is a single environment variable change.

## ARCHITECTURE OVERVIEW (MVP - Phase 1)
The system has four sequential stages in a pipeline.
Stage 1: PDF Upload and Decryption. Stage 2: Text Extraction (deterministic code, no LLM). Stage 3: LLM Structuring (bank-aware transaction parsing and categorization). Stage 4: Validation (total matching and error detection).
Each stage passes its output to the next. If any stage fails, the pipeline stops and returns a clear error message to the user in Spanish.

### STAGE 1: PDF UPLOAD AND DECRYPTION
The user uploads a PDF file through the frontend. The frontend sends the file to the backend API via a multipart form POST request.
The backend receives the file and attempts to open it with PyMuPDF. If the PDF is not password-protected, proceed to Stage 2. If the PDF is password-protected, PyMuPDF will raise an error when trying to open it. In that case, the backend returns a response to the frontend indicating a password is needed. The frontend then shows a field asking the user for the password, with a hint in Spanish: "La mayoría de extractos están protegidos con tu número de cédula o los últimos 4 dígitos de tu tarjeta." The user submits the password, the frontend sends the file again along with the password, and the backend retries opening the PDF with the password parameter. If the password is wrong, return an error message in Spanish: "Contraseña incorrecta. Intenta de nuevo." If correct, proceed to Stage 2.
Important security rules: never store the password anywhere (not in database, not in logs, not in temporary files). Use the password only in memory to decrypt, then discard it. Never store the decrypted PDF on disk; process everything in memory.

### STAGE 2: TEXT EXTRACTION
Using PyMuPDF, extract all text from every page of the PDF. The extraction should be done page by page, preserving the page number in the output. The output of this stage is a list of objects, each containing the page number and the full raw text of that page.
Do not attempt to parse, structure, or interpret the text at this stage. Do not use regex to find transactions. Do not try to identify which bank it is. Just extract the raw text exactly as it appears.
The extraction function should handle edge cases: pages with no text (skip them), pages with only headers or footers (include them, the LLM will handle filtering).
If the PDF has zero extractable text on all pages (which would indicate a scanned document), return an error to the user in Spanish: "No pudimos leer el texto de este PDF. Es posible que sea un documento escaneado. Por ahora solo soportamos extractos digitales."

### STAGE 3: LLM STRUCTURING
This is the core intelligence of the application. It takes the raw extracted text and produces a structured JSON of transactions.

- STEP 3A: BANK DETECTION
Before structuring transactions, the system must identify which bank issued the statement. Send the text of the first page only to the LLM with the following system prompt:
"You are a Colombian bank statement identifier. You will receive the text from the first page of a credit card statement. Your job is to identify which bank issued this statement. Respond with ONLY a JSON object with a single key 'bank_id' and the value must be one of the following exact strings: bancolombia, davivienda, bbva, banco_de_bogota, scotiabank_colpatria, nu, banco_de_occidente, banco_popular, unknown. Do not include any other text in your response."
If the result is "unknown", return an error to the user in Spanish: "No pudimos identificar el banco emisor de este extracto. Por ahora soportamos: Bancolombia, Davivienda, BBVA, Banco de Bogotá, Scotiabank Colpatria, Nu, Banco de Occidente y Banco Popular."

- STEP 3B: LOAD BANK PROFILE
Based on the detected bank_id, load the corresponding bank profile file. Bank profiles are stored as individual YAML files in a directory called bank_profiles at the root of the backend project. Each file is named with the bank_id (for example: bancolombia.yaml, davivienda.yaml).
The YAML structure for each bank profile must follow this schema:
bank_name: the display name of the bank (example: "Bancolombia")
date_format: how dates appear on the statement (example: "DD/MM/YYYY" or "DD MMM" or "YYYY-MM-DD")
currency_format: description of how numbers are formatted (example: "Periods for thousands, commas for decimals: 1.350.000,00")
transaction_table_structure: description of how the transaction table is laid out, column order, whether it spans multiple pages
total_billed_label: the exact text or pattern that identifies the total amount on the statement (example: "TOTAL FACTURADO")
minimum_payment_label: the text that identifies the minimum payment (example: "PAGO MÍNIMO")
payment_due_date_label: the text that identifies the payment due date (example: "FECHA LÍMITE DE PAGO")
international_purchases_section: description of how international purchases are presented, if they are in a separate section, and what the section header is
cash_advance_format: how cash advances are labeled and differentiated from purchases
fees_and_charges: how the bank labels fees, insurance, interest, and other non-purchase charges
known_quirks: a free-text block describing any unusual formatting behaviors specific to this bank. For example, currency conversion split across two lines, merchant names truncated at a specific character count, or how refunds and reversals appear.
llm_instructions: a free-text block with additional specific instructions for the LLM when processing this bank's statements. This is where nuanced guidance goes that doesn't fit into the structured fields above.
Create a template bank profile file called _template.yaml that documents all these fields with placeholder values and detailed comments explaining what each field means and how to fill it in. When a new bank needs to be supported, the developer copies this template and fills it in based on observing real statements.
For the initial build, create a Bancolombia profile with best-effort values based on general knowledge. Mark any uncertain values with a comment so they can be verified against a real statement later.
The bank profile loader reads the YAML file, parses it into a Python dictionary, and formats its contents into a text block that can be injected into the LLM prompt. The formatting function should produce a clear, readable text representation of all the profile fields, because the LLM receives it as part of a text prompt, not as a YAML structure.

- STEP 3C: TRANSACTION EXTRACTION
Send the full extracted text (all pages) to the LLM along with the bank profile as context. The system prompt for this call should be:
"You are a financial document parser specialized in Colombian credit card statements. You will receive the raw text extracted from a credit card statement, along with specific instructions about how this bank formats its statements.
Your job is to extract every single transaction from the statement and return them in a structured JSON format.
Rules you must follow:

Extract ALL transactions. Do not skip any. Every purchase, fee, interest charge, insurance charge, cash advance, and any other line item with an amount must be included.
For each transaction, extract: date (in ISO format YYYY-MM-DD), original_description (exactly as it appears on the statement), cleaned_description (a human-readable version, for example convert 'RAPPI *MCDONALDS CO' to 'McDonald's - Rappi'), amount (as a number, no currency symbols, no thousands separators, use dot as decimal separator), category (assign one from the predefined list), transaction_type (one of: purchase, fee, interest, insurance, cash_advance, tax, other).
Use these categories for classification: Alimentación, Restaurantes, Transporte, Entretenimiento, Salud, Educación, Compras en línea, Supermercado, Servicios (streaming, telefonía, etc.), Viajes, Hogar, Ropa y accesorios, Mascotas, Seguros, Cargos bancarios (cuota de manejo, intereses, etc.), Otros.
Also extract these summary fields from the statement: statement_period_start (YYYY-MM-DD), statement_period_end (YYYY-MM-DD), total_billed (the total amount the bank says is owed, as a number), minimum_payment (if present, as a number), payment_due_date (YYYY-MM-DD), card_last_four_digits (if visible on the statement).
If a transaction involves a currency conversion (international purchase), include additional fields: original_currency (ISO code like USD, EUR), original_amount (amount in original currency), exchange_rate (if shown).

Respond with ONLY a valid JSON object with this structure:
{
'statement_info': {
'bank': string,
'statement_period_start': string,
'statement_period_end': string,
'total_billed': number,
'minimum_payment': number or null,
'payment_due_date': string,
'card_last_four_digits': string or null
},
'transactions': [
{
'date': string,
'original_description': string,
'cleaned_description': string,
'amount': number,
'category': string,
'transaction_type': string,
'original_currency': string or null,
'original_amount': number or null,
'exchange_rate': number or null
}
]
}
Do not include any text outside the JSON. Do not include markdown formatting or code fences. Just the raw JSON."
The bank profile content is injected into the user message, before the raw text, formatted as: "BANK-SPECIFIC INSTRUCTIONS: [formatted contents of the bank profile]. RAW STATEMENT TEXT: [full extracted text from all pages]."
IMPORTANT: set the LLM temperature to 0 (or the lowest available value for the active provider) for this call. We want deterministic, consistent output.

### STAGE 4: VALIDATION
After receiving the structured JSON from the LLM, perform the following validation checks.

- CHECK 1: JSON VALIDITY. Attempt to parse the LLM response as JSON. If it fails, strip any markdown code fences or extra text that might surround the JSON and try again. If it still fails, retry the full LLM call once (sometimes the LLM adds a trailing comma or a small syntax error). If it fails again, return an error to the user in Spanish: "Hubo un error procesando el extracto. Por favor intenta de nuevo."

- CHECK 2: TOTAL MATCHING. Sum all transaction amounts from the extracted transactions array. Compare this sum to the total_billed field from statement_info. Use Python's Decimal type for all calculations. Define a tolerance threshold of 1.0 (one Colombian peso) to account for rounding. If the difference between the calculated sum and total_billed is within tolerance, mark the validation as passed. If not, calculate the difference and include it in the response to the user. Do not block the user from seeing results if the total doesn't match; show the results with a warning in the response.

- CHECK 3: DUPLICATE DETECTION. Check for transactions that have the same date, same amount, and very similar description (using simple string similarity or exact match). Flag these as potential duplicates but do not remove them automatically (some people genuinely make two identical purchases). Include a duplicates_flagged list in the output.

- CHECK 4: REASONABLE DATES. Verify all transaction dates fall within or very close to the statement period. If a transaction has a date more than 45 days outside the statement period, flag it as suspicious.

### MVP API ENDPOINTS (Phase 1)
POST /api/analyze. Accepts multipart form with the PDF file (field name: "file") and an optional password field (field name: "password"). Returns the full structured result including statement_info, transactions, validation results (total_match: boolean, calculated_total: number, difference: number, duplicates_flagged: list, suspicious_dates: list). No authentication required in Phase 1.
GET /api/health. Simple health check endpoint that returns status ok. Useful for testing the backend is running.

### MVP FRONTEND (Phase 1)
The MVP frontend is a single page application with one page only. No routing, no navigation, no login. Just the core analysis flow.
The page has the application name at the top and a brief tagline in Spanish explaining what it does.
Below that, the upload area. A large, clear drop zone where the user can drag and drop a PDF or click to select one. Accept only PDF files. Maximum file size 10MB. If the user tries to upload a non-PDF or a file over the size limit, show a clear error in Spanish.
When the user uploads a file, show a loading state. The loading message should update as the process advances: "Leyendo tu extracto..." during upload and extraction, "Analizando transacciones..." during LLM processing, "Verificando resultados..." during validation.
If the backend indicates a password is needed, show a password input field with the hint: "La mayoría de extractos están protegidos con tu número de cédula o los últimos 4 dígitos de tu tarjeta." Include a submit button. If the password is wrong, show the error and let them retry.
When results arrive, display them on the same page below the upload area.
Results display must include: a summary card at the top showing bank name, statement period, total billed, minimum payment, and payment due date. A validation status indicator: green checkmark with "Verificación exitosa" if totals match, or a yellow warning with the mismatch message if they don't. A transaction table with columns: Fecha, Descripción (use cleaned_description), Categoría, Tipo, Monto. The table should be sortable by clicking column headers. Include a filter row above the table to filter by category (dropdown) and by transaction_type (dropdown). All amounts displayed in Colombian peso format using periods for thousands and no decimals: $1.350.000. A simple category breakdown: either a pie chart or a horizontal bar chart showing total spend per category. A button to export all transactions to CSV. The CSV should use semicolon as separator (standard for Colombian Excel installations that use comma as decimal separator), include all fields (including original_description), and encode as UTF-8 with BOM for proper Spanish character display in Excel.
If the user wants to analyze another statement, they can simply upload a new file and the previous results are replaced. No history, no persistence in MVP.
Design requirements: mobile first, responsive, clean and modern, financial application appropriate colors (blues, greens, subtle), good use of whitespace, readable typography. All text in Spanish.

### ENVIRONMENT VARIABLES (Phase 1)
LLM_PROVIDER: which LLM to use, values "gemini" or "claude", default "gemini". GEMINI_API_KEY: Google API key for Gemini (required if LLM_PROVIDER is gemini). ANTHROPIC_API_KEY: Anthropic API key for Claude (required if LLM_PROVIDER is claude). MAX_FILE_SIZE_MB: maximum upload size, default 10. LLM_TEMPERATURE: temperature for LLM calls, default 0. LLM_MAX_TOKENS: max tokens for LLM response, default 4096.

### PROJECT STRUCTURE
The project is a monorepo with two top-level directories.
frontend: a React app created with Vite, using Tailwind CSS. Contains the single-page MVP interface. Standard Vite project structure.
backend: a Python FastAPI project. Structure inside backend:
main.py (FastAPI app initialization, CORS configuration, endpoint definitions)
requirements.txt (all Python dependencies)
llm_provider/ (the LLM abstraction module)
init.py
base.py (abstract LLMProvider class)
gemini_provider.py (Gemini implementation)
claude_provider.py (Claude implementation)
factory.py (get_llm_provider function)
pdf_extractor.py (PyMuPDF text extraction function)
analyzer.py (orchestrates the full pipeline: extraction, bank detection, structuring, validation)
validator.py (all validation logic: total matching, duplicate detection, date checking)
bank_profiles/ (directory containing YAML files)
_template.yaml
bancolombia.yaml
bank_profile_loader.py (reads and formats bank profiles)

### PHASE 2: FUTURE ADDITIONS (do not build now, architecture must accommodate)
The following features will be added in Phase 2. The coding agent should not implement any of these, but the code architecture should not prevent them from being added later.
User authentication and accounts using Supabase Auth. Database persistence using Supabase PostgreSQL with the following schema:
Table: users. Managed by Supabase Auth. No additional fields needed initially.
Table: statements. Columns: id (uuid, primary key, auto-generated), user_id (uuid, foreign key to auth.users), bank (text, the bank_id), statement_period_start (date), statement_period_end (date), total_billed (numeric), minimum_payment (numeric, nullable), payment_due_date (date), card_last_four_digits (text, nullable), validation_passed (boolean), validation_difference (numeric, nullable), created_at (timestamp with timezone, default now()), raw_text_hash (text, a hash of the extracted text to prevent duplicate uploads).
Table: transactions. Columns: id (uuid, primary key, auto-generated), statement_id (uuid, foreign key to statements), date (date), original_description (text), cleaned_description (text), amount (numeric), category (text), transaction_type (text), original_currency (text, nullable), original_amount (numeric, nullable), exchange_rate (numeric, nullable), is_flagged_duplicate (boolean, default false), created_at (timestamp with timezone, default now()).
Row Level Security on both tables. Users can only access their own data.
Additional API endpoints for Phase 2: POST /api/statements/save, GET /api/statements, GET /api/statements/{id}, DELETE /api/statements/{id}, GET /api/statistics.
Dashboard page showing aggregated statistics across all saved statements.
Statement history page listing all previously analyzed statements.
Multi-statement analysis: uploading several months to see trends. Budget setting per category. Recurring charge detection. OCR support for scanned statements. WhatsApp bot integration. Shared household accounts.



# IMPORTANT DEVELOPMENT NOTES FOR THE CODING AGENT
Do not attempt to hard-code parsing rules for specific banks. The entire point of this architecture is that the LLM handles interpretation and the bank profile YAML files guide it. The code should be bank-agnostic.
The PDF text extraction function should be a single function that works for any PDF. It receives bytes and an optional password, returns a list of objects with page number and text.
All LLM calls must go through the provider abstraction layer. No part of the codebase should import google.generativeai or anthropic directly except inside the respective provider files.
The bank profile loader should be a simple function that reads the YAML file from disk given a bank_id, parses it, and formats the contents into a readable text block for prompt injection. If the file doesn't exist, raise a clear error.
All monetary amounts in the backend should be handled as Decimal types (from Python's decimal module), never as floats. This prevents floating point errors in financial calculations.
The frontend should never have access to any API keys. All LLM calls happen on the backend.
CORS must be configured on the backend to allow requests from the frontend during local development (localhost on the Vite dev server port, typically 5173).
Include a README.md at the project root explaining how to set up and run both frontend and backend locally, including required environment variables.