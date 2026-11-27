"""
RailPilot AI - Flights Mock Provider
Returns PROVIDER_NOT_CONFIGURED by default, with demo fixtures clearly marked is_mock=True.
"""
import time
from typing import Optional
from ...config import settings
from ..base import NormalizedEnvelope, ProviderHealth
from .base import FlightProvider


class MockFlightProvider(FlightProvider):
    """Flight provider placeholder until live flight credentials are integrated."""

    def __init__(self):
        super().__init__(name="flights_future", enabled=False, priority=99)

    def is_configured(self) -> bool:
        return False

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth.UNCONFIGURED

    async def search_flights(
        self, origin: str, destination: str, departure_date: str, passengers: int = 1
    ) -> NormalizedEnvelope:
        start_time = time.time()
        if not settings.DEMO_MODE:
            return NormalizedEnvelope(
                success=False,
                data=[],
                provider_name=self.name,
                error="PROVIDER_NOT_CONFIGURED: Flight search APIs (e.g., Amadeus/Duffel) are not configured for this phase.",
                latency_ms=(time.time() - start_time) * 1000,
                is_mock=True,
            )

        mock_data = [
            {
                "offer_id": "fl_demo_601",
                "airline": "Air India",
                "flight_number": "AI-805",
                "departure_airport": origin.upper(),
                "arrival_airport": destination.upper(),
                "departure_time": "08:00",
                "arrival_time": "10:15",
                "duration_hours": "2h 15m",
                "stops": 0,
                "price": 85.0,
                "currency": "USD",
                "is_mock": True,
            },
            {
                "offer_id": "fl_demo_602",
                "airline": "IndiGo",
                "flight_number": "6E-2041",
                "departure_airport": origin.upper(),
                "arrival_airport": destination.upper(),
                "departure_time": "14:30",
                "arrival_time": "16:40",
                "duration_hours": "2h 10m",
                "stops": 0,
                "price": 72.0,
                "currency": "USD",
                "is_mock": True,
            }
        ]
        return NormalizedEnvelope(
            success=True,
            data=mock_data,
            provider_name=self.name,
            latency_ms=(time.time() - start_time) * 1000,
            is_mock=True,
            attribution="Simulated flight options (Future provider interface)",
        )
