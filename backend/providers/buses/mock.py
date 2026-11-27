"""
RailPilot AI - Bus Mock Provider
Returns PROVIDER_NOT_CONFIGURED by default, with demo fixtures clearly marked is_mock=True.
"""
import time
from typing import Optional
from ...config import settings
from ..base import NormalizedEnvelope, ProviderHealth
from .base import BusProvider


class MockBusProvider(BusProvider):
    """Bus provider placeholder until live bus credentials (e.g. redBus/AbhiBus) are integrated."""

    def __init__(self):
        super().__init__(name="buses_future", enabled=False, priority=99)

    def is_configured(self) -> bool:
        return False

    async def health_check(self) -> ProviderHealth:
        return ProviderHealth.UNCONFIGURED

    async def search_buses(
        self, origin: str, destination: str, travel_date: str
    ) -> NormalizedEnvelope:
        start_time = time.time()
        if not settings.DEMO_MODE:
            return NormalizedEnvelope(
                success=False,
                data=[],
                provider_name=self.name,
                error="PROVIDER_NOT_CONFIGURED: Bus search APIs are not configured for this development phase.",
                latency_ms=(time.time() - start_time) * 1000,
                is_mock=True,
            )

        mock_data = [
            {
                "trip_id": "bus_demo_101",
                "operator": "IntrCity SmartBus",
                "bus_type": "AC Sleeper (2+1)",
                "from_city": origin,
                "to_city": destination,
                "departure_time": "21:30",
                "arrival_time": "06:45",
                "duration_hours": "9h 15m",
                "fare": 950.0,
                "currency": "INR",
                "seats_available": 14,
                "is_mock": True,
            },
            {
                "trip_id": "bus_demo_102",
                "operator": "Zingbus",
                "bus_type": "Multi-Axle Volvo Semi-Sleeper",
                "from_city": origin,
                "to_city": destination,
                "departure_time": "22:15",
                "arrival_time": "07:30",
                "duration_hours": "9h 15m",
                "fare": 890.0,
                "currency": "INR",
                "seats_available": 8,
                "is_mock": True,
            }
        ]
        return NormalizedEnvelope(
            success=True,
            data=mock_data,
            provider_name=self.name,
            latency_ms=(time.time() - start_time) * 1000,
            is_mock=True,
            attribution="Simulated bus connection options (Future provider interface)",
        )
