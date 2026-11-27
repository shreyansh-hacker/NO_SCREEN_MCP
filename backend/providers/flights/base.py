"""
RailPilot AI - Flights Provider Base
Abstract interface for Flight search providers (Future extension).
"""
from abc import abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel
from ..base import BaseProvider, NormalizedEnvelope


class FlightOffer(BaseModel):
    offer_id: str
    airline: str
    flight_number: str
    departure_airport: str
    arrival_airport: str
    departure_time: str
    arrival_time: str
    duration_hours: str
    stops: int
    price: float
    currency: str = "USD"
    is_mock: bool = True


class FlightProvider(BaseProvider):
    """Abstract base for flight providers."""

    @abstractmethod
    async def search_flights(
        self, origin: str, destination: str, departure_date: str, passengers: int = 1
    ) -> NormalizedEnvelope:
        pass
