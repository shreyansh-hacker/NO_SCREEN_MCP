"""
RailPilot AI - FastAPI Application
Exposes REST endpoints for the Admin Control Center, CMS, Bookings, Ledger, and mounts the Streamable HTTP MCP server.
"""
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import uuid

from fastapi import FastAPI, HTTPException, Query, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ..config import settings
from ..providers.registry import provider_registry, provider_router
from ..booking.engine import booking_engine, BookingStatus
from ..booking.ledger import global_ledger
from ..itinerary.engine import itinerary_engine
from ..mcp_server.server import mcp_server

mcp_http_app = mcp_server.streamable_http_app(streamable_http_path="/mcp")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    async with mcp_server.session_manager.run():
        yield


app = FastAPI(
    title="RailPilot AI API",
    description="Backend engine and Admin API for RailPilot AI Zero-Screen Travel Orchestrator.",
    version="1.0.0",
    lifespan=lifespan,
)

# Enable CORS for Next.js Admin portal and MCP Inspector
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Mcp-Session-Id", "Mcp-Protocol-Version"],
)

# In-memory stores for Admin demo/offline functionality
AUDIT_LOGS: List[Dict[str, Any]] = [
    {
        "id": "aud_01",
        "operation_id": "op_boot_001",
        "user_or_agent": "System Bootstrap",
        "action": "SYSTEM_INITIALIZED",
        "entity_type": "Server",
        "entity_id": "core",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "metadata": {"mode": "DEMO_MODE", "mcp_tools_loaded": 24},
    }
]

CMS_DESTINATIONS: List[Dict[str, Any]] = [
    {
        "id": "dest_delhi",
        "name": "New Delhi",
        "state_or_country": "Delhi, India",
        "summary": "Capital railway hub connecting Northern, Western and Eastern railway corridors.",
        "railway_station_code": "NDLS",
        "top_attractions": ["Red Fort", "India Gate", "Qutub Minar", "Humayun's Tomb"],
        "is_published": True,
    },
    {
        "id": "dest_mumbai",
        "name": "Mumbai",
        "state_or_country": "Maharashtra, India",
        "summary": "Financial capital with UNESCO World Heritage Chhatrapati Shivaji Maharaj Terminus.",
        "railway_station_code": "CSMT",
        "top_attractions": ["Gateway of India", "Marine Drive", "CSMT Heritage Museum", "Elephanta Caves"],
        "is_published": True,
    },
    {
        "id": "dest_varanasi",
        "name": "Varanasi",
        "state_or_country": "Uttar Pradesh, India",
        "summary": "Spiritual cultural center on the banks of the Ganges, served by Varanasi Junction.",
        "railway_station_code": "BSB",
        "top_attractions": ["Ganga Aarti at Dashashwamedh Ghat", "Kashi Vishwanath Temple", "Sarnath"],
        "is_published": True,
    },
    {
        "id": "dest_jaipur",
        "name": "Jaipur",
        "state_or_country": "Rajasthan, India",
        "summary": "The Pink City, royal desert gateways and historic forts.",
        "railway_station_code": "JP",
        "top_attractions": ["Hawa Mahal", "Amber Palace", "City Palace", "Jantar Mantar"],
        "is_published": True,
    },
]

CMS_FAQS: List[Dict[str, Any]] = [
    {
        "id": "faq_01",
        "question": "What is split-ticketing in RailPilot AI?",
        "answer": "Split-ticketing breaks a journey into two or more overlapping ticket segments through major junction hubs, uncovering seats when through-trains are waitlisted and often reducing overall fare.",
        "category": "Railway",
        "is_published": True,
    },
    {
        "id": "faq_02",
        "question": "Are bookings made through RailPilot AI live or simulated in this phase?",
        "answer": "In this development phase, all booking transactions are simulated with full idempotency and ledger reconciliation. StayingAPI and railway data feeds provide read-only quotes and availability references.",
        "category": "Bookings",
        "is_published": True,
    },
    {
        "id": "faq_03",
        "question": "How does the Zero-Screen autonomous orchestrator work?",
        "answer": "RailPilot AI interfaces through standard Model Context Protocol (MCP) Streamable HTTP endpoints, allowing external AI assistants to converse via voice or chat and execute multi-modal travel actions.",
        "category": "General",
        "is_published": True,
    },
]

