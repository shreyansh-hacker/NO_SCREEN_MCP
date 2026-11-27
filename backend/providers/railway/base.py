"""
RailPilot AI - Railway Provider Base
Abstract interface and data models for Railway data providers.
"""
from abc import abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from ..base import BaseProvider, NormalizedEnvelope


class TrainStation(BaseModel):
    code: str
    name: str
    city: Optional[str] = None
    state: Optional[str] = None


class TrainScheduleStop(BaseModel):
    station_code: str
    station_name: str
    arrival_time: Optional[str] = None
    departure_time: Optional[str] = None
    halt_minutes: int = 0
    day_number: int = 1
    distance_km: float = 0.0


class TrainService(BaseModel):
    train_number: str
    train_name: str
    from_station: str
    to_station: str
    departure_time: str
    arrival_time: str
    duration_hours: str
    running_days: List[str] = Field(default_factory=list)
    available_classes: List[str] = Field(default_factory=list)
    has_live_status: bool = False
    has_fare_data: bool = False
    has_live_availability: bool = False
    fares: Optional[Dict[str, float]] = None
    availability_status: Optional[Dict[str, str]] = None


class SplitRouteOption(BaseModel):
    total_duration_hours: float
    transfer_station: str
    transfer_station_name: str
    layover_minutes: int
    legs: List[TrainService]
    estimated_total_fare: Optional[float] = None
    split_savings_estimated: Optional[float] = None


class RailwayProvider(BaseProvider):
    """Base class for train providers (RailCore, Qrail, etc.)."""

    @abstractmethod
    async def search_trains(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        """Search trains between two stations on a given date (YYYY-MM-DD)."""
        pass

    @abstractmethod
    async def get_schedule(self, train_number: str) -> NormalizedEnvelope:
        """Get full stop-by-stop schedule for a train."""
        pass

    @abstractmethod
    async def get_live_status(self, train_number: str, start_date: Optional[str] = None) -> NormalizedEnvelope:
        """Get current running status if permitted by plan."""
        pass

    @abstractmethod
    async def find_split_routes(
        self, from_station: str, to_station: str, travel_date: str
    ) -> NormalizedEnvelope:
        """Find graph-based alternative connection routes through intermediate junctions."""
        pass
