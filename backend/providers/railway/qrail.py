"""
RailPilot AI - Qrail Provider
Secondary Railway Data Provider.
Docs: https://www.qrail.in/developers
"""
import time
from typing import Any, Dict, List, Optional
import httpx

from ...config import settings
from ..base import BaseProvider, NormalizedEnvelope, ProviderHealth
from .base import RailwayProvider


class QrailProvider(RailwayProvider):
    """Secondary Railway data provider using Qrail API (Free plan endpoints)."""

    def __init__(self, api_key: Optional[str] = None):
        super().__init__(name="qrail", enabled=True, priority=2)
        self.api_key = api_key or settings.QRAIL_API_KEY
        self.base_url = "https://api.qrail.in/v1"
        self.timeout = 10.0

    def is_configured(self) -> bool:
        return bool(self.api_key and self.api_key.strip())

    def _get_headers(self) -> Dict[str, str]:
        return {
            "Authorization": f"Bearer {self.api_key}",
            "Accept": "application/json",
            "User-Agent": "RailPilotAI/1.0",
        }

    async def health_check(self) -> ProviderHealth:
        if not self.is_configured():
            return ProviderHealth.UNCONFIGURED
        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.get(f"{self.base_url}/status", headers=self._get_headers())
                latency = (time.time() - start_time) * 1000
                if res.status_code == 200:
                    self.record_metrics(latency, success=True)
                    return ProviderHealth.ONLINE
                elif res.status_code in (401, 403):
                    self.record_metrics(latency, success=False, error_msg="Authentication/Plan error")
                    return ProviderHealth.DEGRADED
                else:
                    self.record_metrics(latency, success=False, error_msg=f"HTTP {res.status_code}")
                    return ProviderHealth.DEGRADED
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return ProviderHealth.OFFLINE

    async def search_trains(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        start_time = time.time()
        if not self.is_configured():
            if settings.DEMO_MODE:
                return self._mock_qrail_search(from_station, to_station, travel_date, start_time)
            return NormalizedEnvelope(
                success=False,
                data=[],
                provider_name=self.name,
                error="QRAIL_API_KEY is not configured.",
                latency_ms=(time.time() - start_time) * 1000,
            )

        if not self.circuit_breaker.can_execute():
            return NormalizedEnvelope(
                success=False,
                data=[],
                provider_name=self.name,
                error="Qrail circuit breaker OPEN.",
                latency_ms=(time.time() - start_time) * 1000,
            )

        url = f"{self.base_url}/trains/between-stations"
        params = {"fromStation": from_station.upper(), "toStation": to_station.upper()}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(url, params=params, headers=self._get_headers())
                latency = (time.time() - start_time) * 1000

                if res.status_code == 429:
                    retry_sec = int(res.headers.get("Retry-After", 60))
                    self.record_metrics(latency, success=False, error_msg="Rate limit")
                    return NormalizedEnvelope(
                        success=False,
                        data=[],
                        provider_name=self.name,
                        latency_ms=latency,
                        error="Qrail rate limit exceeded",
                        rate_limit_reset_sec=retry_sec,
                    )

                res.raise_for_status()
                payload = res.json()
                self.record_metrics(latency, success=True)
                normalized = self._normalize_qrail(payload.get("data", payload.get("trains", [])))
                return NormalizedEnvelope(
                    success=True,
                    data=normalized,
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="Data provided by Qrail.in (Secondary Provider)",
                )
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            if settings.DEMO_MODE:
                return self._mock_qrail_search(from_station, to_station, travel_date, start_time)
            return NormalizedEnvelope(
                success=False,
                data=[],
                provider_name=self.name,
                latency_ms=latency,
                error=f"Qrail query failed: {str(e)}",
            )

    async def get_schedule(self, train_number: str) -> NormalizedEnvelope:
        start_time = time.time()
        if not self.is_configured():
            if settings.DEMO_MODE:
                return NormalizedEnvelope(
                    success=True,
                    data={"train_number": train_number, "schedule_provider": "qrail_demo"},
                    provider_name=self.name,
                    latency_ms=(time.time() - start_time) * 1000,
                    is_mock=True,
                )
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                error="QRAIL_API_KEY is not configured.",
                latency_ms=(time.time() - start_time) * 1000,
            )

        url = f"{self.base_url}/trains/schedule"
        params = {"trainNo": train_number}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(url, params=params, headers=self._get_headers())
                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                self.record_metrics(latency, success=True)
                return NormalizedEnvelope(
                    success=True,
                    data=res.json(),
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="Data provided by Qrail.in",
                )
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                latency_ms=latency,
                error=f"Qrail schedule failed: {str(e)}",
            )

    async def get_pnr_status(self, pnr_number: str) -> NormalizedEnvelope:
        """Fetch PNR information supported under Qrail free-tier."""
        start_time = time.time()
        if not self.is_configured():
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                error="QRAIL_API_KEY is not configured.",
                latency_ms=(time.time() - start_time) * 1000,
            )
        url = f"{self.base_url}/pnr/status"
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(url, params={"pnr": pnr_number}, headers=self._get_headers())
                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                self.record_metrics(latency, success=True)
                return NormalizedEnvelope(
                    success=True,
                    data=res.json(),
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="PNR verification by Qrail.in",
                )
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return NormalizedEnvelope(
                success=False,
                data=None,
                provider_name=self.name,
                latency_ms=latency,
                error=f"Qrail PNR inquiry failed: {str(e)}",
            )

    async def get_live_status(self, train_number: str, start_date: Optional[str] = None) -> NormalizedEnvelope:
        # Strict adherence to instructions: Do not claim free access provides live running or fare availability
        return NormalizedEnvelope(
            success=False,
            data=None,
            provider_name=self.name,
            error="Live running status is not supported on Qrail free plan.",
        )

    async def find_split_routes(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        return NormalizedEnvelope(
            success=False,
            data=[],
            provider_name=self.name,
            error="Split routing capability is handled by primary routing engine.",
        )

    def _normalize_qrail(self, raw_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        normalized = []
        for t in raw_items:
            normalized.append({
                "train_number": str(t.get("trainNo") or t.get("number", "")),
                "train_name": t.get("trainName") or t.get("name", "Express"),
                "from_station": t.get("from") or "",
                "to_station": t.get("to") or "",
                "departure_time": t.get("departureTime") or "00:00",
                "arrival_time": t.get("arrivalTime") or "00:00",
                "duration_hours": t.get("duration", "N/A"),
                "available_classes": t.get("classes", ["SL", "3A"]),
                "running_days": t.get("days", ["Daily"]),
                "has_fare_data": False,
                "has_live_availability": False,  # Strict: free plan does not support live availability
            })
        return normalized

    def _mock_qrail_search(self, from_st: str, to_st: str, date: str, start: float) -> NormalizedEnvelope:
        fs, ts = from_st.upper(), to_st.upper()
        return NormalizedEnvelope(
            success=True,
            data=[
                {
                    "train_number": "12952",
                    "train_name": "Rajdhani Express (Qrail backup)",
                    "from_station": fs,
                    "to_station": ts,
                    "departure_time": "16:55",
                    "arrival_time": "08:35",
                    "duration_hours": "15h 40m",
                    "available_classes": ["3A", "2A", "1A"],
                    "running_days": ["Daily"],
                    "has_fare_data": False,
                    "has_live_availability": False,
                }
            ],
            provider_name=self.name,
            latency_ms=(time.time() - start) * 1000,
            is_mock=True,
            attribution="Simulated Qrail fallback dataset",
        )