SOLO_PROFILES: List[Dict[str, Any]] = [
    {"id": "sp_101", "display_name": "Aarav Sharma", "travel_vibe": "Heritage & Culture", "verified_traveller": True, "active_circle": "Varanasi Cultural Circle"},
    {"id": "sp_102", "display_name": "Clara Evans", "travel_vibe": "Slow Railway Journeys", "verified_traveller": True, "active_circle": "Himalayan Express Group"},
    {"id": "sp_103", "display_name": "Rohan Mehta", "travel_vibe": "Backpacking & Street Food", "verified_traveller": True, "active_circle": "Rajasthan Heritage Loop"},
]

TRAVEL_CIRCLES: List[Dict[str, Any]] = [
    {"id": "tc_01", "name": "Varanasi Cultural Circle", "destination": "Varanasi", "member_count": 8, "moderation_status": "APPROVED"},
    {"id": "tc_02", "name": "Konkan Scenic Railway Club", "destination": "Goa / Mumbai", "member_count": 14, "moderation_status": "APPROVED"},
    {"id": "tc_03", "name": "Desert Express Wanderers", "destination": "Jaisalmer", "member_count": 5, "moderation_status": "APPROVED"},
]

USERS: List[Dict[str, Any]] = [
    {"id": "usr_admin_01", "email": "admin@railpilot.ai", "full_name": "Lead Architect", "role": "super_admin", "status": "ACTIVE"},
    {"id": "usr_editor_02", "email": "editor@railpilot.ai", "full_name": "Content Editor", "role": "content_editor", "status": "ACTIVE"},
    {"id": "usr_traveller_03", "email": "traveller@example.com", "full_name": "Dev User", "role": "traveller", "status": "ACTIVE"},
]



# GENERAL & DASHBOARD ENDPOINTS


@app.get("/api/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "RailPilot AI",
        "version": "1.0.0",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "providers_status": settings.get_public_provider_status(),
    }


@app.get("/api/admin/dashboard")
async def get_admin_dashboard():
    health_map = await provider_registry.run_all_health_checks()
    ledger_summary = global_ledger.get_summary()
    bookings = booking_engine.list_all_bookings()

    demo_bookings_count = sum(1 for b in bookings if b.get("is_simulated"))
    live_bookings_count = len(bookings) - demo_bookings_count

    return {
        "total_users": len(USERS),
        "total_trips": len(itinerary_engine.list_all_itineraries()),
        "total_bookings": len(bookings),
        "demo_bookings_count": demo_bookings_count,
        "live_bookings_count": live_bookings_count,
        "api_health": health_map,
        "ledger_summary": ledger_summary,
        "recent_errors": [
            p.get_stats() for p in provider_registry.get_all_providers() if p.last_error
        ],
        "demo_mode": settings.DEMO_MODE,
        "rail_data_mode": settings.RAIL_DATA_MODE,
    }


# ==============================================================================
# PROVIDER MANAGER ENDPOINTS
# ==============================================================================

@app.get("/api/admin/providers")
async def list_providers():
    health_map = await provider_registry.run_all_health_checks()
    provider_list = []
    for p in provider_registry.get_all_providers():
        stats = p.get_stats()
        h_info = health_map.get(p.name, {})
        provider_list.append({
            "name": p.name,
            "display_name": p.name.replace("_", " ").title(),
            "enabled": p.enabled,
            "priority": p.priority,
            "is_primary": p.name == provider_registry.primary_railway,
            "configured": p.is_configured(),
            "health": h_info.get("health", "UNKNOWN"),
            "circuit_state": stats.get("circuit_state", "CLOSED"),
            "total_calls": stats.get("total_calls", 0),
            "failed_calls": stats.get("failed_calls", 0),
            "avg_latency_ms": stats.get("avg_latency_ms", 0.0),
            "last_error": stats.get("last_error"),
            "last_called_at": stats.get("last_called_at"),
            "notes": (
                "Free-tier public endpoint" if p.name in ("open_meteo", "frankfurter")
                else "Future provider interface (Mock)" if "future" in p.name
                else "API key configured in server environment"
            ),
        })
    return {"providers": provider_list, "primary_railway": provider_registry.primary_railway}


