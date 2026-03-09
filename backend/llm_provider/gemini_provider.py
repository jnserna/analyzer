import logging
import os

import google.generativeai as genai

from .base import LLMProvider

logger = logging.getLogger(__name__)

# Threshold: calls requesting more than this many output tokens go to the large model.
# Bank detection asks for 64 tokens → small model.
# Transaction extraction asks for 32000 tokens → large model.
_LARGE_OUTPUT_THRESHOLD = 1000

_SMALL_MODEL = "gemini-2.0-flash"   # reliable, supports temperature=0, max 8192 output tokens
_LARGE_MODEL = "gemini-2.5-flash"   # thinking model, supports up to 65536 output tokens


class GeminiProvider(LLMProvider):
    """LLM provider implementation using Google Gemini.

    Routes calls to different models based on required output size:
    - Small calls (bank detection, ≤1000 tokens): gemini-2.0-flash
    - Large calls (transaction extraction, >1000 tokens): gemini-2.5-flash
    """

    def __init__(self) -> None:
        api_key = os.environ.get("GEMINI_API_KEY")
        if not api_key:
            raise EnvironmentError("GEMINI_API_KEY environment variable is not set.")
        genai.configure(api_key=api_key)

    def complete(
        self,
        system_prompt: str,
        user_message: str,
        temperature: float = 0.0,
        max_tokens: int = 4096,
    ) -> str:
        if max_tokens > _LARGE_OUTPUT_THRESHOLD:
            return self._call_large(system_prompt, user_message, max_tokens)
        return self._call_small(system_prompt, user_message, temperature, max_tokens)

    def _call_small(self, system_prompt: str, user_message: str, temperature: float, max_tokens: int) -> str:
        """Use gemini-2.0-flash for short-output tasks like bank detection."""
        logger.info("Gemini call → %s (max_tokens=%d)", _SMALL_MODEL, max_tokens)
        model = genai.GenerativeModel(
            model_name=_SMALL_MODEL,
            system_instruction=system_prompt,
            generation_config=genai.GenerationConfig(
                temperature=temperature,
                max_output_tokens=max_tokens,
            ),
        )
        response = model.generate_content(user_message)
        text = response.text
        if not text:
            logger.error("Empty response from %s. Candidates: %s", _SMALL_MODEL, response.candidates)
            raise ValueError("Gemini returned an empty response.")
        logger.info("Response received (%d chars)", len(text))
        return text

    def _call_large(self, system_prompt: str, user_message: str, max_tokens: int) -> str:
        """Use gemini-2.5-flash for large-output tasks like transaction extraction."""
        logger.info("Gemini call → %s (max_tokens=%d)", _LARGE_MODEL, max_tokens)
        model = genai.GenerativeModel(
            model_name=_LARGE_MODEL,
            system_instruction=system_prompt,
            generation_config=genai.GenerationConfig(
                temperature=1,  # required for thinking models
                max_output_tokens=max_tokens,
            ),
        )
        response = model.generate_content(user_message)

        # response.text can be empty for thinking models; fall back to iterating parts.
        text = response.text if response.text else self._extract_text_from_parts(response)

        if not text:
            logger.error("Empty response from %s. Candidates: %s", _LARGE_MODEL, response.candidates)
            raise ValueError("Gemini returned an empty response.")
        logger.info("Response received (%d chars)", len(text))
        return text

    @staticmethod
    def _extract_text_from_parts(response) -> str:
        """Manually concatenate non-thought text parts from the response."""
        try:
            parts = response.candidates[0].content.parts
            return "".join(
                part.text for part in parts
                if hasattr(part, "text") and not getattr(part, "thought", False)
            )
        except Exception:
            return ""
