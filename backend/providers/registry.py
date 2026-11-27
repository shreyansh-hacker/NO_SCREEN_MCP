"""
RailPilot AI - Provider Registry & Router
Central coordinator managing provider health, priority, circuit breaking, fallback, and capability matching.
"""
import asyncio
from typing import Any, Dict, List, Optional
from .base import BaseProvider, NormalizedEnvelope, ProviderHealth
from .railway.base import RailwayProvider
from .railway.railcore import RailCoreProvider
from .railway.qrail import QrailProvider
from .hotels.base import HotelsProvider
from .hotels.stayingapi import StayingApiProvider
from .weather.open_meteo import OpenMeteoWeatherProvider
from .currency.frankfurter import FrankfurterCurrencyProvider
from .flights.base import FlightProvider
from .flights.mock import MockFlightProvider
from .buses.base import BusProvider
from .buses.mock import MockBusProvider
from .ai.groq_provider import GroqAiProvider


class ProviderRegistry:
    """Registry maintaining active provider instances."""

    def __init__(self):
        # AI
        self.groq = GroqAiProvider()

        # Railway
        self.railcore = RailCoreProvider()
        self.qrail = QrailProvider()

        # Hotels
        self.stayingapi = StayingApiProvider()

        # Weather & Currency
        self.open_meteo = OpenMeteoWeatherProvider()
        self.frankfurter = FrankfurterCurrencyProvider()

        # Flights & Buses
        self.flights = MockFlightProvider()
        self.buses = MockBusProvider()

        # Railway router preference: 'railcore' (primary) or 'qrail' (secondary)
        self.primary_railway = "railcore"
        self.secondary_railway = "qrail"

    def get_all_providers(self) -> List[BaseProvider]:
        return [
            self.groq,
            self.railcore,
            self.qrail,
            self.stayingapi,
            self.open_meteo,
            self.frankfurter,
            self.flights,
            self.buses,
        ]

    def get_provider_by_name(self, name: str) -> Optional[BaseProvider]:
        name = name.lower().strip()
        for p in self.get_all_providers():
            if p.name.lower() == name:
                return p
        return None

    async def run_all_health_checks(self) -> Dict[str, Dict[str, Any]]:
        """Run concurrent health checks across all providers."""
        results = {}
        providers = self.get_all_providers()
        tasks = [p.health_check() for p in providers]
        health_statuses = await asyncio.gather(*tasks, return_exceptions=True)

        for p, status in zip(providers, health_statuses):
            if isinstance(status, Exception):
                p_health = ProviderHealth.OFFLINE
                err = str(status)
            else:
                p_health = status
                err = p.last_error

            results[p.name] = {
                "health": p_health.value,
                "configured": p.is_configured(),
                "enabled": p.enabled,
                "priority": p.priority,
                "circuit_state": p.circuit_breaker.state.value,
                "total_calls": p.total_calls,
                "failed_calls": p.failed_calls,
                "avg_latency_ms": (
                    round(p.total_latency_ms / p.total_calls, 2)
                    if p.total_calls > 0
                    else 0.0
                ),
                "last_error": err,
                "last_called_at": p.last_called_at,
            }
        return results


class ProviderRouter:
    """Smart router orchestrating primary/secondary provider calls with capability-aware fallback."""

    def __init__(self, registry: ProviderRegistry):
        self.registry = registry

    async def search_trains(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        """Route train search between RailCore (primary) and Qrail (secondary) when appropriate."""
        primary_name = self.registry.primary_railway
        primary_p: RailwayProvider = (
            self.registry.railcore if primary_name == "railcore" else self.registry.qrail
        )
        backup_p: RailwayProvider = (
            self.registry.qrail if primary_name == "railcore" else self.registry.railcore
        )

        # Attempt primary provider if enabled
        if primary_p.enabled:
            result = await primary_p.search_trains(from_station, to_station, travel_date)
            if result.success and (result.data or not backup_p.enabled):
                return result

        # Fallback to secondary provider if permitted and primary failed
        if backup_p.enabled:
            backup_result = await backup_p.search_trains(from_station, to_station, travel_date)
            if backup_result.success:
                backup_result.attribution = f"Fallback result via {backup_p.name} (Primary {primary_p.name} unavailable)"
                return backup_result

        # If both fail, return best attempt error
        return NormalizedEnvelope(
            success=False,
            data=[],
            provider_name=primary_p.name,
            error=f"Both railway providers ({primary_p.name}, {backup_p.name}) failed or are unconfigured.",
        )

    async def get_train_schedule(self, train_number: str) -> NormalizedEnvelope:
        """Fetch train schedule with secondary fallback."""
        if self.registry.railcore.enabled:
            res = await self.registry.railcore.get_schedule(train_number)
            if res.success:
                return res

        if self.registry.qrail.enabled:
            return await self.registry.qrail.get_schedule(train_number)

        return NormalizedEnvelope(
            success=False,
            data=None,
            provider_name="railway_router",
            error="Unable to retrieve schedule from railway providers.",
        )

    async def get_train_status(self, train_number: str, start_date: Optional[str] = None) -> NormalizedEnvelope:
        """Fetch live running status (Strict capability rule: only RailCore supports running status)."""
        if self.registry.railcore.enabled:
            return await self.registry.railcore.get_live_status(train_number, start_date)
        return NormalizedEnvelope(
            success=False,
            data=None,
            provider_name="railway_router",
            error="Live running status requires RailCore to be enabled and configured.",
        )

    async def find_split_routes(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        return await self.registry.railcore.find_split_routes(from_station, to_station, travel_date)

    async def search_stays(
        self, destination: str, check_in: str, check_out: str, guests: int = 1
    ) -> NormalizedEnvelope:
        return await self.registry.stayingapi.search_stays(destination, check_in, check_out, guests)

    async def get_stay_details(self, platform: str, listing_id: str) -> NormalizedEnvelope:
        return await self.registry.stayingapi.get_listing_details(platform, listing_id)

    async def compare_stay_prices(self, query: str, check_in: str, check_out: str) -> NormalizedEnvelope:
        return await self.registry.stayingapi.compare_prices(query, check_in, check_out)

    async def get_weather(self, destination: str, travel_date: Optional[str] = None) -> NormalizedEnvelope:
        return await self.registry.open_meteo.get_forecast(destination, travel_date)

    async def convert_currency(self, amount: Any, from_currency: str, to_currency: str) -> NormalizedEnvelope:
        from decimal import Decimal
        return await self.registry.frankfurter.convert(Decimal(str(amount)), from_currency, to_currency)

    async def get_supported_currencies(self) -> NormalizedEnvelope:
        return await self.registry.frankfurter.get_supported_currencies()


# Global registry & router instances
provider_registry = ProviderRegistry()
provider_router = ProviderRouter(provider_registry)