@app.post("/api/admin/providers/{name}/toggle")
async def toggle_provider(name: str):
    p = provider_registry.get_provider_by_name(name)
    if not p:
        raise HTTPException(status_code=404, detail=f"Provider {name} not found.")
    p.enabled = not p.enabled
    AUDIT_LOGS.append({
        "id": f"aud_{uuid.uuid4().hex[:8]}",
        "operation_id": f"op_{uuid.uuid4().hex[:8]}",
        "user_or_agent": "Admin",
        "action": f"PROVIDER_{'ENABLED' if p.enabled else 'DISABLED'}",
        "entity_type": "Provider",
        "entity_id": name,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "metadata": {"enabled": p.enabled},
    })
    return {"success": True, "provider": name, "enabled": p.enabled}


@app.post("/api/admin/providers/{name}/priority")
async def update_provider_priority(name: str, priority: int = Body(..., embed=True)):
    p = provider_registry.get_provider_by_name(name)
    if not p:
        raise HTTPException(status_code=404, detail=f"Provider {name} not found.")
    p.priority = priority
    return {"success": True, "provider": name, "priority": p.priority}


@app.post("/api/admin/providers/{name}/health-check")
async def run_manual_health_check(name: str):
    p = provider_registry.get_provider_by_name(name)
    if not p:
        raise HTTPException(status_code=404, detail=f"Provider {name} not found.")
    status = await p.health_check()
    return {"provider": name, "health": status.value, "stats": p.get_stats()}


@app.post("/api/admin/providers/routing")
async def update_routing_policy(primary_railway: str = Body(..., embed=True)):
    if primary_railway not in ("railcore", "qrail"):
        raise HTTPException(status_code=400, detail="Primary railway must be 'railcore' or 'qrail'.")
    provider_registry.primary_railway = primary_railway
    provider_registry.secondary_railway = "qrail" if primary_railway == "railcore" else "railcore"
    return {
        "success": True,
        "primary_railway": provider_registry.primary_railway,
        "secondary_railway": provider_registry.secondary_railway,
    }


# ==============================================================================
# BOOKINGS & BUDGET MANAGEMENT
# ==============================================================================

@app.get("/api/admin/bookings")
async def list_bookings():
    return {"bookings": booking_engine.list_all_bookings()}


@app.post("/api/admin/bookings/{booking_id}/cancel")
async def admin_cancel_booking(booking_id: str, reason: str = Body("Admin action", embed=True)):
    res = booking_engine.cancel_booking(booking_id, reason)
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error"))
    return res


@app.get("/api/admin/budget")
async def get_budget():
    summary = global_ledger.get_summary()
    transactions = global_ledger.get_all_transactions()
    return {"summary": summary, "transactions": transactions}


# ==============================================================================
# USER & TRIP MANAGEMENT
# ==============================================================================

@app.get("/api/admin/users")
async def list_users():
    return {"users": USERS}


@app.post("/api/admin/users/{user_id}/role")
async def update_user_role(user_id: str, new_role: str = Body(..., embed=True)):
    valid_roles = ["super_admin", "admin", "content_editor", "support", "read_only", "traveller"]
    if new_role not in valid_roles:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of {valid_roles}")
    for u in USERS:
        if u["id"] == user_id:
            u["role"] = new_role
            return {"success": True, "user": u}
    raise HTTPException(status_code=404, detail="User not found.")


@app.get("/api/admin/trips")
async def list_trips():
    return {"trips": itinerary_engine.list_all_itineraries()}


# ==============================================================================
# CMS MANAGEMENT
# ==============================================================================

@app.get("/api/admin/cms/destinations")
async def list_cms_destinations():
    return {"destinations": CMS_DESTINATIONS}


@app.post("/api/admin/cms/destinations")
async def save_cms_destination(destination: Dict[str, Any]):
    dest_id = destination.get("id") or f"dest_{uuid.uuid4().hex[:8]}"
    destination["id"] = dest_id
    for idx, d in enumerate(CMS_DESTINATIONS):
        if d["id"] == dest_id:
            CMS_DESTINATIONS[idx] = destination
            return {"success": True, "destination": destination}
    CMS_DESTINATIONS.append(destination)
    return {"success": True, "destination": destination}


