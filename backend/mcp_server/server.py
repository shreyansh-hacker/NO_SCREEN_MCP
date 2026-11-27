"""
RailPilot AI - Official MCP Server
Autonomous Zero-Screen Rail & Travel Orchestration MCP Server using Streamable HTTP.
Exposes standard typed tools for railway, stays, weather, currency, bookings, ledger, and provider health.
"""
from typing import Any, Dict, List, Optional
from mcp.server.mcpserver import MCPServer

from ..config import settings
from ..providers.registry import provider_router, provider_registry
from ..booking.engine import booking_engine
from ..booking.ledger import global_ledger
from ..itinerary.engine import itinerary_engine

# Initialize MCP Server instance
mcp_server = MCPServer(
    name="RailPilot-AI-Server",
    instructions=(
        "RailPilot AI is a Zero-Screen Autonomous Rail & Multi-modal Travel Orchestrator. "
        "Use these tools to discover trains, split-ticketing alternatives, verified hotel listings, "
        "live weather, currency conversions, autonomous itinerary creation, and simulated booking lifecycles."
    ),
)


# ==============================================================================
# RAILWAY TOOLS
# ==============================================================================

@mcp_server.tool(
    name="search_trains",
    description="Search trains between two stations on a specific travel date (e.g., from NDLS to MMCT on 2026-12-05).",
)
async def search_trains(from_station: str, to_station: str, travel_date: str) -> Dict[str, Any]:
    """Search trains between stations with fallback between RailCore and Qrail."""
    res = await provider_router.search_trains(from_station, to_station, travel_date)
    return res.to_dict()


@mcp_server.tool(
    name="get_train_schedule",
    description="Fetch the complete stop-by-stop schedule, halt durations, and route distance for a train number.",
)
async def get_train_schedule(train_number: str) -> Dict[str, Any]:
    """Fetch complete train timetable and stop list."""
    res = await provider_router.get_train_schedule(train_number)
    return res.to_dict()


@mcp_server.tool(
    name="get_train_status",
    description="Fetch live running status, delays, and current station location for a train (supported on RailCore plan).",
)
async def get_train_status(train_number: str, start_date: Optional[str] = None) -> Dict[str, Any]:
    """Fetch live running status."""
    res = await provider_router.get_train_status(train_number, start_date)
    return res.to_dict()


@mcp_server.tool(
    name="find_split_routes",
    description="Find graph-based alternative connection routes through intermediate railway junctions when direct trains are unavailable.",
)
async def find_split_routes(from_station: str, to_station: str, travel_date: str) -> Dict[str, Any]:
    """Graph-based split-ticket routing engine."""
    res = await provider_router.find_split_routes(from_station, to_station, travel_date)
    return res.to_dict()


@mcp_server.tool(
    name="resolve_stations",
    description="Resolve fuzzy city or station queries (e.g., 'Kishangarh', 'Ajmer') into official station codes and GPS coordinates.",
)
async def resolve_stations(query: str) -> Dict[str, Any]:
    """Search railway stations with coordinates."""
    res = await provider_registry.railcore.search_stations(query)
    return res.to_dict()


# ==============================================================================
# HOTEL & ACCOMMODATION TOOLS
# ==============================================================================

@mcp_server.tool(
    name="search_stays",
    description="Search hotels and stays across multiple platforms (Booking.com, Airbnb, Agoda, Expedia) via StayingAPI.",
)
async def search_stays(
    destination: str, check_in: str, check_out: str, guests: int = 1
) -> Dict[str, Any]:
    """Search hotels and accommodation with external booking links (StayingAPI is read-only)."""
    res = await provider_router.search_stays(destination, check_in, check_out, guests)
    return res.to_dict()


@mcp_server.tool(
    name="check_stay_availability",
    description="Check live availability for a specific accommodation listing on its host platform.",
)
async def check_stay_availability(
    listing_id: str, platform: str, check_in: str, check_out: str
) -> Dict[str, Any]:
    """Check stay availability."""
    res = await provider_registry.stayingapi.check_availability(listing_id, platform, check_in, check_out)
    return res.to_dict()


