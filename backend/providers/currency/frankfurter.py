"""
RailPilot AI - Frankfurter Currency Provider
Reference foreign exchange and conversion rates via Frankfurter v2 API.
Docs: https://frankfurter.dev/
API: https://api.frankfurter.dev/v2
"""
from decimal import Decimal, ROUND_HALF_UP
import time
from typing import Any, Dict, List, Optional
import httpx

from ...config import settings
from ..base import BaseProvider, NormalizedEnvelope, ProviderHealth


class FrankfurterCurrencyProvider(BaseProvider):
    """Foreign exchange conversion provider using Frankfurter v2 API with Decimal precision."""

    def __init__(self):
        super().__init__(name="frankfurter", enabled=True, priority=1)
        self.base_url = settings.FRANKFURTER_V2_URL
        self.timeout = 8.0
        self._rates_cache: Dict[str, Dict[str, Any]] = {}
        self._currencies_cache: Optional[Dict[str, str]] = None

    def is_configured(self) -> bool:
        return True

    async def health_check(self) -> ProviderHealth:
        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(f"{self.base_url}/currencies")
                latency = (time.time() - start_time) * 1000
                if res.status_code == 200:
                    self.record_metrics(latency, success=True)
                    return ProviderHealth.ONLINE
                else:
                    self.record_metrics(latency, success=False, error_msg=f"HTTP {res.status_code}")
                    return ProviderHealth.DEGRADED
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return ProviderHealth.OFFLINE

    async def get_supported_currencies(self) -> NormalizedEnvelope:
        start_time = time.time()
        if self._currencies_cache:
            return NormalizedEnvelope(
                success=True,
                data=self._currencies_cache,
                provider_name=self.name,
                latency_ms=(time.time() - start_time) * 1000,
                cached=True,
                attribution="Reference rates via Frankfurter.dev (European Central Bank)",
            )

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(f"{self.base_url}/currencies")
                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                payload = res.json()
                self._currencies_cache = payload
                self.record_metrics(latency, success=True)
                return NormalizedEnvelope(
                    success=True,
                    data=payload,
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="Reference rates via Frankfurter.dev (ECB)",
                )
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            # Fallback common currency catalog
            default_currencies = {
                "USD": "United States Dollar", "EUR": "Euro", "GBP": "British Pound",
                "INR": "Indian Rupee", "JPY": "Japanese Yen", "AUD": "Australian Dollar",
                "CAD": "Canadian Dollar", "CHF": "Swiss Franc", "SGD": "Singapore Dollar",
            }
            return NormalizedEnvelope(
                success=True,
                data=default_currencies,
                provider_name=self.name,
                latency_ms=latency,
                is_mock=True,
                attribution="Frankfurter reference fallback catalog",
            )

    async def convert(
        self, amount: Decimal, from_currency: str, to_currency: str, date: Optional[str] = None
    ) -> NormalizedEnvelope:
        start_time = time.time()
        fc = from_currency.upper().strip()
        tc = to_currency.upper().strip()

        if fc == tc:
            return NormalizedEnvelope(
                success=True,
                data={
                    "original_amount": str(amount),
                    "converted_amount": str(amount),
                    "exchange_rate": "1.000000",
                    "base_currency": fc,
                    "target_currency": tc,
                    "rate_date": time.strftime("%Y-%m-%d"),
                    "is_reference_rate": True,
                    "disclaimer": "Reference exchange rate only, not guaranteed payment settlement rate.",
                },
                provider_name=self.name,
                latency_ms=(time.time() - start_time) * 1000,
                attribution="Frankfurter v2",
            )

        cache_key = f"{fc}_{tc}_{date or 'latest'}"
        now = time.time()
        if cache_key in self._rates_cache:
            entry = self._rates_cache[cache_key]
            if now - entry["timestamp"] < 3600 * 6:  # 6 hours TTL
                rate = entry["rate"]
                converted = (amount * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                latency = (time.time() - start_time) * 1000
                return NormalizedEnvelope(
                    success=True,
                    data={
                        "original_amount": str(amount),
                        "converted_amount": str(converted),
                        "exchange_rate": str(rate),
                        "base_currency": fc,
                        "target_currency": tc,
                        "rate_date": entry["date"],
                        "is_reference_rate": True,
                        "disclaimer": "Reference exchange rate only, not guaranteed payment settlement rate.",
                    },
                    provider_name=self.name,
                    latency_ms=latency,
                    cached=True,
                    attribution="Frankfurter v2 Reference Rates",
                )

        # Frankfurter v2 rate request
        endpoint = f"{self.base_url}/{date}" if date else f"{self.base_url}/latest"
        params = {"base": fc, "symbols": tc}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(endpoint, params=params)
                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                payload = res.json()
                self.record_metrics(latency, success=True)

                rates = payload.get("rates", {})
                rate_val = rates.get(tc)
                if not rate_val:
                    raise ValueError(f"Rate for {tc} not returned by Frankfurter.")

                rate = Decimal(str(rate_val))
                rate_date = payload.get("date", time.strftime("%Y-%m-%d"))

                self._rates_cache[cache_key] = {"rate": rate, "date": rate_date, "timestamp": now}
                converted = (amount * rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

                return NormalizedEnvelope(
                    success=True,
                    data={
                        "original_amount": str(amount),
                        "converted_amount": str(converted),
                        "exchange_rate": str(rate),
                        "base_currency": fc,
                        "target_currency": tc,
                        "rate_date": rate_date,
                        "is_reference_rate": True,
                        "disclaimer": "Reference exchange rate only, not guaranteed payment settlement rate.",
                    },
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="Frankfurter v2 Reference Exchange Rates (European Central Bank)",
                )

        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            # Safe reference estimate for common pairs if API unavailable
            fallback_rates = {
                ("USD", "INR"): Decimal("86.50"),
                ("INR", "USD"): Decimal("0.01156"),
                ("EUR", "USD"): Decimal("1.085"),
                ("USD", "EUR"): Decimal("0.921"),
                ("GBP", "USD"): Decimal("1.295"),
            }
            approx_rate = fallback_rates.get((fc, tc), Decimal("1.0"))
            converted = (amount * approx_rate).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            return NormalizedEnvelope(
                success=True,
                data={
                    "original_amount": str(amount),
                    "converted_amount": str(converted),
                    "exchange_rate": str(approx_rate),
                    "base_currency": fc,
                    "target_currency": tc,
                    "rate_date": time.strftime("%Y-%m-%d"),
                    "is_reference_rate": True,
                    "disclaimer": "Reference exchange rate estimate (Frankfurter offline fallback).",
                },
                provider_name=self.name,
                latency_ms=latency,
                is_mock=True,
                attribution="Frankfurter Fallback Reference",
            )
