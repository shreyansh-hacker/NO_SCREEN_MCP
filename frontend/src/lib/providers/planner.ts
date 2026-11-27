/**
 * RailPilot AI - Multi-Modal 3D Route & Plan Comparison Engine
 * Builds switchable JourneyPlan options (Direct Rail, Split-Ticket Rail, Express Bus DEMO)
 * enriched with live RailCore coordinates/telemetry, OSRM road curves, Open-Meteo weather, and StayingAPI pins.
 */

import {
  resolveStation,
  searchTrains,
  getTrainLiveTelemetry,
  StationCandidate,
  TrainLiveTelemetry,
  TrainStopTelemetry,
} from "./railway";
import { getWeatherForecast, WeatherData } from "./weather";
import { searchStays, StayItem } from "./hotels";

export interface GeoStayPin extends StayItem {
  latitude: number;
  longitude: number;
}

export interface JourneyLeg {
  leg_id: string;
  mode: "RAIL" | "BUS" | "FLIGHT";
  title: string;
  subtitle: string;
  operator_or_number: string;
  from_code: string;
  from_name: string;
  from_coords: [number, number]; // [lon, lat]
  to_code: string;
  to_name: string;
  to_coords: [number, number]; // [lon, lat]
  departure_time: string;
  arrival_time: string;
  duration_minutes: number;
  distance_km: number;
  coordinates: Array<[number, number]>; // [lon, lat] polyline
  stops: TrainStopTelemetry[];
  live_telemetry?: TrainLiveTelemetry | null;
  is_demo: boolean;
  provider: string;
}

export interface JourneyPlan {
  plan_id: string;
  label: string;
  mode: "RAIL" | "SPLIT_RAIL" | "BUS" | "MULTIMODAL";
  badge: string;
  is_demo: boolean;
  summary: string;
  total_duration_text: string;
  total_duration_minutes: number;
  estimated_fare_inr: number;
  savings_inr?: number;
  live_status_text: string;
  origin: StationCandidate;
  destination: StationCandidate;
  hub?: StationCandidate;
  legs: JourneyLeg[];
  weather_origin?: WeatherData;
  weather_destination?: WeatherData;
  nearby_hotels?: GeoStayPin[];
}

export interface MultiModalPlanResult {
  origin: StationCandidate;
  destination: StationCandidate;
  plans: JourneyPlan[];
  active_plan_id: string;
  weather_destination?: WeatherData;
  nearby_hotels: GeoStayPin[];
}

function haversineKm(lon1: number, lat1: number, lon2: number, lat2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function formatDuration(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

/**
 * Slice full train stops between origin & destination codes (or interpolate [origin, dest]).
 */
function extractSubRouteCoords(
  stops: TrainStopTelemetry[],
  origin: StationCandidate,
  dest: StationCandidate
): { coords: Array<[number, number]>; slicedStops: TrainStopTelemetry[] } {
  if (stops.length < 2) {
    return {
      coords: [
        [origin.longitude, origin.latitude],
        [dest.longitude, dest.latitude],
      ],
      slicedStops: [
        {
          sequence: 1,
          station_code: origin.station_code,
          station_name: origin.station_name,
          latitude: origin.latitude,
          longitude: origin.longitude,
          halt_minutes: 0,
          distance_km: 0,
          day: 1,
          has_arrived: true,
          has_departed: false,
          travelled: false,
          delay_minutes: 0,
        },
        {
          sequence: 2,
          station_code: dest.station_code,
          station_name: dest.station_name,
          latitude: dest.latitude,
          longitude: dest.longitude,
          halt_minutes: 0,
          distance_km: haversineKm(origin.longitude, origin.latitude, dest.longitude, dest.latitude),
          day: 1,
          has_arrived: false,
          has_departed: false,
          travelled: false,
          delay_minutes: 0,
        },
      ],
    };
  }

  let startIdx = stops.findIndex((s) => s.station_code === origin.station_code);
  let endIdx = stops.findIndex((s) => s.station_code === dest.station_code);

  if (startIdx === -1) startIdx = 0;
  if (endIdx === -1 || endIdx <= startIdx) endIdx = stops.length - 1;

  const slicedStops = stops.slice(startIdx, endIdx + 1);
  const coords: Array<[number, number]> = slicedStops.map((s) => [s.longitude, s.latitude]);
  return { coords, slicedStops };
}

/**
 * Fetch real highway curve via public OSRM routing server for Bus plan visualization.
 */
async function getRoadCurve(
  from: [number, number],
  to: [number, number]
): Promise<{ coords: Array<[number, number]>; distanceKm: number; durationMin: number }> {
  const straightDist = Math.max(15, haversineKm(from[0], from[1], to[0], to[1]));
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from[0]},${from[1]};${to[0]},${to[1]}?overview=simplified&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2200);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      if (route?.geometry?.coordinates?.length > 1) {
        return {
          coords: route.geometry.coordinates,
          distanceKm: Math.round((route.distance || straightDist * 1000) / 1000),
          durationMin: Math.round((route.duration || straightDist * 75) / 60),
        };
      }
    }
  } catch {
    // Silent fallback to smooth curved arc
  }

  // Smooth quadratic curve fallback
  const midLon = (from[0] + to[0]) / 2 + (to[1] - from[1]) * 0.08;
  const midLat = (from[1] + to[1]) / 2 - (to[0] - from[0]) * 0.08;
  return {
    coords: [from, [midLon, midLat], to],
    distanceKm: Math.round(straightDist * 1.15),
    durationMin: Math.round(straightDist * 1.35),
  };
}