@mcp_server.tool(
    name="compare_stay_prices",
    description="Compare accommodation pricing for a property across multiple booking platforms.",
)
async def compare_stay_prices(query: str, check_in: str, check_out: str) -> Dict[str, Any]:
    """Compare prices across platforms."""
    res = await provider_router.compare_stay_prices(query, check_in, check_out)
    return res.to_dict()


@mcp_server.tool(
    name="get_stay_details",
    description="Fetch in-depth listing details, amenities, address, and source platform booking link.",
)
async def get_stay_details(platform: str, listing_id: str) -> Dict[str, Any]:
    """Get property listing details."""
    res = await provider_router.get_stay_details(platform, listing_id)
    return res.to_dict()


@mcp_server.tool(
    name="get_stay_reviews",
    description="Retrieve guest ratings and reviews for an accommodation listing.",
)
async def get_stay_reviews(platform: str, listing_id: str, page: int = 1) -> Dict[str, Any]:
    """Fetch listing reviews."""
    res = await provider_registry.stayingapi.get_reviews(platform, listing_id, page)
    return res.to_dict()


# ==============================================================================
# WEATHER & CURRENCY TOOLS
# ==============================================================================

@mcp_server.tool(
    name="get_weather_forecast",
    description="Get current weather and 7-day forecast including temperature min/max, rain probability, wind speed, and sunrise/sunset.",
)
async def get_weather_forecast(destination: str, travel_date: Optional[str] = None) -> Dict[str, Any]:
    """Fetch weather forecast for actual destination coordinates via Open-Meteo."""
    res = await provider_router.get_weather(destination, travel_date)
    return res.to_dict()


@mcp_server.tool(
    name="convert_currency",
    description="Convert amounts between currencies using reference exchange rates from the Frankfurter v2 API with Decimal precision.",
)
async def convert_currency(amount: float, from_currency: str, to_currency: str) -> Dict[str, Any]:
    """Convert foreign exchange amounts."""
    res = await provider_router.convert_currency(amount, from_currency, to_currency)
    return res.to_dict()


@mcp_server.tool(
    name="get_supported_currencies",
    description="Get the list of all supported currency codes from Frankfurter v2.",
)
async def get_supported_currencies() -> Dict[str, Any]:
    """Get supported currency dictionary."""
    res = await provider_router.get_supported_currencies()
    return res.to_dict()


# ==============================================================================
# ITINERARY TOOLS
# ==============================================================================

@mcp_server.tool(
    name="create_itinerary",
    description="Create a persistent multi-modal travel itinerary with budget cap and origin/destination.",
)
async def create_itinerary(
    title: str,
    origin: str,
    destination: str,
    start_date: str,
    end_date: str,
    budget_limit: float = 500.0,
    currency: str = "USD",
) -> Dict[str, Any]:
    """Create itinerary."""
    itin = itinerary_engine.create_itinerary(
        title=title,
        origin=origin,
        destination=destination,
        start_date=start_date,
        end_date=end_date,
        budget_limit=budget_limit,
        currency=currency,
    )
    return {"success": True, "itinerary": itin}


@mcp_server.tool(
    name="get_itinerary",
    description="Retrieve a saved travel itinerary by its itinerary_id.",
)
async def get_itinerary(itinerary_id: str) -> Dict[str, Any]:
    """Retrieve itinerary by ID."""
    itin = itinerary_engine.get_itinerary(itinerary_id)
    if not itin:
        return {"success": False, "error": f"Itinerary {itinerary_id} not found."}
    return {"success": True, "itinerary": itin}


@mcp_server.tool(
    name="modify_itinerary",
    description="Modify travel itinerary details, title, or budget limits.",
)
async def modify_itinerary(
    itinerary_id: str, title: Optional[str] = None, budget_limit: Optional[float] = None
) -> Dict[str, Any]:
    """Modify an existing itinerary."""
    updated = itinerary_engine.modify_itinerary(itinerary_id, title=title, budget_limit=budget_limit)
    if not updated:
        return {"success": False, "error": f"Itinerary {itinerary_id} not found."}
    return {"success": True, "itinerary": updated}


# ==============================================================================
# SIMULATED BOOKING & TRANSACTION LIFECYCLE TOOLS
# ==============================================================================

