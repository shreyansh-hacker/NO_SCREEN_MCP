# Environment Setup Guide

To configure RailPilot AI, copy `.env.example` to `.env` in the project root:

```bash
cp .env.example .env
```

### Environment Variables Template

```env
# AI Provider (Groq)
GROQ_API_KEY=your_groq_api_key_here
GROQ_MODEL=llama-3.3-70b-versatile

# Supabase PostgreSQL & Auth
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_public_key_here
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_secret_key_here
DATABASE_URL=postgresql://postgres:password@host:5432/postgres

# Railway Providers
RAILCORE_API_KEY=your_railcore_api_key_here
QRAIL_API_KEY=your_qrail_api_key_here

# Hotel Provider
STAYINGAPI_KEY=your_stayingapi_key_here

# MCP Security & Modes
MCP_AUTH_SECRET=your_mcp_auth_secret_here
RAIL_DATA_MODE=live
BOOKING_MODE=mock
DEMO_MODE=true
```

> **Note**: Open-Meteo and Frankfurter v2 are public endpoints and do not require API keys.
