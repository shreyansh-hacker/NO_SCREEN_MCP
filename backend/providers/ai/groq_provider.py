"""
RailPilot AI - Groq AI Assistant Provider
Natural language understanding, preference extraction, structured planning, and tool calling.
Docs: Groq OpenAI-compatible Chat Completions API
"""
import json
import time
from typing import Any, Dict, List, Optional
import httpx

from ...config import settings
from ..base import BaseProvider, NormalizedEnvelope, ProviderHealth


class GroqAiProvider(BaseProvider):
    """AI Assistant interface powered by Groq ultra-fast LLM inference."""

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        super().__init__(name="groq", enabled=True, priority=1)
        self.api_key = api_key or settings.GROQ_API_KEY
        self.model = model or settings.GROQ_MODEL
        self.endpoint = "https://api.groq.com/openai/v1/chat/completions"
        self.timeout = 30.0

    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key.strip())

    def _get_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
            "User-Agent": "RailPilotAI/1.0",
        }

    async def health_check(self) -> ProviderHealth:
        if not self.is_configured():
            return ProviderHealth.UNCONFIGURED
        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                res = await client.post(
                    self.endpoint,
                    headers=self._get_headers(),
                    json={
                        "model": self.model,
                        "messages": [{"role": "user", "content": "ping"}],
                        "max_tokens": 5,
                    },
                )
                latency = (time.time() - start_time) * 1000
                if res.status_code == 200:
                    self.record_metrics(latency, success=True)
                    return ProviderHealth.ONLINE
                elif res.status_code in (401, 403):
                    self.record_metrics(latency, success=False, error_msg="Auth failure")
                    return ProviderHealth.DEGRADED
                else:
                    self.record_metrics(latency, success=False, error_msg=f"HTTP {res.status_code}")
                    return ProviderHealth.DEGRADED
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return ProviderHealth.OFFLINE

    async def plan_travel(
        self, user_prompt: str, user_preferences: Optional[Dict[str, Any]] = None, budget_limit: Optional[float] = None
    ) -> NormalizedEnvelope:
        """Analyze natural language travel prompt and produce a structured travel plan."""
        start_time = time.time()
        system_prompt = (
            "You are RailPilot AI, an autonomous zero-screen railway and multi-modal travel orchestrator. "
            "Analyze the user's travel request and extract:\n"
            "1. origin_city and destination_city\n"
            "2. travel_date (YYYY-MM-DD)\n"
            "3. budget_amount and currency\n"
            "4. travel_preferences (speed, comfort, scenery, budget)\n"
            "5. recommended_itinerary_steps\n"
            "6. explainable_recommendation\n"
            "Return ONLY valid JSON matching this schema."
        )

        if not self.is_configured():
            if settings.DEMO_MODE:
                return self._mock_ai_plan(user_prompt, start_time)
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                error="GROQ_API_KEY is not configured.",
                latency_ms=(time.time() - start_time) * 1000,
            )

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {
                    "role": "user",
                    "content": f"User Request: {user_prompt}\nUser Preferences: {json.dumps(user_preferences or {})}\nBudget Cap: {budget_limit}",
                },
            ],
            "response_format": {"type": "json_object"},
            "temperature": 0.2,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.post(self.endpoint, headers=self._get_headers(), json=payload)
                if res.status_code == 404:
                    # Model not available on this tier; fallback to accessible high-performance model
                    payload["model"] = "qwen/qwen3.8-27b"
                    res = await client.post(self.endpoint, headers=self._get_headers(), json=payload)

                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                data = res.json()
                content = data["choices"][0]["message"]["content"]
                parsed = json.loads(content)
                self.record_metrics(latency, success=True)
                return NormalizedEnvelope(
                    success=True,
                    data=parsed,
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution=f"Synthesized by Groq ({payload['model']})",
                )
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            if settings.DEMO_MODE:
                return self._mock_ai_plan(user_prompt, start_time)
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                latency_ms=latency,
                error=f"Groq inference error: {str(e)}",
            )

    def _mock_ai_plan(self, prompt: str, start: float) -> NormalizedEnvelope:
        return NormalizedEnvelope(
            success=True,
            data={
                "origin_city": "New Delhi",
                "destination_city": "Mumbai",
                "travel_date": "2026-12-05",
                "budget_amount": 250.0,
                "currency": "USD",
                "travel_preferences": {
                    "mode": "train",
                    "comfort_class": "2A",
                    "scenic_preference": "high",
                },
                "recommended_itinerary_steps": [
                    {
                        "step_order": 1,
                        "type": "train",
                        "title": "Rajdhani Express (Train 12952)",
                        "departure": "16:55 NDLS",
                        "arrival": "08:35 MMCT",
                        "cost": 36.0,
                        "reason": "Highest punctuality rating with dinner and breakfast included.",
                    },
                    {
                        "step_order": 2,
                        "type": "hotel",
                        "title": "Boutique Heritage Suite (Colaba)",
                        "nights": 2,
                        "cost_per_night": 75.0,
                        "platform": "Booking.com",
                        "reason": "Centrally located with direct walking access to Gateway of India.",
                    },
                ],
                "explainable_recommendation": (
                    "Chosen overnight premium train avoids airport terminal security queues and saves one hotel night, "
                    "staying well within the specified $250 total budget."
                ),
            },
            provider_name=self.name,
            latency_ms=(time.time() - start) * 1000,
            is_mock=True,
            attribution="Simulated Groq AI planner fallback",
        )
