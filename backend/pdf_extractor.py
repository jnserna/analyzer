from typing import Optional
import fitz  # PyMuPDF


class PDFPasswordRequired(Exception):
    """Raised when a PDF is password-protected and no password was provided."""


class PDFWrongPassword(Exception):
    """Raised when the provided password is incorrect."""


class PDFNoTextError(Exception):
    """Raised when no extractable text is found (likely a scanned document)."""


def extract_text_from_pdf(
    pdf_bytes: bytes,
    password: Optional[str] = None,
) -> list[dict]:
    """
    Extract text from every page of a PDF given its raw bytes.

    Args:
        pdf_bytes: Raw PDF file content.
        password: Optional decryption password.

    Returns:
        A list of dicts with keys:
          - page (int): 1-based page number.
          - text (str): Full raw text of the page.

    Raises:
        PDFPasswordRequired: PDF is encrypted and no password was supplied.
        PDFWrongPassword: Supplied password did not decrypt the PDF.
        PDFNoTextError: PDF has no extractable text on any page.
    """
    doc = fitz.open(stream=pdf_bytes, filetype="pdf")

    if doc.is_encrypted:
        if password is None:
            doc.close()
            raise PDFPasswordRequired(
                "The PDF is password-protected. Please provide the password."
            )
        result = doc.authenticate(password)
        if result == 0:
            doc.close()
            raise PDFWrongPassword(
                "The provided password is incorrect."
            )

    pages = []
    for page_number in range(len(doc)):
        page = doc.load_page(page_number)
        text = page.get_text("text")
        if text and text.strip():
            pages.append({"page": page_number + 1, "text": text})

    doc.close()

    if not pages:
        raise PDFNoTextError(
            "No extractable text found in this PDF. It may be a scanned document."
        )

    return pages
