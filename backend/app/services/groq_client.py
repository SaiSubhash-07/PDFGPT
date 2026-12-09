import json
import logging
import random
import re
import time
from typing import Any, Dict, Generator, List, Optional, Tuple

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class GroqServiceError(RuntimeError):
    def __init__(self, message: str, error_kind: str = "provider_error") -> None:
        super().__init__(message)
        self.error_kind = error_kind


def _status_code_from_exc(exc: Exception) -> Optional[int]:
    code = getattr(exc, "status_code", None)
    if code is not None:
        return int(code)
    resp = getattr(exc, "response", None)
    return int(resp.status_code) if resp is not None and getattr(resp, "status_code", None) else None


def _retry_after_seconds(exc: Exception, default_wait: float = 0.6) -> float:
    resp = getattr(exc, "response", None)
    if resp is not None:
        headers = getattr(resp, "headers", None) or {}
        ra = headers.get("retry-after") or headers.get("Retry-After")
        if ra is not None:
            try:
                return min(2.0, max(0.1, float(ra)))
            except (TypeError, ValueError):
                pass
    return min(2.0, default_wait + random.uniform(0.05, 0.25))


class GroqClientService:
    """
    Production Groq Cloud client with configurable models, automatic fallback on rate-limit
    or availability errors, streaming support, and structured JSON output parsing.
    """

    def __init__(self) -> None:
        self._settings = get_settings()

    @property
    def is_configured(self) -> bool:
        key = (self._settings.GROQ_API_KEY or "").strip()
        return bool(key and key != "your_groq_api_key_here")

    def _get_client(self, timeout_seconds: Optional[float] = None):
        from groq import Groq

        timeout_val = float(timeout_seconds if timeout_seconds is not None else self._settings.GROQ_TIMEOUT_SECONDS)
        return Groq(
            api_key=self._settings.GROQ_API_KEY,
            timeout=max(5.0, timeout_val),
            # Disable hidden SDK retries so outer model chain & deadline budget stay bounded
            max_retries=0,
        )

    def _model_chain(self, prefer_fast: bool = False) -> List[str]:
        primary = self._settings.GROQ_FAST_MODEL if prefer_fast else self._settings.GROQ_PRIMARY_MODEL
        chain = [primary]
        for m in self._settings.fallback_model_list:
            if m and m not in chain:
                chain.append(m)
        return chain

    def complete(
        self,
        messages: List[Dict[str, str]],
        prefer_fast: bool = False,
        temperature: float = 0.25,
        max_tokens: int = 1600,
        json_mode: bool = False,
        deadline_ts: Optional[float] = None,
        max_models: Optional[int] = None,
        max_attempts_per_model: int = 2,
    ) -> Tuple[str, str]:
        if not self.is_configured:
            raise GroqServiceError("GROQ_API_KEY is not configured in backend environment.", error_kind="unconfigured")

        models = self._model_chain(prefer_fast=prefer_fast)
        if max_models and max_models > 0:
            models = models[:max_models]

        last_error: Optional[Exception] = None
        last_kind = "provider_error"
        for model_id in models:
            for attempt in range(max(1, max_attempts_per_model)):
                remaining = (deadline_ts - time.monotonic()) if deadline_ts is not None else float(self._settings.GROQ_TIMEOUT_SECONDS)
                if deadline_ts is not None and remaining <= 2.0:
                    raise GroqServiceError(
                        "Groq generation reached the backend time budget before completing.",
                        error_kind="timeout",
                    )
                call_timeout = min(float(self._settings.GROQ_TIMEOUT_SECONDS), max(5.0, remaining - 1.0))
                try:
                    client = self._get_client(timeout_seconds=call_timeout)
                except TypeError:
                    client = self._get_client()
                try:
                    kwargs: Dict[str, Any] = {
                        "model": model_id,
                        "messages": messages,
                        "temperature": temperature,
                        "max_tokens": max_tokens,
                    }
                    if json_mode:
                        kwargs["response_format"] = {"type": "json_object"}
                    resp = client.chat.completions.create(**kwargs)
                    content = (resp.choices[0].message.content or "").strip() if resp and resp.choices else ""
                    if not content:
                        last_kind = "empty_response"
                        last_error = ValueError(f"Model {model_id} returned empty response content.")
                        logger.warning("Groq model %s returned empty content; trying fallback...", model_id)
                        break
                    return content, model_id
                except Exception as exc:
                    last_error = exc
                    sc = _status_code_from_exc(exc)
                    msg_low = str(exc).lower()
                    if sc in (401, 403):
                        raise GroqServiceError(
                            "Groq authentication rejected (invalid credentials).",
                            error_kind="invalid_credentials",
                        ) from exc
                    if "timeout" in msg_low or "timed out" in msg_low:
                        last_kind = "timeout"
                    elif sc == 429:
                        last_kind = "rate_limit"
                    elif sc in (404, 400) or "decommissioned" in msg_low or "does not exist" in msg_low:
                        last_kind = "model_unavailable"
                    else:
                        last_kind = "provider_error"

                    can_retry_same = sc in (429, 502, 503, 504) and attempt + 1 < max_attempts_per_model
                    if can_retry_same:
                        wait_s = _retry_after_seconds(exc)
                        if deadline_ts is not None and (deadline_ts - time.monotonic()) <= wait_s + 4.0:
                            logger.warning("Skipping retry on %s due to remaining backend deadline", model_id)
                            break
                        logger.warning("Groq model %s transient status %s; retrying after %.2fs", model_id, sc, wait_s)
                        time.sleep(wait_s)
                        continue
                    logger.warning("Groq model %s failed (%s); trying fallback...", model_id, exc)
                    break

        raise GroqServiceError(f"All configured Groq models failed: {last_error}", error_kind=last_kind)

    def stream_chat(
        self,
        messages: List[Dict[str, str]],
        prefer_fast: bool = False,
        temperature: float = 0.25,
        max_tokens: int = 1800,
    ) -> Generator[Tuple[str, str], None, None]:
        """Yields (token_delta, model_id) tuples from Groq streaming API with model fallback."""
        if not self.is_configured:
            raise GroqServiceError("GROQ_API_KEY is not configured in backend environment.")

        client = self._get_client()
        last_error: Optional[Exception] = None
        for model_id in self._model_chain(prefer_fast=prefer_fast):
            for attempt in range(2):
                try:
                    stream = client.chat.completions.create(
                        model=model_id,
                        messages=messages,
                        temperature=temperature,
                        max_tokens=max_tokens,
                        stream=True,
                    )
                    emitted = False
                    for chunk in stream:
                        delta = chunk.choices[0].delta.content if chunk.choices else None
                        if delta:
                            emitted = True
                            yield delta, model_id
                    if emitted:
                        return
                    break
                except Exception as exc:
                    last_error = exc
                    sc = _status_code_from_exc(exc)
                    if sc in (401, 403):
                        raise GroqServiceError("Groq authentication rejected (invalid credentials).") from exc
                    if sc in (429, 502, 503, 504) and attempt == 0:
                        wait_s = _retry_after_seconds(exc)
                        logger.warning("Groq stream %s transient status %s; retrying after %.2fs", model_id, sc, wait_s)
                        time.sleep(wait_s)
                        continue
                    logger.warning("Groq stream failed on %s (%s); trying fallback...", model_id, exc)
                    break

        raise GroqServiceError(f"Groq streaming failed across all fallback models: {last_error}")

    def generate_json(
        self,
        messages: List[Dict[str, str]],
        prefer_fast: bool = False,
        temperature: float = 0.2,
        max_tokens: int = 2400,
    ) -> Tuple[Dict[str, Any], str]:
        raw, model_id = self.complete(
            messages=messages,
            prefer_fast=prefer_fast,
            temperature=temperature,
            max_tokens=max_tokens,
            json_mode=True,
        )
        parsed = _extract_json_object(raw)
        return parsed, model_id


def _extract_json_object(raw: str) -> Dict[str, Any]:
    text = (raw or "").strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if match:
            return json.loads(match.group(0))
        raise


def get_groq_service() -> GroqClientService:
    return GroqClientService()