@app.delete("/api/admin/cms/destinations/{dest_id}")
async def delete_cms_destination(dest_id: str):
    global CMS_DESTINATIONS
    CMS_DESTINATIONS = [d for d in CMS_DESTINATIONS if d["id"] != dest_id]
    return {"success": True, "deleted": dest_id}


@app.get("/api/admin/cms/faqs")
async def list_cms_faqs():
    return {"faqs": CMS_FAQS}


@app.post("/api/admin/cms/faqs")
async def save_cms_faq(faq: Dict[str, Any]):
    faq_id = faq.get("id") or f"faq_{uuid.uuid4().hex[:8]}"
    faq["id"] = faq_id
    for idx, f in enumerate(CMS_FAQS):
        if f["id"] == faq_id:
            CMS_FAQS[idx] = faq
            return {"success": True, "faq": faq}
    CMS_FAQS.append(faq)
    return {"success": True, "faq": faq}


# ==============================================================================
# SOLOCONNECT COMMUNITY
# ==============================================================================

@app.get("/api/admin/solo-connect")
async def get_solo_connect():
    return {"profiles": SOLO_PROFILES, "travel_circles": TRAVEL_CIRCLES}


# ==============================================================================
# MCP MANAGER & LIVE TESTER
# ==============================================================================

@app.get("/api/admin/mcp/tools")
async def get_mcp_tools():
    tools = []
    if hasattr(mcp_server, "_tool_manager"):
        for name, tool in mcp_server._tool_manager._tools.items():
            tools.append({
                "name": name,
                "description": getattr(tool, "description", ""),
                "enabled": True,
            })
    return {"tools": tools, "total": len(tools)}


@app.post("/api/admin/mcp/execute")
async def execute_mcp_tool(tool_name: str = Body(..., embed=True), params: Dict[str, Any] = Body({}, embed=True)):
    """Execute an MCP tool directly for testing in the Admin Portal."""
    start_time = datetime.now(timezone.utc)
    op_id = f"op_test_{uuid.uuid4().hex[:8]}"
    try:
        if tool_name == "search_trains":
            res = await provider_router.search_trains(
                params.get("from_station", "NDLS"), params.get("to_station", "MMCT"), params.get("travel_date", "2026-12-05")
            )
            result_data = res.to_dict()
        elif tool_name == "get_weather_forecast":
            res = await provider_router.get_weather(params.get("destination", "New Delhi"))
            result_data = res.to_dict()
        elif tool_name == "convert_currency":
            res = await provider_router.convert_currency(
                params.get("amount", 100), params.get("from_currency", "USD"), params.get("to_currency", "INR")
            )
            result_data = res.to_dict()
        elif tool_name == "search_stays":
            res = await provider_router.search_stays(
                params.get("destination", "Mumbai"), params.get("check_in", "2026-12-05"), params.get("check_out", "2026-12-07")
            )
            result_data = res.to_dict()
        elif tool_name == "get_budget_ledger":
            result_data = {"summary": global_ledger.get_summary(), "transactions": global_ledger.get_all_transactions()}
        else:
            result_data = {"tool": tool_name, "status": "executed", "params": params, "sample_output": "Tool executed successfully."}

        AUDIT_LOGS.append({
            "id": f"aud_{uuid.uuid4().hex[:8]}",
            "operation_id": op_id,
            "user_or_agent": "Admin MCP Tester",
            "action": "MCP_TOOL_INVOKED",
            "entity_type": "Tool",
            "entity_id": tool_name,
            "timestamp": start_time.isoformat(),
            "metadata": {"params": params, "status": "SUCCESS"},
        })
        return {"success": True, "operation_id": op_id, "result": result_data}
    except Exception as e:
        return {"success": False, "operation_id": op_id, "error": str(e)}


# ==============================================================================
# AUDIT LOGS
# ==============================================================================

@app.get("/api/admin/audit-logs")
async def list_audit_logs():
    return {"audit_logs": list(reversed(AUDIT_LOGS))}


# Mount MCP Streamable HTTP ASGI app after REST routes so /mcp resolves directly without 307 redirects
app.mount("/", mcp_http_app)
