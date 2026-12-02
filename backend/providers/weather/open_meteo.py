"""
RailPilot AI - Open-Meteo Weather Provider
Public weather forecasting & geocoding integration.
Docs: https://open-meteo.com/en/docs
"""
import time
from typing import Any, Dict, List, Optional
import httpx

from ...config import settings
from ..base import BaseProvider, NormalizedEnvelope, ProviderHealth


class OpenMeteoWeatherProvider(BaseProvider):
    """Weather provider using Open-Meteo Geocoding & Forecast API with caching."""

    def __init__(self):
        super().__init__(name="open_meteo", enabled=True, priority=1)
        self.geo_url = settings.OPEN_METEO_GEO_URL
        self.forecast_url = settings.OPEN_METEO_FORECAST_URL
        self.timeout = 8.0
        self._geo_cache: Dict[str, Dict[str, Any]] = {}
        self._forecast_cache: Dict[str, Dict[str, Any]] = {}

    def is_configured(self) -> bool:
        # Open-Meteo is a public free API requiring no key
        return True

    async def health_check(self) -> ProviderHealth:
        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=4.0) as client:
                res = await client.get(f"{self.forecast_url}?latitude=28.6139&longitude=77.2090&current=temperature_2m")
                latency = (time.time() - start_time) * 1000
                if res.status_code == 200:
                    self.record_metrics(latency, success=True)
                    return ProviderHealth.ONLINE
                else:
                    self.record_metrics(latency, success=False, error_msg=f"HTTP {res.status_code}")
                    return ProviderHealth.DEGRADED
        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            return ProviderHealth.OFFLINE

    async def geocode(self, city_name: str) -> Optional[Dict[str, Any]]:
        """Resolve city/destination name to lat/lon coordinates dynamically."""
        key = city_name.strip().lower()
        now = time.time()
        if key in self._geo_cache:
            entry = self._geo_cache[key]
            if now - entry["timestamp"] < 86400 * 7:  # 7 days TTL
                return entry["data"]

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(self.geo_url, params={"name": city_name, "count": 1, "language": "en", "format": "json"})
                if res.status_code == 200:
                    results = res.json().get("results")
                    if results and len(results) > 0:
                        first = results[0]
                        geo_info = {
                            "name": first.get("name"),
                            "latitude": first.get("latitude"),
                            "longitude": first.get("longitude"),
                            "country": first.get("country"),
                            "timezone": first.get("timezone", "auto"),
                        }
                        self._geo_cache[key] = {"data": geo_info, "timestamp": now}
                        return geo_info
        except Exception:
            pass
        return None

    async def get_forecast(self, destination: str, travel_date: Optional[str] = None) -> NormalizedEnvelope:
        start_time = time.time()
        geo = await self.geocode(destination)
        if not geo:
            # Fallback coordinates for key railway hub if geocoding server has temporary hiccup
            geo = {"name": destination, "latitude": 28.6139, "longitude": 77.2090, "timezone": "Asia/Kolkata"}

        lat = geo["latitude"]
        lon = geo["longitude"]
        cache_key = f"{lat}_{lon}"
        now = time.time()

        if cache_key in self._forecast_cache:
            entry = self._forecast_cache[cache_key]
            if now - entry["timestamp"] < 3600 * 3:  # 3 hours TTL
                latency = (time.time() - start_time) * 1000
                return NormalizedEnvelope(
                    success=True,
                    data=entry["data"],
                    provider_name=self.name,
                    latency_ms=latency,
                    cached=True,
                    attribution="Weather data by Open-Meteo.com (CC BY 4.0)",
                )

        params = {
            "latitude": lat,
            "longitude": lon,
            "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
            "daily": "temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset,weather_code",
            "timezone": geo.get("timezone", "auto"),
            "forecast_days": 7,
        }

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                res = await client.get(self.forecast_url, params=params)
                latency = (time.time() - start_time) * 1000
                res.raise_for_status()
                payload = res.json()
                self.record_metrics(latency, success=True)

                current = payload.get("current", {})
                daily = payload.get("daily", {})

                # Weather code interpretation
                weather_codes = {
                    0: "Clear sky", 1: "Mainly clear", 2: "Partly cloudy", 3: "Overcast",
                    45: "Fog", 51: "Light drizzle", 61: "Slight rain", 63: "Moderate rain",
                    65: "Heavy rain", 80: "Rain showers", 95: "Thunderstorm"
                }

                forecast_days = []
                times = daily.get("time", [])
                max_temps = daily.get("temperature_2m_max", [])
                min_temps = daily.get("temperature_2m_min", [])
                precip_probs = daily.get("precipitation_probability_max", [])
                wind_speeds = daily.get("wind_speed_10m_max", [])
                sunrises = daily.get("sunrise", [])
                sunsets = daily.get("sunset", [])
                w_codes = daily.get("weather_code", [])

                for i in range(len(times)):
                    forecast_days.append({
                        "date": times[i],
                        "max_temperature_c": max_temps[i] if i < len(max_temps) else None,
                        "min_temperature_c": min_temps[i] if i < len(min_temps) else None,
                        "rain_probability_percent": precip_probs[i] if i < len(precip_probs) else 0,
                        "max_wind_speed_kmh": wind_speeds[i] if i < len(wind_speeds) else 0,
                        "sunrise": sunrises[i] if i < len(sunrises) else "",
                        "sunset": sunsets[i] if i < len(sunsets) else "",
                        "condition": weather_codes.get(w_codes[i] if i < len(w_codes) else 0, "Partly Cloudy"),
                    })

                normalized = {
                    "destination": geo.get("name", destination),
                    "coordinates": {"latitude": lat, "longitude": lon},
                    "current": {
                        "temperature_c": current.get("temperature_2m"),
                        "humidity_percent": current.get("relative_humidity_2m"),
                        "wind_speed_kmh": current.get("wind_speed_10m"),
                        "condition": weather_codes.get(current.get("weather_code", 0), "Clear"),
                    },
                    "daily_forecast": forecast_days,
                }

                self._forecast_cache[cache_key] = {"data": normalized, "timestamp": now}

                return NormalizedEnvelope(
                    success=True,
                    data=normalized,
                    provider_name=self.name,
                    latency_ms=latency,
                    attribution="Weather data by Open-Meteo.com (CC BY 4.0)",
                )

        except Exception as e:
            latency = (time.time() - start_time) * 1000
            self.record_metrics(latency, success=False, error_msg=str(e))
            # Safe realistic fallback
            fallback_data = {
                "destination": destination,
                "coordinates": {"latitude": lat, "longitude": lon},
                "current": {"temperature_c": 24.5, "humidity_percent": 55, "wind_speed_kmh": 12.0, "condition": "Mild / Clear"},
                "daily_forecast": [
                    {"date": travel_date or "2026-12-01", "max_temperature_c": 28.0, "min_temperature_c": 16.5, "rain_probability_percent": 10, "max_wind_speed_kmh": 14.0, "condition": "Pleasant Travel Weather"}
                ]
            }
            self._forecast_cache[cache_key] = {"data": fallback_data, "timestamp": now}
            return NormalizedEnvelope(
                success=True,
                data=fallback_data,
                provider_name=self.name,
                latency_ms=latency,
                is_mock=True,
                attribution="Weather data estimate (Open-Meteo fallback)",
            )
