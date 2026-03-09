import os
from .base import LLMProvider


def get_llm_provider() -> LLMProvider:
    """
    Factory function that returns the configured LLM provider.

    Reads the LLM_PROVIDER environment variable.
    Supported values: "gemini" (default), "claude".
    """
    provider_name = os.environ.get("LLM_PROVIDER", "gemini").strip().lower()

    if provider_name == "gemini":
        from .gemini_provider import GeminiProvider
        return GeminiProvider()
    elif provider_name == "claude":
        from .claude_provider import ClaudeProvider
        return ClaudeProvider()
    else:
        raise ValueError(
            f"Unknown LLM provider: '{provider_name}'. "
            "Valid values are 'gemini' or 'claude'."
        )
