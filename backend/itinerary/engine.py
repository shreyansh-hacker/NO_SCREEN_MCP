"""
RailPilot AI - Itinerary Management Engine
Creates, retrieves, and modifies multi-modal travel itineraries.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid


class ItineraryEngine:
    """Manages autonomous trip itineraries and journey items."""

    def __init__(self):
        self._itineraries: Dict[str, Dict[str, Any]] = {}

    def create_itinerary(
        self,
        title: str,
        origin: str,
        destination: str,
        start_date: str,
        end_date: str,
        budget_limit: float = 500.0,
        currency: str = "USD",
        items: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        itin_id = f"itin_{uuid.uuid4().hex[:10]}"
        now = datetime.now(timezone.utc).isoformat()
        itinerary = {
            "itinerary_id": itin_id,
            "title": title,
            "origin": origin,
            "destination": destination,
            "start_date": start_date,
            "end_date": end_date,
            "budget_limit": budget_limit,
            "currency": currency.upper(),
            "items": items or [],
            "status": "DRAFT",
            "created_at": now,
            "updated_at": now,
        }
        self._itineraries[itin_id] = itinerary
        return itinerary

    def get_itinerary(self, itinerary_id: str) -> Optional[Dict[str, Any]]:
        return self._itineraries.get(itinerary_id)

    def list_all_itineraries(self) -> List[Dict[str, Any]]:
        return list(self._itineraries.values())

    def modify_itinerary(
        self,
        itinerary_id: str,
        title: Optional[str] = None,
        add_items: Optional[List[Dict[str, Any]]] = None,
        remove_item_ids: Optional[List[str]] = None,
        budget_limit: Optional[float] = None,
    ) -> Optional[Dict[str, Any]]:
        itin = self._itineraries.get(itinerary_id)
        if not itin:
            return None

        if title:
            itin["title"] = title
        if budget_limit is not None:
            itin["budget_limit"] = budget_limit

        current_items = itin.get("items", [])
        if remove_item_ids:
            current_items = [it for it in current_items if it.get("item_id") not in remove_item_ids]

        if add_items:
            for item in add_items:
                if "item_id" not in item:
                    item["item_id"] = f"item_{uuid.uuid4().hex[:8]}"
                current_items.append(item)

        itin["items"] = current_items
        itin["updated_at"] = datetime.now(timezone.utc).isoformat()
        self._itineraries[itinerary_id] = itin
        return itin


itinerary_engine = ItineraryEngine()
