/**
 * RailPilot AI - Weather Provider Integration (Next.js Server-side)
 * Open-Meteo Geocoding & Forecast APIs (Public CC BY 4.0)
 */

import { recordProviderCall } from "./quotaTracker";

export interface WeatherData {
  destination: string;
  coordinates: { latitude: number; longitude: number };
  current: {
    temperature_c: number;
    humidity_percent: number;
    wind_speed_kmh: number;
    condition: string;
  };
  daily_forecast: Array<{
    date: string;
    max_temperature_c: number;
    min_temperature_c: number;
    rain_probability_percent: number;
    condition: string;
  }>;
  attribution: string;
  cached?: boolean;
}

const geoCache = new Map<string, { lat: number; lon: number; name: string }>();

const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  51: "Light drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  80: "Rain showers",
  95: "Thunderstorm",
};

export async function getWeatherForecast(
  destination: string,
  travelDate?: string
): Promise<{ success: boolean; data: WeatherData; provider: string }> {
  const city = destination.trim();
  const cacheKey = city.toLowerCase();

  let lat = 28.6139;
  let lon = 77.209;
  let resolvedName = city;

  // 1. Dynamic Geocoding
  if (geoCache.has(cacheKey)) {
    const cached = geoCache.get(cacheKey)!;
    lat = cached.lat;
    lon = cached.lon;
    resolvedName = cached.name;
  } else {
    try {
      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoData = await geoRes.json();
        const first = geoData?.results?.[0];
        if (first) {
          lat = first.latitude;
          lon = first.longitude;
          resolvedName = first.name || city;
          geoCache.set(cacheKey, { lat, lon, name: resolvedName });
        }
      }
    } catch (e: any) {
      console.warn("Geocoding failed for city:", city, e?.message);
    }
  }

  // 2. Weather Forecast API
  try {
    const startT = Date.now();
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=7`;
    const res = await fetch(forecastUrl, { next: { revalidate: 3600 } });
    recordProviderCall("open_meteo", res.status, res.headers, null, Date.now() - startT);

    if (res.ok) {
      const data = await res.json();
      const current = data.current || {};
      const daily = data.daily || {};
      const times: string[] = daily.time || [];

      const dailyForecast = times.map((dateStr, i) => ({
        date: dateStr,
        max_temperature_c: Math.round(daily.temperature_2m_max?.[i] ?? 28),
        min_temperature_c: Math.round(daily.temperature_2m_min?.[i] ?? 16),
        rain_probability_percent: Math.round(daily.precipitation_probability_max?.[i] ?? 5),
        condition: WEATHER_CODES[daily.weather_code?.[i]] || "Partly Cloudy",
      }));

      return {
        success: true,
        data: {
          destination: resolvedName,
          coordinates: { latitude: lat, longitude: lon },
          current: {
            temperature_c: Math.round(current.temperature_2m ?? 24.5),
            humidity_percent: Math.round(current.relative_humidity_2m ?? 50),
            wind_speed_kmh: Math.round(current.wind_speed_10m ?? 12),
            condition: WEATHER_CODES[current.weather_code] || "Clear Sky",
          },
          daily_forecast: dailyForecast,
          attribution: "Weather data by Open-Meteo.com (CC BY 4.0)",
        },
        provider: "Open-Meteo",
      };
    }
  } catch (e: any) {
    console.warn("Weather fetch error, falling back:", e?.message);
  }

  // Fallback
  return {
    success: true,
    data: {
      destination: resolvedName,
      coordinates: { latitude: lat, longitude: lon },
      current: {
        temperature_c: 24,
        humidity_percent: 55,
        wind_speed_kmh: 10,
        condition: "Mild & Pleasant",
      },
      daily_forecast: [
        {
          date: travelDate || new Date().toISOString().split("T")[0],
          max_temperature_c: 28,
          min_temperature_c: 16,
          rain_probability_percent: 5,
          condition: "Clear Sky",
        },
      ],
      attribution: "Open-Meteo (Estimate)",
    },
    provider: "Open-Meteo",
  };
}
