"""
RailPilot AI - Hotels Provider Base
Abstract interface and data models for Accommodation & Hotel data providers.
"""
from abc import abstractmethod
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field
from ..base import BaseProvider, NormalizedEnvelope


class StayListing(BaseModel):
    listing_id: str
    source_platform: str  # e.g. "Booking.com", "Airbnb", "Expedia", "Agoda"
    name: str
    property_type: Optional[str] = "Hotel"
    city: str
    address: Optional[str] = None
    rating: Optional[float] = None
    review_count: Optional[int] = 0
    price_per_night: float
    currency: str = "USD"
    external_booking_url: str  # Mandatory external link; StayingAPI is read-only
    amenities: List[str] = Field(default_factory=list)
    images: List[str] = Field(default_factory=list)
    is_available: bool = True
    cancellation_policy: Optional[str] = None


class PriceComparison(BaseModel):
    listing_name: str
    comparison_results: List[Dict[str, Any]]
    lowest_platform: str
    lowest_price: float
    currency: str


class HotelsProvider(BaseProvider):
    """Base class for Accommodation providers."""

    @abstractmethod
    async def search_stays(
        self, destination: str, check_in: str, check_out: str, guests: int = 1, min_rating: Optional[float] = None
    ) -> NormalizedEnvelope:
        """Search hotels and stays across platforms."""
        pass

    @abstractmethod
    async def check_availability(
        self, listing_id: str, platform: str, check_in: str, check_out: str
    ) -> NormalizedEnvelope:
        """Check stay availability."""
        pass

    @abstractmethod
    async def compare_prices(
        self, query: str, check_in: str, check_out: str
    ) -> NormalizedEnvelope:
        """Compare stay prices across multiple platforms."""
        pass

    @abstractmethod
    async def get_listing_details(
        self, platform: str, listing_id: str
    ) -> NormalizedEnvelope:
        """Get property details for a specific listing."""
        pass

    @abstractmethod
    async def get_reviews(
        self, platform: str, listing_id: str, page: int = 1
    ) -> NormalizedEnvelope:
        """Retrieve ratings and reviews for a listing."""
        pass
