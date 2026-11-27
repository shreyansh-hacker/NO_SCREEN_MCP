# RailPilot AI — Zero-Screen Autonomous Rail & Travel Orchestrator

RailPilot AI is a Zero-Screen Autonomous Rail and Multi-modal Travel Orchestrator powered by the Model Context Protocol (MCP). It enables external AI voice and chat assistants to autonomously search trains, compute graph-based split-ticketing alternatives, compare multi-platform hotel prices, fetch weather forecasts, convert currencies with Decimal financial precision, manage itineraries, and execute simulated booking lifecycles with strict read-back verification.

---

## Key Highlights

- **Model Context Protocol (MCP 2.x)**: 24 typed tools exposed over Streamable HTTP (`/mcp`) for independent MCP clients and external assistants.
- **Railway Routing Engine**: Primary integration with RailCore (`railcore.tech`), secondary integration with Qrail (`qrail.in`), and graph-based split-ticket optimization through intermediate junction hubs.
- **Hotels & Stays**: StayingAPI multi-platform search (Booking.com, Airbnb, Agoda, Expedia) with external booking URLs and read-only protections.
- **Weather & Geocoding**: Dynamic destination coordinate resolution and 7-day forecast via Open-Meteo with caching.
- **Currency Engine**: Reference exchange rates via Frankfurter v2 API with Python `Decimal` precision.
- **Simulated Booking Engine**: Full booking lifecycle (`PENDING` -> `CONFIRMED` -> `MODIFIED` -> `CANCELLED` -> `REFUNDED`), unique operation IDs (`op_...`), idempotency keys, independent database read-back after write, and financial ledger reconciliation.
- **Admin Control Center**: Polished SaaS admin suite at `/admin` featuring Provider Management, CMS, Bookings, Ledger, User Management, SoloConnect, Audit Logs, and an Interactive MCP Live Tester.

---

## Directory Structure

```text
├── backend/
│   ├── api/                 # FastAPI REST API & /mcp Streamable HTTP mount
│   ├── booking/             # Simulated booking engine & Decimal financial ledger
│   ├── database/            # Supabase schema definitions & PostgreSQL migrations
│   ├── itinerary/           # Itinerary creation and modification engine
│   ├── mcp_server/          # Official MCP 2.x MCPServer with 24 typed tools
│   ├── providers/           # Modular providers (RailCore, Qrail, StayingAPI, Open-Meteo, Frankfurter, Groq)
│   ├── tests/               # Pytest automated test suite (10/10 passing)
│   └── config.py            # Secure environment variable configuration
├── frontend/
│   ├── src/app/             # Next.js App Router
│   │   ├── admin/page.tsx   # SaaS Admin Control Center & CMS
│   │   ├── page.tsx         # Zero-Screen ambient voice & tool call showcase
│   │   └── layout.tsx       # Root layout & styling
├── docs/                    # Architectural, Provider, MCP, and Deployment guides
├── .env.example             # Clean environment variables template
└── vercel.json              # Vercel deployment configuration
```

---

## Quickstart

### 1. Backend Setup
```bash
python -m pip install fastapi uvicorn mcp httpx python-dotenv pytest pytest-asyncio
python -m pytest backend/tests/test_railpilot.py -v
uvicorn backend.api.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```

Visit the applications:
- **Zero-Screen Traveller Showcase**: `http://localhost:3000/`
- **Admin Control Center**: `http://localhost:3000/admin`
- **MCP Streamable HTTP Endpoint**: `http://localhost:8000/mcp`
