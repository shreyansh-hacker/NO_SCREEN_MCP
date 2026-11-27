"""
RailPilot AI - Bus Provider Base
Abstract interface for Bus search providers (Future extension).
"""
from abc import abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from ..base import BaseProvider, NormalizedEnvelope


class BusOption(BaseModel):
    trip_id: str
    operator: str
    bus_type: str
    from_city: str
    to_city: str
    departure_time: str
    arrival_time: str
    duration_hours: str
    fare: float
    currency: str = "INR"
    seats_available: int
    is_mock: bool = True


class BusProvider(BaseProvider):
    """Abstract base for inter-city bus providers."""

    @abstractmethod
    async def search_buses(
        self, origin: str, destination: str, travel_date: str
    ) -> NormalizedEnvelope:
        pass
