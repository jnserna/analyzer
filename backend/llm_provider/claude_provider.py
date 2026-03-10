import os
import anthropic
from .base import LLMProvider


class ClaudeProvider(LLMProvider):
    """LLM provider implementation using Anthropic Claude."""

    MODEL = "claude-sonnet-4-20250514"

    def __init__(self) -> None:
        api_key = os.environ.get("ANTHROPIC_API_KEY")
        if not api_key:
            raise EnvironmentError("ANTHROPIC_API_KEY environment variable is not set.")
        self._client = anthropic.Anthropic(api_key=api_key)

    def complete(
        self,
        system_prompt: str,
        user_message: str,
        temperature: float = 0.0,
        max_tokens: int = 4096,
    ) -> str:
        # Use streaming to support large max_tokens values.
        # The SDK requires streaming for requests that may take longer than 10 minutes.
        with self._client.messages.stream(
            model=self.MODEL,
            max_tokens=max_tokens,
            temperature=temperature,
            system=system_prompt,
            messages=[{"role": "user", "content": user_message}],
        ) as stream:
            return stream.get_final_text()
