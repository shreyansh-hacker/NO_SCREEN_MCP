"""
RailPilot AI - Core Configuration
Loads environment variables securely without exposing secrets.
"""
import os
from typing import Optional
from pathlib import Path
from dotenv import load_dotenv

# Search for .env in current and parent directory
env_path = Path(__file__).resolve().parent.parent / ".env"
if env_path.exists():
    load_dotenv(dotenv_path=env_path)
else:
    load_dotenv()


class Settings:
    # Groq AI
    GROQ_API_KEY: str = os.getenv("GROQ_API_KEY", "")
    GROQ_MODEL: str = os.getenv("GROQ_MODEL", "llama-3.3-70b-versatile")

    # Supabase
    SUPABASE_URL: str = os.getenv("SUPABASE_URL", "")
    SUPABASE_ANON_KEY: str = os.getenv("SUPABASE_ANON_KEY", "")
    SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./railpilot.db")

    # Railway Providers
    RAILCORE_API_KEY: str = os.getenv("RAILCORE_API_KEY", "")
    QRAIL_API_KEY: str = os.getenv("QRAIL_API_KEY", "")

    # Hotel Provider
    STAYINGAPI_KEY: str = os.getenv("STAYINGAPI_KEY", "")

    # MCP Security
    MCP_AUTH_SECRET: str = os.getenv("MCP_AUTH_SECRET", "railpilot_default_mcp_secret_2026")

    # Modes
    RAIL_DATA_MODE: str = os.getenv("RAIL_DATA_MODE", "live").lower()
    BOOKING_MODE: str = os.getenv("BOOKING_MODE", "mock").lower()
    DEMO_MODE: bool = os.getenv("DEMO_MODE", "true").lower() in ("true", "1", "yes")

    # Weather & Currency public API endpoints
    OPEN_METEO_GEO_URL: str = "https://geocoding-api.open-meteo.com/v1/search"
    OPEN_METEO_FORECAST_URL: str = "https://api.open-meteo.com/v1/forecast"
    FRANKFURTER_V2_URL: str = "https://api.frankfurter.dev/v2"

    @classmethod
    def get_public_provider_status(cls) -> dict:
        """Returns safe status of configured keys without revealing secrets."""
        return {
            "groq": {
                "configured": bool(cls.GROQ_API_KEY.strip()),
                "model": cls.GROQ_MODEL,
                "env_var": "GROQ_API_KEY",
            },
            "railcore": {
                "configured": bool(cls.RAILCORE_API_KEY.strip()),
                "env_var": "RAILCORE_API_KEY",
            },
            "qrail": {
                "configured": bool(cls.QRAIL_API_KEY.strip()),
                "env_var": "QRAIL_API_KEY",
            },
            "stayingapi": {
                "configured": bool(cls.STAYINGAPI_KEY.strip()),
                "env_var": "STAYINGAPI_KEY",
            },
            "open_meteo": {
                "configured": True,
                "notes": "Public free API (No key required)",
            },
            "frankfurter": {
                "configured": True,
                "notes": "Public v2 API (No key required)",
            },
            "supabase": {
                "configured": bool(cls.SUPABASE_URL.strip() and cls.SUPABASE_ANON_KEY.strip()),
                "env_var": "SUPABASE_URL / SUPABASE_ANON_KEY",
            },
            "demo_mode": cls.DEMO_MODE,
            "booking_mode": cls.BOOKING_MODE,
            "rail_data_mode": cls.RAIL_DATA_MODE,
        }


settings = Settings()
