"""
RailPilot AI - Database Models & Schema Definitions
Defines tables matching the Supabase PostgreSQL schema specifications.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ProfileModel(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    role: str = "traveller"  # super_admin, admin, content_editor, support, read_only, traveller
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class ProviderConfigModel(BaseModel):
    name: str
    display_name: str
    category: str  # railway, hotels, weather, currency, flights, buses, ai
    is_primary: bool = False
    is_enabled: bool = True
    priority: int = 10
    timeout_sec: float = 10.0
    supports_live_availability: bool = False
    notes: Optional[str] = None


class CmsDestinationModel(BaseModel):
    id: str
    name: str
    state_or_country: str
    summary: str
    railway_station_code: str
    top_attractions: List[str] = Field(default_factory=list)
    is_published: bool = True
    hero_image_url: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class CmsFaqModel(BaseModel):
    id: str
    question: str
    answer: str
    category: str = "Railway"
    is_published: bool = True


class SoloProfileModel(BaseModel):
    id: str
    display_name: str
    travel_vibe: str  # Backpacker, Luxury, Nature, Heritage
    verified_traveller: bool = True
    active_circle: Optional[str] = None


class TravelCircleModel(BaseModel):
    id: str
    name: str
    destination: str
    member_count: int = 1
    moderation_status: str = "APPROVED"  # APPROVED, PENDING, FLAGGED


class AuditLogEntry(BaseModel):
    id: str
    operation_id: str
    user_or_agent: str
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    metadata: Dict[str, Any] = Field(default_factory=dict)
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