@mcp_server.tool(
    name="get_booking_quote",
    description="Generate a simulated booking price breakdown including base fare, taxes, and service fees.",
)
async def get_booking_quote(
    item_type: str, title: str, base_amount: float, currency: str = "USD"
) -> Dict[str, Any]:
    """Get booking quote."""
    return booking_engine.get_quote(item_type, title, base_amount, currency)


@mcp_server.tool(
    name="confirm_booking",
    description="Confirm a simulated booking with unique operation ID, idempotency key, independent read-back, and ledger entry.",
)
async def confirm_booking(
    itinerary_id: str,
    user_id: str,
    item_type: str,
    title: str,
    amount: float,
    currency: str = "USD",
    idempotency_key: Optional[str] = None,
) -> Dict[str, Any]:
    """Confirm a simulated booking (DEMO_MODE)."""
    return booking_engine.confirm_booking(
        itinerary_id=itinerary_id,
        user_id=user_id,
        item_type=item_type,
        title=title,
        amount=amount,
        currency=currency,
        idempotency_key=idempotency_key,
    )


@mcp_server.tool(
    name="get_booking_status",
    description="Retrieve the current status, verification details, and operation history of a booking ID.",
)
async def get_booking_status(booking_id: str) -> Dict[str, Any]:
    """Get booking record and state."""
    b = booking_engine.get_booking(booking_id)
    if not b:
        return {"success": False, "error": f"Booking {booking_id} not found."}
    return {"success": True, "booking": b}


@mcp_server.tool(
    name="modify_booking",
    description="Modify an existing simulated booking and record fare adjustment in the ledger.",
)
async def modify_booking(
    booking_id: str, new_details_json: str = "{}", fare_difference: float = 0.0
) -> Dict[str, Any]:
    """Modify booking record."""
    import json
    try:
        details = json.loads(new_details_json)
    except Exception:
        details = {"note": new_details_json}
    return booking_engine.modify_booking(booking_id, details, fare_difference)


@mcp_server.tool(
    name="cancel_booking",
    description="Cancel a booking, calculate policy cancellation fees, settle refund in the ledger, and update status.",
)
async def cancel_booking(booking_id: str, reason: str = "Traveller request") -> Dict[str, Any]:
    """Cancel booking and settle refunds."""
    return booking_engine.cancel_booking(booking_id, reason)


# ==============================================================================
# BUDGET & PROVIDER MANAGEMENT TOOLS
# ==============================================================================

@mcp_server.tool(
    name="get_budget_ledger",
    description="Get the real-time financial ledger summary (charges, fees, refunds, remaining budget) and transaction entries.",
)
async def get_budget_ledger() -> Dict[str, Any]:
    """Fetch financial ledger balance and transaction records."""
    summary = global_ledger.get_summary()
    transactions = global_ledger.get_all_transactions()
    return {"summary": summary, "transactions": transactions}


@mcp_server.tool(
    name="get_provider_status",
    description="Get operational health, circuit states, priorities, and configuration status across all travel providers.",
)
async def get_provider_status() -> Dict[str, Any]:
    """Get all provider health and metrics."""
    health_map = await provider_registry.run_all_health_checks()
    return {"providers": health_map}


# ==============================================================================
# FLIGHTS & BUSES (FUTURE INTERFACES)
# ==============================================================================

@mcp_server.tool(
    name="search_flights",
    description="Search flight options (Returns PROVIDER_NOT_CONFIGURED or mock data with is_mock=true).",
)
async def search_flights(
    origin: str, destination: str, departure_date: str, passengers: int = 1
) -> Dict[str, Any]:
    """Search flights."""
    res = await provider_registry.flights.search_flights(origin, destination, departure_date, passengers)
    return res.to_dict()


@mcp_server.tool(
    name="search_buses",
    description="Search inter-city buses (Returns PROVIDER_NOT_CONFIGURED or mock data with is_mock=true).",
)
async def search_buses(origin: str, destination: str, travel_date: str) -> Dict[str, Any]:
    """Search buses."""
    res = await provider_registry.buses.search_buses(origin, destination, travel_date)
    return res.to_dict()
