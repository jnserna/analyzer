import os
import yaml


PROFILES_DIR = os.path.join(os.path.dirname(__file__), "bank_profiles")


class BankProfileNotFoundError(Exception):
    """Raised when no profile YAML file exists for the given bank_id."""


def load_bank_profile(bank_id: str) -> dict:
    """
    Load and parse the YAML bank profile for the given bank_id.

    Args:
        bank_id: The bank identifier string (e.g. "bancolombia").

    Returns:
        Parsed profile as a Python dictionary.

    Raises:
        BankProfileNotFoundError: If the corresponding YAML file does not exist.
    """
    profile_path = os.path.join(PROFILES_DIR, f"{bank_id}.yaml")
    if not os.path.isfile(profile_path):
        raise BankProfileNotFoundError(
            f"No bank profile found for '{bank_id}'. "
            f"Expected file: {profile_path}"
        )
    with open(profile_path, "r", encoding="utf-8") as f:
        profile = yaml.safe_load(f)
    return profile


def format_bank_profile_for_prompt(profile: dict) -> str:
    """
    Convert a bank profile dictionary into a readable text block
    suitable for injection into an LLM prompt.

    Args:
        profile: The parsed bank profile dictionary.

    Returns:
        A formatted multi-line string describing the bank's statement format.
    """
    lines = []
    lines.append(f"Bank: {profile.get('bank_name', 'Unknown')}")
    lines.append(f"Date format used in statement: {profile.get('date_format', 'Unknown')}")
    lines.append(f"Currency format: {profile.get('currency_format', 'Unknown')}")
    lines.append("")

    lines.append("Transaction table structure:")
    lines.append(_indent(profile.get("transaction_table_structure", "Not specified")))
    lines.append("")

    lines.append(f"Label for total amount billed: {profile.get('total_billed_label', 'Not specified')}")
    lines.append(f"Label for minimum payment: {profile.get('minimum_payment_label', 'Not specified')}")
    lines.append(f"Label for payment due date: {profile.get('payment_due_date_label', 'Not specified')}")
    lines.append("")

    lines.append("International purchases section:")
    lines.append(_indent(profile.get("international_purchases_section", "Not specified")))
    lines.append("")

    lines.append("Cash advance format:")
    lines.append(_indent(profile.get("cash_advance_format", "Not specified")))
    lines.append("")

    lines.append("Fees and charges labels:")
    lines.append(_indent(profile.get("fees_and_charges", "Not specified")))
    lines.append("")

    lines.append("Known quirks and formatting behaviors:")
    lines.append(_indent(profile.get("known_quirks", "None")))
    lines.append("")

    lines.append("Additional LLM instructions for this bank:")
    lines.append(_indent(profile.get("llm_instructions", "None")))

    return "\n".join(lines)


def _indent(text: str, prefix: str = "  ") -> str:
    """Indent each line of a multi-line string."""
    if not text:
        return f"{prefix}(none)"
    return "\n".join(f"{prefix}{line}" for line in str(text).strip().splitlines())