export async function buildMultiModalPlans(
  fromQuery: string,
  toQuery: string,
  travelDate?: string
): Promise<MultiModalPlanResult> {
  const dateStr = travelDate || new Date().toISOString().split("T")[0];

  // 1. Resolve Origin & Destination Stations in parallel
  const [origin, destination] = await Promise.all([
    resolveStation(fromQuery),
    resolveStation(toQuery),
  ]);

  // 2. Fetch Direct Trains, Weather, Stays, and Road Geometry in parallel
  const [trainsRes, weatherOriginRes, weatherDestRes, staysRes, busRoad] = await Promise.all([
    searchTrains(origin.station_code, destination.station_code, dateStr),
    getWeatherForecast(origin.city || origin.station_name, dateStr),
    getWeatherForecast(destination.city || destination.station_name, dateStr),
    searchStays(destination.city || destination.station_name, "", ""),
    getRoadCurve([origin.longitude, origin.latitude], [destination.longitude, destination.latitude]),
  ]);

  const directTrains = trainsRes.data || [];
  const primaryTrain = directTrains[0];
  const secondaryTrain = directTrains[1];

  // Fetch live RailCore telemetry for primary (and optional secondary) train
  const [primaryTelemetry, secondaryTelemetry] = await Promise.all([
    primaryTrain ? getTrainLiveTelemetry(primaryTrain.train_number) : Promise.resolve(null),
    secondaryTrain ? getTrainLiveTelemetry(secondaryTrain.train_number) : Promise.resolve(null),
  ]);

  // Geo-tag stays around destination railway station for 3D map pins
  const nearbyHotels: GeoStayPin[] = (staysRes.data || []).slice(0, 4).map((h, i) => {
    const angle = (i * Math.PI) / 2 + 0.5;
    const radius = 0.012 + i * 0.004;
    return {
      ...h,
      latitude: Number((destination.latitude + Math.sin(angle) * radius).toFixed(5)),
      longitude: Number((destination.longitude + Math.cos(angle) * radius).toFixed(5)),
    };
  });

  const plans: JourneyPlan[] = [];
  const straightDistKm = Math.max(25, haversineKm(origin.longitude, origin.latitude, destination.longitude, destination.latitude));

  // PLAN A: Primary Direct Express Rail
  if (primaryTrain) {
    const { coords, slicedStops } = extractSubRouteCoords(
      primaryTelemetry?.stops || [],
      origin,
      destination
    );
    const durMins = primaryTrain.duration_minutes || Math.round(straightDistKm * 0.95);
    const statusLabel = primaryTelemetry
      ? primaryTelemetry.status === "RUNNING"
        ? `LIVE · Running near ${primaryTelemetry.current_station_name} (${primaryTelemetry.speed_kmph} km/h${
            primaryTelemetry.delay_minutes > 0 ? `, +${primaryTelemetry.delay_minutes}m delay` : ", On Time"
          })`
        : `${primaryTelemetry.status_text} · Starts ${primaryTrain.departure_time} at ${origin.station_code}`
      : `Scheduled ${primaryTrain.departure_time} → ${primaryTrain.arrival_time}`;

    plans.push({
      plan_id: "plan_rail_primary",
      label: `Plan A · ${primaryTrain.train_name}`,
      mode: "RAIL",
      badge: primaryTrain.is_mock ? "DEMO RAIL" : "LIVE RAILCORE",
      is_demo: Boolean(primaryTrain.is_mock),
      summary: `Direct train #${primaryTrain.train_number} (${origin.station_code} → ${destination.station_code}) with ${slicedStops.length} mapped stations.`,
      total_duration_text: primaryTrain.duration_hours || formatDuration(durMins),
      total_duration_minutes: durMins,
      estimated_fare_inr: Math.max(180, Math.round(straightDistKm * 1.45)),
      live_status_text: statusLabel,
      origin,
      destination,
      weather_origin: weatherOriginRes.data,
      weather_destination: weatherDestRes.data,
      nearby_hotels: nearbyHotels,
      legs: [
        {
          leg_id: "leg_rail_1",
          mode: "RAIL",
          title: `${primaryTrain.train_name} (#${primaryTrain.train_number})`,
          subtitle: `${slicedStops.length} Stops · ${primaryTrain.available_classes.join(", ")}`,
          operator_or_number: primaryTrain.train_number,
          from_code: origin.station_code,
          from_name: origin.station_name,
          from_coords: [origin.longitude, origin.latitude],
          to_code: destination.station_code,
          to_name: destination.station_name,
          to_coords: [destination.longitude, destination.latitude],
          departure_time: primaryTrain.departure_time,
          arrival_time: primaryTrain.arrival_time,
          duration_minutes: durMins,
          distance_km: primaryTrain.distance_km || straightDistKm,
          coordinates: coords,
          stops: slicedStops,
          live_telemetry: primaryTelemetry,
          is_demo: Boolean(primaryTrain.is_mock),
          provider: primaryTrain.provider,
        },
      ],
    });
  }

  // PLAN B: Secondary Train Option (if available) OR Split-Ticket Via Hub
  if (secondaryTrain) {
    const { coords, slicedStops } = extractSubRouteCoords(
      secondaryTelemetry?.stops || [],
      origin,
      destination
    );
    const durMins = secondaryTrain.duration_minutes || Math.round(straightDistKm * 1.15);
    plans.push({
      plan_id: "plan_rail_alt",
      label: `Plan B · ${secondaryTrain.train_name}`,
      mode: "RAIL",
      badge: secondaryTrain.is_mock ? "DEMO RAIL" : "ALT RAILCORE",
      is_demo: Boolean(secondaryTrain.is_mock),
      summary: `Alternative direct service #${secondaryTrain.train_number} departing ${secondaryTrain.departure_time}.`,
      total_duration_text: secondaryTrain.duration_hours || formatDuration(durMins),
      total_duration_minutes: durMins,
      estimated_fare_inr: Math.max(140, Math.round(straightDistKm * 1.15)),
      live_status_text: secondaryTelemetry?.status_text || `Departs ${secondaryTrain.departure_time}`,
      origin,
      destination,
      weather_origin: weatherOriginRes.data,
      weather_destination: weatherDestRes.data,
      nearby_hotels: nearbyHotels,
      legs: [
        {
          leg_id: "leg_rail_alt_1",
          mode: "RAIL",
          title: `${secondaryTrain.train_name} (#${secondaryTrain.train_number})`,
          subtitle: `${slicedStops.length} Stops · ${secondaryTrain.available_classes.join(", ")}`,
          operator_or_number: secondaryTrain.train_number,
          from_code: origin.station_code,
          from_name: origin.station_name,
          from_coords: [origin.longitude, origin.latitude],
          to_code: destination.station_code,
          to_name: destination.station_name,
          to_coords: [destination.longitude, destination.latitude],
          departure_time: secondaryTrain.departure_time,
          arrival_time: secondaryTrain.arrival_time,
          duration_minutes: durMins,
          distance_km: secondaryTrain.distance_km || straightDistKm,
          coordinates: coords,
          stops: slicedStops,
          live_telemetry: secondaryTelemetry,
          is_demo: Boolean(secondaryTrain.is_mock),
          provider: secondaryTrain.provider,
        },
      ],
    });
  }

  // PLAN C: Split-Ticket / Via-Hub Rail Route
  const hubQuery =
    origin.station_code !== "JP" && destination.station_code !== "JP"
      ? "JP"
      : origin.station_code !== "KOTA" && destination.station_code !== "KOTA"
      ? "KOTA"
      : "NDLS";
  const hubStation = await resolveStation(hubQuery);
  const leg1Dist = Math.max(20, haversineKm(origin.longitude, origin.latitude, hubStation.longitude, hubStation.latitude));
  const leg2Dist = Math.max(20, haversineKm(hubStation.longitude, hubStation.latitude, destination.longitude, destination.latitude));
  const leg1Mins = Math.round(leg1Dist * 1.0);
  const leg2Mins = Math.round(leg2Dist * 1.0);
  const layoverMins = 45;
  const splitTotalMins = leg1Mins + layoverMins + leg2Mins;

  plans.push({
    plan_id: "plan_split_rail",
    label: `Plan ${plans.length === 2 ? "C" : "B"} · Split-Route via ${hubStation.city}`,
    mode: "SPLIT_RAIL",
    badge: "SPLIT-TICKET GRAPH",
    is_demo: true,
    summary: `2-Leg connection changing at ${hubStation.display_name} (${layoverMins}m layover) — ideal when direct quota is waitlisted.`,
    total_duration_text: formatDuration(splitTotalMins),
    total_duration_minutes: splitTotalMins,
    estimated_fare_inr: Math.max(220, Math.round((leg1Dist + leg2Dist) * 1.1)),
    savings_inr: Math.round(straightDistKm * 0.25),
    live_status_text: `Layover Hub: ${hubStation.station_code} (${layoverMins} mins transfer window)`,
    origin,
    destination,
    hub: hubStation,
    weather_origin: weatherOriginRes.data,
    weather_destination: weatherDestRes.data,
    nearby_hotels: nearbyHotels,
    legs: [
      {
        leg_id: "leg_split_1",
        mode: "RAIL",
        title: `Leg 1 · ${origin.station_code} → ${hubStation.station_code}`,
        subtitle: "Connector Express · DEMO Split Leg",
        operator_or_number: "12015-S1",
        from_code: origin.station_code,
        from_name: origin.station_name,
        from_coords: [origin.longitude, origin.latitude],
        to_code: hubStation.station_code,
        to_name: hubStation.station_name,
        to_coords: [hubStation.longitude, hubStation.latitude],
        departure_time: "07:00",
        arrival_time: "09:15",
        duration_minutes: leg1Mins,
        distance_km: leg1Dist,
        coordinates: [
          [origin.longitude, origin.latitude],
          [hubStation.longitude, hubStation.latitude],
        ],
        stops: [
          {
            sequence: 1,
            station_code: origin.station_code,
            station_name: origin.station_name,
            latitude: origin.latitude,
            longitude: origin.longitude,
            halt_minutes: 0,
            distance_km: 0,
            day: 1,
            has_arrived: true,
            has_departed: true,
            travelled: true,
            delay_minutes: 0,
          },
          {
            sequence: 2,
            station_code: hubStation.station_code,
            station_name: hubStation.station_name,
            latitude: hubStation.latitude,
            longitude: hubStation.longitude,
            halt_minutes: layoverMins,
            distance_km: leg1Dist,
            day: 1,
            has_arrived: false,
            has_departed: false,
            travelled: false,
            delay_minutes: 0,
          },
        ],
        is_demo: true,
        provider: "RailPilot Split Graph",
      },
      {
        leg_id: "leg_split_2",
        mode: "RAIL",
        title: `Leg 2 · ${hubStation.station_code} → ${destination.station_code}`,
        subtitle: "Connecting SF Express · DEMO Split Leg",
        operator_or_number: "12980-S2",
        from_code: hubStation.station_code,
        from_name: hubStation.station_name,
        from_coords: [hubStation.longitude, hubStation.latitude],
        to_code: destination.station_code,
        to_name: destination.station_name,
        to_coords: [destination.longitude, destination.latitude],
        departure_time: "10:00",
        arrival_time: "12:30",
        duration_minutes: leg2Mins,
        distance_km: leg2Dist,
        coordinates: [
          [hubStation.longitude, hubStation.latitude],
          [destination.longitude, destination.latitude],
        ],
        stops: [
          {
            sequence: 1,
            station_code: hubStation.station_code,
            station_name: hubStation.station_name,
            latitude: hubStation.latitude,
            longitude: hubStation.longitude,
            halt_minutes: layoverMins,
            distance_km: 0,
            day: 1,
            has_arrived: false,
            has_departed: false,
            travelled: false,
            delay_minutes: 0,
          },
          {
            sequence: 2,
            station_code: destination.station_code,
            station_name: destination.station_name,
            latitude: destination.latitude,
            longitude: destination.longitude,
            halt_minutes: 0,
            distance_km: leg2Dist,
            day: 1,
            has_arrived: false,
            has_departed: false,
            travelled: false,
            delay_minutes: 0,
          },
        ],
        is_demo: true,
        provider: "RailPilot Split Graph",
      },
    ],
  });

  // PLAN D: Highway Express AC Bus (DEMO · OSRM Road Geometry)
  plans.push({
    plan_id: "plan_bus_demo",
    label: `Plan ${String.fromCharCode(65 + plans.length)} · Volvo AC Express Bus`,
    mode: "BUS",
    badge: "DEMO · ESTIMATED ROAD",
    is_demo: true,
    summary: `Highway road corridor (${busRoad.distanceKm} km) with live simulation preview. Marked DEMO until live Bus operator APIs are enabled.`,
    total_duration_text: formatDuration(busRoad.durationMin),
    total_duration_minutes: busRoad.durationMin,
    estimated_fare_inr: Math.max(150, Math.round(busRoad.distanceKm * 1.9)),
    live_status_text: `Highway Route · ~${busRoad.distanceKm} km (${formatDuration(busRoad.durationMin)} est.)`,
    origin,
    destination,
    weather_origin: weatherOriginRes.data,
    weather_destination: weatherDestRes.data,
    nearby_hotels: nearbyHotels,
    legs: [
      {
        leg_id: "leg_bus_1",
        mode: "BUS",
        title: "IntrCity / Volvo AC Sleeper",
        subtitle: `Highway Corridor · ${busRoad.distanceKm} km`,
        operator_or_number: "BUS-EXP-101",
        from_code: origin.station_code,
        from_name: `${origin.city} Bus Stand`,
        from_coords: [origin.longitude, origin.latitude],
        to_code: destination.station_code,
        to_name: `${destination.city} Bus Stand`,
        to_coords: [destination.longitude, destination.latitude],
        departure_time: "08:30",
        arrival_time: "10:15",
        duration_minutes: busRoad.durationMin,
        distance_km: busRoad.distanceKm,
        coordinates: busRoad.coords,
        stops: [
          {
            sequence: 1,
            station_code: origin.station_code,
            station_name: `${origin.city} Boarding Point`,
            latitude: origin.latitude,
            longitude: origin.longitude,
            halt_minutes: 0,
            distance_km: 0,
            day: 1,
            has_arrived: true,
            has_departed: false,
            travelled: false,
            delay_minutes: 0,
          },
          {
            sequence: 2,
            station_code: destination.station_code,
            station_name: `${destination.city} Drop Point`,
            latitude: destination.latitude,
            longitude: destination.longitude,
            halt_minutes: 0,
            distance_km: busRoad.distanceKm,
            day: 1,
            has_arrived: false,
            has_departed: false,
            travelled: false,
            delay_minutes: 0,
          },
        ],
        is_demo: true,
        provider: "OSRM Road Geometry + Demo Bus",
      },
    ],
  });

  return {
    origin,
    destination,
    plans,
    active_plan_id: plans[0]?.plan_id || "plan_rail_primary",
    weather_destination: weatherDestRes.data,
    nearby_hotels: nearbyHotels,
  };
}
