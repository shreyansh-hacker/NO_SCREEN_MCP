"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Map as MapLibreMap,
  NavigationControl,
  Marker,
  LngLatBounds,
  setWorkerUrl,
  type StyleSpecification,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import * as turf from "@turf/turf";
import {
  Building2,
  Eye,
  Layers,
  MapPin,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Train,
  Bus,
  Wind,
  X,
  ExternalLink,
  Satellite,
} from "lucide-react";
import type { JourneyPlan, GeoStayPin } from "@/lib/providers/planner";
import type { TrainStopTelemetry, TrainLiveTelemetry } from "@/lib/providers/railway";

interface MapViewport3DProps {
  plans: JourneyPlan[];
  activePlanId: string;
  onSelectPlan: (planId: string) => void;
  standaloneTelemetry?: TrainLiveTelemetry | null;
  focusStopCoords?: [number, number] | null;
  onRequestHotelsNear?: (city: string) => void;
}

const VOYAGER_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "esri-street": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles © Esri",
    },
  },
  layers: [
    {
      id: "esri-street-layer",
      type: "raster",
      source: "esri-street",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const DARK_MAP_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "esri-dark-base": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles © Esri",
    },
    "esri-dark-ref": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
    },
  },
  layers: [
    {
      id: "esri-dark-base-layer",
      type: "raster",
      source: "esri-dark-base",
      minzoom: 0,
      maxzoom: 16,
    },
    {
      id: "esri-dark-ref-layer",
      type: "raster",
      source: "esri-dark-ref",
      minzoom: 0,
      maxzoom: 16,
    },
  ],
};

const SATELLITE_HYBRID_STYLE: StyleSpecification = {
  version: 8,
  sources: {
    "esri-satellite": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
      attribution: "Tiles © Esri",
    },
    "esri-labels": {
      type: "raster",
      tiles: [
        "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
      ],
      tileSize: 256,
    },
  },
  layers: [
    {
      id: "esri-satellite-layer",
      type: "raster",
      source: "esri-satellite",
      minzoom: 0,
      maxzoom: 19,
    },
    {
      id: "esri-labels-layer",
      type: "raster",
      source: "esri-labels",
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

export default function MapViewport3D({
  plans,
  activePlanId,
  onSelectPlan,
  standaloneTelemetry,
  focusStopCoords,
  onRequestHotelsNear,
}: MapViewport3DProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const vehicleMarkerRef = useRef<Marker | null>(null);

  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapStyleMode, setMapStyleMode] = useState<"map" | "satellite" | "dark">("map");
  const [pitch3D, setPitch3D] = useState(true);
  const [chaseCam, setChaseCam] = useState(false);
  const [showHotels, setShowHotels] = useState(true);

  const [trackingMode, setTrackingMode] = useState<"live" | "playback">("live");
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 10 | 60>(10);
  const [progress, setProgress] = useState<number>(0);
  const [selectedStop, setSelectedStop] = useState<TrainStopTelemetry | null>(null);
  const [selectedHotel, setSelectedHotel] = useState<GeoStayPin | null>(null);
  const [liveRefreshAt, setLiveRefreshAt] = useState<string>("");
  const [polledTelemetry, setPolledTelemetry] = useState<TrainLiveTelemetry | null>(null);

  const activePlan = useMemo(
    () => plans.find((p) => p.plan_id === activePlanId) || plans[0] || null,
    [plans, activePlanId]
  );

  const fullRouteCoords = useMemo<Array<[number, number]>>(() => {
    if (!activePlan) return [];
    const pts: Array<[number, number]> = [];
    for (const leg of activePlan.legs) {
      for (const c of leg.coordinates) {
        const last = pts[pts.length - 1];
        if (!last || last[0] !== c[0] || last[1] !== c[1]) {
          pts.push(c);
        }
      }
    }
    return pts;
  }, [activePlan]);

  const activeStops = useMemo<TrainStopTelemetry[]>(() => {
    if (!activePlan) return [];
    const all: TrainStopTelemetry[] = [];
    for (const leg of activePlan.legs) {
      for (const s of leg.stops) {
        if (!all.some((existing) => existing.station_code === s.station_code)) {
          all.push(s);
        }
      }
    }
    return all;
  }, [activePlan]);

  const effectiveTelemetry = useMemo(() => {
    if (polledTelemetry) return polledTelemetry;
    const legTel = activePlan?.legs.find((l) => l.live_telemetry)?.live_telemetry;
    return legTel || standaloneTelemetry || null;
  }, [polledTelemetry, activePlan, standaloneTelemetry]);

  useEffect(() => {
    setPolledTelemetry(null);
    setSelectedStop(null);
    setSelectedHotel(null);
    if (effectiveTelemetry && effectiveTelemetry.status === "RUNNING") {
      setTrackingMode("live");
      setProgress(effectiveTelemetry.progress_percent || 0);
      setIsPlaying(false);
    } else if (effectiveTelemetry && effectiveTelemetry.status === "COMPLETED") {
      setTrackingMode("live");
      setProgress(100);
      setIsPlaying(false);
    } else {
      setProgress(0);
      setIsPlaying(false);
    }
  }, [activePlanId]);

  // Live 60s polling only when train is actively RUNNING
  useEffect(() => {
    if (trackingMode !== "live" || !activePlan) return;
    if (effectiveTelemetry && effectiveTelemetry.status !== "RUNNING") return;
    const railLeg = activePlan.legs.find((l) => l.mode === "RAIL");
    if (!railLeg) return;

    const poll = async () => {
      try {
        const res = await fetch(`/api/trains/live-track?train=${encodeURIComponent(railLeg.operator_or_number)}`);
        if (res.ok) {
          const data = await res.json();
          if (data?.telemetry) {
            setPolledTelemetry(data.telemetry);
            setLiveRefreshAt(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
            if (data.telemetry.status === "RUNNING") {
              setProgress(data.telemetry.progress_percent || 0);
            }
          }
        }
      } catch {
        // Silent retry
      }
    };

    const timer = setInterval(poll, 60000);
    return () => clearInterval(timer);
  }, [trackingMode, activePlan, effectiveTelemetry?.status]);

  // Playback animation loop
  useEffect(() => {
    if (!isPlaying || trackingMode !== "playback" || fullRouteCoords.length < 2) return;
    let rafId: number;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      setProgress((prev) => {
        const increment = dt * (playbackSpeed * 0.45);
        const next = prev + increment;
        return next >= 100 ? 0 : next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, trackingMode, playbackSpeed, fullRouteCoords.length]);

  // Fly to clicked stop from timetable
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !focusStopCoords) return;
    setChaseCam(false);
    map.flyTo({
      center: focusStopCoords,
      zoom: 12.5,
      pitch: pitch3D ? 55 : 0,
      duration: 900,
    });
    const match = activeStops.find(
      (s) =>
        Math.abs(s.longitude - focusStopCoords[0]) < 0.01 &&
        Math.abs(s.latitude - focusStopCoords[1]) < 0.01
    );
    if (match) {
      setSelectedStop(match);
      setSelectedHotel(null);
    }
  }, [focusStopCoords, mapLoaded, pitch3D, activeStops]);

  const vehicleState = useMemo(() => {
    if (
      trackingMode === "live" &&
      effectiveTelemetry &&
      effectiveTelemetry.status === "RUNNING" &&
      effectiveTelemetry.latitude &&
      effectiveTelemetry.longitude
    ) {
      return {
        coords: [effectiveTelemetry.longitude, effectiveTelemetry.latitude] as [number, number],
        bearing: 0,
        statusLabel: `LIVE · ${effectiveTelemetry.current_station_name} (${effectiveTelemetry.speed_kmph} km/h)`,
      };
    }

    if (fullRouteCoords.length >= 2) {
      try {
        const line = turf.lineString(fullRouteCoords);
        const totalKm = turf.length(line, { units: "kilometers" });
        const targetKm = Math.max(0, Math.min(totalKm, (progress / 100) * totalKm));
        const pt = turf.along(line, targetKm, { units: "kilometers" });
        const aheadPt = turf.along(line, Math.min(totalKm, targetKm + 1), { units: "kilometers" });
        const bearing = turf.bearing(pt, aheadPt);
        const coords = pt.geometry.coordinates as [number, number];

        let passedStop = activeStops[0];
        let nextStop = activeStops[activeStops.length - 1];
        if (activeStops.length >= 2) {
          const idx = Math.min(
            activeStops.length - 1,
            Math.floor((progress / 100) * (activeStops.length - 1))
          );
          passedStop = activeStops[idx];
          nextStop = activeStops[Math.min(activeStops.length - 1, idx + 1)];
        }

        const label =
          progress >= 99
            ? `Arrived at ${activePlan?.destination.station_name || "Destination"}`
            : passedStop && nextStop && passedStop.station_code !== nextStop.station_code
            ? `Departed ${passedStop.station_name} (${passedStop.station_code}) → Next: ${nextStop.station_name}`
            : activePlan?.live_status_text || `Ready at ${activePlan?.origin.station_name || "Origin"}`;

        return { coords, bearing, statusLabel: label };
      } catch {
        return {
          coords: fullRouteCoords[0],
          bearing: 0,
          statusLabel: activePlan?.live_status_text || "Route Ready",
        };
      }
    }

    return {
      coords: [75.7878, 26.9196] as [number, number],
      bearing: 0,
      statusLabel: "Select a route to visualize",
    };
  }, [trackingMode, effectiveTelemetry, fullRouteCoords, progress, activeStops, activePlan]);

  // Initialize MapLibre GL Instance
  useEffect(() => {
    if (!mapContainerRef.current) return;
    setMapLoaded(false);

    // Point MapLibre Web Worker to static public asset (fixes Next.js 16 Turbopack MIME worker crash)
    try {
      setWorkerUrl("/maplibre-gl-worker.mjs");
    } catch {
      // Ignore if already initialized
    }

    const style =
      mapStyleMode === "map"
        ? VOYAGER_MAP_STYLE
        : mapStyleMode === "satellite"
        ? SATELLITE_HYBRID_STYLE
        : DARK_MAP_STYLE;

    const map = new MapLibreMap({
      container: mapContainerRef.current,
      style,
      center: [75.7878, 26.9196],
      zoom: 6.5,
      pitch: pitch3D ? 45 : 0,
      bearing: 0,
      maxPitch: 70,
    });

    map.addControl(new NavigationControl({ visualizePitch: true }), "top-left");

    map.on("style.load", () => {
      setMapLoaded(true);
    });

    map.on("load", () => {
      setMapLoaded(true);
    });

    mapRef.current = map;
    return () => {
      setMapLoaded(false);
      vehicleMarkerRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, [mapStyleMode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;
    map.easeTo({
      pitch: pitch3D ? 48 : 0,
      bearing: 0,
      duration: 500,
    });
  }, [pitch3D, mapLoaded]);

  // Render Multi-Plan Routes, Markers, Stations & Hotels
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    try {
      const oldLayers = [
        "ghost-routes-line",
        "active-route-casing",
        "active-route-core",
        "active-split-leg2-casing",
        "active-split-leg2",
      ];
      for (const lid of oldLayers) {
        if (map.getLayer(lid)) map.removeLayer(lid);
      }
      const oldSources = ["ghost-routes-src", "active-route-src", "active-split-leg2-src"];
      for (const sid of oldSources) {
        if (map.getSource(sid)) map.removeSource(sid);
      }
    } catch {
      return;
    }

    if (!activePlan) return;

    // 1. Ghost Alternative Routes
    const ghostFeatures: GeoJSON.Feature[] = [];
    for (const plan of plans) {
      if (plan.plan_id === activePlan.plan_id) continue;
      for (const leg of plan.legs) {
        if (leg.coordinates.length >= 2) {
          ghostFeatures.push({
            type: "Feature",
            properties: { plan_id: plan.plan_id, mode: plan.mode },
            geometry: { type: "LineString", coordinates: leg.coordinates },
          });
        }
      }
    }

    map.addSource("ghost-routes-src", {
      type: "geojson",
      data: { type: "FeatureCollection", features: ghostFeatures },
    });
    map.addLayer({
      id: "ghost-routes-line",
      type: "line",
      source: "ghost-routes-src",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": mapStyleMode === "satellite" ? "#E2E8F0" : "#64748B",
        "line-width": 3.5,
        "line-dasharray": [2, 2],
        "line-opacity": 0.65,
      },
    });

    map.on("click", "ghost-routes-line", (e: any) => {
      const pid = e.features?.[0]?.properties?.plan_id;
      if (pid) onSelectPlan(pid);
    });

    // 2. Active Google-Maps-Style Casing + Bright Core Line
    const leg1Coords = activePlan.legs[0]?.coordinates || [];
    const primaryColor = activePlan.mode === "ROAD" ? "#13856D" : "#1A73E8";

    if (leg1Coords.length >= 2) {
      map.addSource("active-route-src", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: leg1Coords },
            },
          ],
        },
      });

      map.addLayer({
        id: "active-route-casing",
        type: "line",
        source: "active-route-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": "#FFFFFF",
          "line-width": 9,
          "line-opacity": 0.95,
        },
      });

      map.addLayer({
        id: "active-route-core",
        type: "line",
        source: "active-route-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": primaryColor,
          "line-width": 5,
          "line-opacity": 1,
        },
      });
    }

    if (activePlan.legs[1]?.coordinates && activePlan.legs[1].coordinates.length >= 2) {
      map.addSource("active-split-leg2-src", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: activePlan.legs[1].coordinates },
            },
          ],
        },
      });
      map.addLayer({
        id: "active-split-leg2-casing",
        type: "line",
        source: "active-split-leg2-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 9, "line-opacity": 0.95 },
      });
      map.addLayer({
        id: "active-split-leg2",
        type: "line",
        source: "active-split-leg2-src",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#13856D", "line-width": 5, "line-opacity": 1 },
      });
    }

    // 2.5 Alternative Route Duration Badges on the Map (Google Maps Style)
    plans.forEach((plan, planIdx) => {
      if (plan.plan_id === activePlan.plan_id) return;
      const firstLegCoords = plan.legs[0]?.coordinates;
      if (!firstLegCoords || firstLegCoords.length < 2) return;
      // Stagger badge offsets (30%, 45%, 60%) so multiple alternate badges don't overlap
      const ratio = 0.3 + (planIdx % 3) * 0.15;
      const targetIdx = Math.min(firstLegCoords.length - 1, Math.floor(firstLegCoords.length * ratio));
      const midCoord = firstLegCoords[targetIdx];
      if (!midCoord) return;

      const altEl = document.createElement("div");
      altEl.className = "cursor-pointer group transform hover:scale-110 transition-transform z-10";
      altEl.innerHTML = `
        <div class="px-2.5 py-1 rounded-full bg-white text-[#14233B] border border-[#CBD5E1] shadow-lg text-[10px] font-bold flex items-center space-x-1.5 hover:border-[#1A73E8] hover:text-[#1A73E8] transition-colors">
          <span>${plan.mode === "ROAD" ? "🚌" : "🚄"}</span>
          <span>${plan.total_duration_text}</span>
          <span class="text-[9px] px-1 py-0.2 rounded bg-[#F1F5F9] text-[#64748B] font-semibold">${plan.badge}</span>
        </div>
      `;
      altEl.addEventListener("click", (e) => {
        e.stopPropagation();
        onSelectPlan(plan.plan_id);
      });
      const marker = new Marker({ element: altEl, anchor: "center" })
        .setLngLat(midCoord)
        .addTo(map);
      markersRef.current.push(marker);
    });

    // 3. Station Milestone Markers
    activeStops.forEach((stop, idx) => {
      const isOrigin = idx === 0;
      const isDest = idx === activeStops.length - 1;
      const isHub = activePlan.hub?.station_code === stop.station_code;
      const isMajorJunction = isHub || stop.halt_minutes >= 10;

      const el = document.createElement("div");
      el.className = "cursor-pointer group relative flex flex-col items-center";

      if (isOrigin || isDest || isHub) {
        const bg = isOrigin ? "#13856D" : isDest ? "#D14343" : "#D97706";
        const icon = isOrigin ? "🟢" : isDest ? "🏁" : "🔄";
        const timeLabel = isOrigin
          ? `Dep ${activePlan.departure_time}`
          : isDest
          ? `Arr ${activePlan.arrival_time}`
          : "Transfer Hub";

        el.innerHTML = `
          <div style="background:${bg};" class="px-2.5 py-1 rounded-full text-white text-[11px] font-bold shadow-lg border-2 border-white flex items-center space-x-1 whitespace-nowrap transform group-hover:scale-110 transition-transform">
            <span>${icon} ${stop.station_name} (${stop.station_code})</span>
            <span class="opacity-90 font-mono text-[10px]">· ${timeLabel}</span>
          </div>
          <div style="background:${bg};" class="w-3 h-3 rounded-full border-2 border-white shadow -mt-1"></div>
        `;
      } else if (isMajorJunction) {
        el.innerHTML = `
          <div class="px-2 py-0.5 rounded-full bg-white text-[#14233B] border border-[#CBD5E1] shadow-md text-[10px] font-bold flex items-center space-x-1 transform group-hover:scale-110 transition-transform">
            <span class="w-1.5 h-1.5 rounded-full bg-[#1A73E8]"></span>
            <span>${stop.station_code}</span>
            <span class="text-[9px] text-[#64748B]">(${stop.halt_minutes}m)</span>
          </div>
          <div class="w-2.5 h-2.5 rounded-full bg-[#1A73E8] border border-white shadow -mt-1"></div>
        `;
      } else {
        const dotColor = stop.travelled ? "#16835D" : "#FFFFFF";
        const borderColor = stop.travelled ? "#FFFFFF" : "#1A73E8";
        el.innerHTML = `
          <div style="background:${dotColor};border-color:${borderColor};" class="w-2.5 h-2.5 rounded-full border-2 shadow-sm group-hover:scale-125 transition-transform"></div>
          <span class="hidden group-hover:block absolute bottom-4 px-2 py-0.5 rounded bg-white text-[#14233B] text-[10px] font-semibold shadow-md border border-[#E2E8F0] whitespace-nowrap z-30 pointer-events-none">
            ${stop.station_name} (${stop.station_code})${stop.halt_minutes > 0 ? ` · ${stop.halt_minutes}m` : ""}
          </span>
        `;
      }

      el.addEventListener("click", (e) => {
        e.stopPropagation();
        setSelectedStop(stop);
        setSelectedHotel(null);
      });

      const marker = new Marker({ element: el, anchor: "bottom" })
        .setLngLat([stop.longitude, stop.latitude])
        .addTo(map);
      markersRef.current.push(marker);
    });

    // 4. Nearby Hotel Pins (StayingAPI Real Only)
    if (showHotels && activePlan.nearby_hotels && activePlan.nearby_hotels.length > 0) {
      activePlan.nearby_hotels.forEach((hotel) => {
        const el = document.createElement("div");
        el.className = "cursor-pointer group";
        el.innerHTML = `
          <div class="px-2 py-0.5 rounded-full bg-white text-[#14233B] border border-[#1A73E8] shadow-md text-[10px] font-bold flex items-center space-x-1 hover:bg-[#1A73E8] hover:text-white transition-colors">
            <span>$${hotel.price_per_night}</span>
            <span class="text-[#B7791F]">★${hotel.rating}</span>
          </div>
        `;
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          setSelectedHotel(hotel);
          setSelectedStop(null);
        });
        const marker = new Marker({ element: el })
          .setLngLat([hotel.longitude, hotel.latitude])
          .addTo(map);
        markersRef.current.push(marker);
      });
    }

    // 5. Fit Bounds smoothly
    if (fullRouteCoords.length >= 2) {
      const bounds = new LngLatBounds();
      fullRouteCoords.forEach((c) => bounds.extend(c));
      map.fitBounds(bounds, {
        padding: { top: 90, bottom: 140, left: 100, right: 100 },
        pitch: pitch3D ? 48 : 0,
        duration: 850,
        maxZoom: 12,
      });
    }
  }, [plans, activePlan, activeStops, fullRouteCoords, mapLoaded, mapStyleMode, showHotels]);

  // Animated Moving Vehicle Marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !activePlan) return;

    if (!vehicleMarkerRef.current) {
      const el = document.createElement("div");
      el.className = "relative flex items-center justify-center";
      el.innerHTML = `
        <div class="absolute w-10 h-10 rounded-full bg-[#1A73E8]/30 animate-ping"></div>
        <div class="relative w-8 h-8 rounded-full bg-[#1A73E8] border-2 border-white shadow-xl flex items-center justify-center text-white text-sm">
          ${activePlan.mode === "ROAD" ? "🚌" : "🚄"}
        </div>
      `;
      vehicleMarkerRef.current = new Marker({ element: el })
        .setLngLat(vehicleState.coords)
        .addTo(map);
    } else {
      vehicleMarkerRef.current.setLngLat(vehicleState.coords);
      const inner = vehicleMarkerRef.current.getElement().querySelectorAll("div")[1];
      if (inner) {
        inner.textContent = activePlan.mode === "ROAD" ? "🚌" : "🚄";
        inner.style.backgroundColor = activePlan.mode === "ROAD" ? "#13856D" : "#1A73E8";
      }
    }

    if (chaseCam && (isPlaying || effectiveTelemetry?.status === "RUNNING")) {
      map.easeTo({
        center: vehicleState.coords,
        zoom: 11,
        pitch: 55,
        bearing: vehicleState.bearing || 0,
        duration: 250,
      });
    }
  }, [vehicleState, mapLoaded, activePlan, chaseCam, isPlaying, effectiveTelemetry]);

  const handleResetView = () => {
    const map = mapRef.current;
    if (!map || fullRouteCoords.length < 2) return;
    setChaseCam(false);
    const bounds = new LngLatBounds();
    fullRouteCoords.forEach((c) => bounds.extend(c));
    map.fitBounds(bounds, {
      padding: { top: 90, bottom: 140, left: 100, right: 100 },
      pitch: pitch3D ? 48 : 0,
      bearing: 0,
      duration: 800,
      maxZoom: 12,
    });
  };

  const handleFlyToOrigin = () => {
    const map = mapRef.current;
    if (!map || activeStops.length === 0) return;
    setChaseCam(false);
    map.flyTo({
      center: [activeStops[0].longitude, activeStops[0].latitude],
      zoom: 12.5,
      pitch: pitch3D ? 50 : 0,
      duration: 800,
    });
  };

  const handleFlyToDestination = () => {
    const map = mapRef.current;
    if (!map || activeStops.length === 0) return;
    setChaseCam(false);
    const dest = activeStops[activeStops.length - 1];
    map.flyTo({
      center: [dest.longitude, dest.latitude],
      zoom: 12.5,
      pitch: pitch3D ? 50 : 0,
      duration: 800,
    });
  };

  return (
    <div className="relative w-full h-full min-h-[480px] rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#E8EEF5] shadow-sm">
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      {/* Top-Right Controls: Google Maps Style Switcher + Weather */}
      <div className="absolute top-3 right-3 z-20 flex flex-col items-end space-y-2">
        {activePlan?.weather_destination && (
          <div className="bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-xl px-3 py-2 shadow-md flex items-center space-x-2 text-xs">
            <Wind className="h-4 w-4 text-[#13856D]" />
            <div>
              <div className="font-bold text-[#14233B]">
                {activePlan.weather_destination.destination}: {activePlan.weather_destination.current.temperature_c}°C
              </div>
              <div className="text-[10px] text-[#64748B]">
                {activePlan.weather_destination.current.condition} · Wind {activePlan.weather_destination.current.wind_speed_kmh} km/h
              </div>
            </div>
          </div>
        )}

        {/* Map / Satellite / Dark & 3D Controls */}
        <div className="bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-xl p-1 shadow-md flex items-center space-x-1">
          <button
            onClick={() => setMapStyleMode("map")}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              mapStyleMode === "map" ? "bg-[#1A73E8] text-white" : "text-[#64748B] hover:bg-[#F4F7FC]"
            }`}
          >
            Map
          </button>
          <button
            onClick={() => setMapStyleMode("satellite")}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition-colors ${
              mapStyleMode === "satellite" ? "bg-[#1A73E8] text-white" : "text-[#64748B] hover:bg-[#F4F7FC]"
            }`}
          >
            <Satellite className="h-3 w-3" />
            <span>Satellite</span>
          </button>
          <button
            onClick={() => setMapStyleMode("dark")}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
              mapStyleMode === "dark" ? "bg-[#14233B] text-white" : "text-[#64748B] hover:bg-[#F4F7FC]"
            }`}
          >
            Dark
          </button>

          <div className="w-px h-4 bg-[#E2E8F0] mx-0.5" />

          <button
            onClick={() => setPitch3D((p) => !p)}
            title="Toggle 3D Tilt"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition-colors ${
              pitch3D ? "bg-[#245CC5]/15 text-[#245CC5]" : "text-[#64748B] hover:bg-[#F4F7FC]"
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>3D</span>
          </button>

          <button
            onClick={() => setChaseCam((c) => !c)}
            title="Follow Vehicle"
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center space-x-1 transition-colors ${
              chaseCam ? "bg-[#13856D] text-white" : "text-[#64748B] hover:bg-[#F4F7FC]"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Follow</span>
          </button>

          <button
            onClick={handleResetView}
            title="Reset Route Bounds"
            className="p-1.5 rounded-lg text-[#64748B] hover:bg-[#F4F7FC] hover:text-[#1A73E8]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Quick Corridor & Station Navigation Chips (Google Maps Style) */}
        {activePlan && (
          <div className="bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-xl px-2 py-1 shadow-md flex items-center space-x-1.5 text-[10px]">
            <button
              onClick={handleResetView}
              className="px-1.5 py-0.5 rounded text-[#64748B] hover:text-[#14233B] hover:bg-[#F4F7FC] font-bold transition-colors"
            >
              Fit Bounds
            </button>
            <span className="text-[#CBD5E1]">|</span>
            <button
              onClick={handleFlyToOrigin}
              className="px-1.5 py-0.5 rounded text-[#13856D] hover:bg-[#13856D]/10 font-bold transition-colors"
            >
              🟢 {activePlan.origin.station_code}
            </button>
            <span className="text-[#CBD5E1]">|</span>
            <button
              onClick={handleFlyToDestination}
              className="px-1.5 py-0.5 rounded text-[#D14343] hover:bg-[#D14343]/10 font-bold transition-colors"
            >
              🏁 {activeStops[activeStops.length - 1]?.station_code || activePlan.destination.station_code}
            </button>
          </div>
        )}
      </div>

      {/* Clicked Station / Hotel Inspector */}
      {(selectedStop || selectedHotel) && (
        <div className="absolute top-16 left-3 z-20 w-72 bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-xl p-3.5 shadow-lg text-xs space-y-2">
          <div className="flex items-start justify-between">
            <div>
              {selectedStop ? (
                <>
                  <div className="flex items-center space-x-1.5">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#1A73E8]/10 text-[#1A73E8]">
                      {selectedStop.station_code}
                    </span>
                    <span className="font-bold text-[#14233B]">{selectedStop.station_name}</span>
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1">
                    {selectedStop.travelled ? "✓ Departed / Travelled" : "Scheduled Stop"} · {selectedStop.distance_km} km
                  </div>
                </>
              ) : selectedHotel ? (
                <>
                  <div className="font-bold text-[#14233B] line-clamp-1">{selectedHotel.name}</div>
                  <div className="text-[11px] text-[#64748B] mt-0.5">
                    {selectedHotel.source_platform} · ★ {selectedHotel.rating}
                  </div>
                </>
              ) : null}
            </div>
            <button
              onClick={() => {
                setSelectedStop(null);
                setSelectedHotel(null);
              }}
              className="text-[#64748B] hover:text-[#14233B]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {selectedStop && (
            <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-[#E2E8F0] text-[11px]">
              <div>
                <span className="text-[#64748B] block">Arr / Dep</span>
                <strong className="text-[#14233B] font-mono">
                  {selectedStop.scheduled_arrival || "Start"} / {selectedStop.scheduled_departure || "End"}
                </strong>
              </div>
              <div>
                <span className="text-[#64748B] block">Platform / Halt</span>
                <strong className="text-[#14233B]">
                  {selectedStop.platform_number ? `PF ${selectedStop.platform_number}` : "TBD"} ({selectedStop.halt_minutes}m)
                </strong>
              </div>
              {onRequestHotelsNear && (
                <button
                  onClick={() => {
                    onRequestHotelsNear(selectedStop.station_name);
                    setSelectedStop(null);
                  }}
                  className="col-span-2 mt-1 w-full py-1.5 rounded-lg bg-[#F4F7FC] hover:bg-[#1A73E8] text-[#1A73E8] hover:text-white font-semibold border border-[#1A73E8]/20 transition-colors"
                >
                  Find Hotels Near {selectedStop.station_code}
                </button>
              )}
            </div>
          )}

          {selectedHotel && (
            <div className="pt-1.5 border-t border-[#E2E8F0] flex items-center justify-between">
              <span className="font-bold text-sm text-[#14233B]">
                ${selectedHotel.price_per_night} <span className="text-[10px] font-normal text-[#64748B]">/ night</span>
              </span>
              <a
                href={selectedHotel.external_booking_url}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded-lg bg-[#1A73E8] text-white font-semibold flex items-center space-x-1"
              >
                <span>Open {selectedHotel.source_platform}</span>
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          )}
        </div>
      )}

      {/* Bottom Floating Live Telemetry & Scrubber */}
      {activePlan && (
        <div className="absolute bottom-3 left-3 right-3 z-20 bg-white/95 backdrop-blur-md border border-[#E2E8F0] rounded-xl p-3 shadow-lg space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center space-x-2 min-w-0">
              <div
                className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 text-white ${
                  activePlan.mode === "ROAD" ? "bg-[#13856D]" : "bg-[#1A73E8]"
                }`}
              >
                {activePlan.mode === "ROAD" ? <Bus className="h-4 w-4" /> : <Train className="h-4 w-4" />}
              </div>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5">
                  <span className="font-bold text-xs text-[#14233B] truncate">{activePlan.label}</span>
                  <span className="px-1.5 py-0.2 rounded text-[9px] font-bold shrink-0 bg-[#16835D]/15 text-[#16835D]">
                    {activePlan.badge}
                  </span>
                </div>
                <p className="text-[11px] text-[#64748B] truncate">
                  {vehicleState.statusLabel}
                  {liveRefreshAt && trackingMode === "live" ? ` · Synced ${liveRefreshAt}` : ""}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-1.5">
              <button
                onClick={() => {
                  setTrackingMode("live");
                  setIsPlaying(false);
                  if (effectiveTelemetry?.status === "RUNNING") {
                    setProgress(effectiveTelemetry.progress_percent || 0);
                  }
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center space-x-1 transition-colors ${
                  trackingMode === "live"
                    ? "bg-[#16835D] text-white"
                    : "bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]"
                }`}
              >
                <Radio className="h-3 w-3" />
                <span>LIVE GPS</span>
              </button>

              <button
                onClick={() => {
                  setTrackingMode("playback");
                  setIsPlaying((p) => (trackingMode === "playback" ? !p : true));
                }}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold flex items-center space-x-1 transition-colors ${
                  trackingMode === "playback"
                    ? "bg-[#1A73E8] text-white"
                    : "bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]"
                }`}
              >
                {trackingMode === "playback" && isPlaying ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                <span>{trackingMode === "playback" && isPlaying ? "PAUSE" : "PREVIEW"}</span>
              </button>

              {trackingMode === "playback" && (
                <button
                  onClick={() => setPlaybackSpeed((s) => (s === 1 ? 10 : s === 10 ? 60 : 1))}
                  className="px-1.5 py-1 rounded-lg bg-[#F4F7FC] border border-[#E2E8F0] text-[10px] font-mono font-bold text-[#14233B]"
                >
                  {playbackSpeed}x
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center space-x-2.5 text-[10px] font-mono text-[#64748B]">
            <span className="font-bold text-[#13856D]">{activePlan.origin.station_code}</span>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={progress}
              onChange={(e) => {
                setTrackingMode("playback");
                setIsPlaying(false);
                setProgress(Number(e.target.value));
              }}
              className="flex-1 accent-[#1A73E8] h-1.5 bg-[#E2E8F0] rounded-lg cursor-pointer"
            />
            <span className="font-bold text-[#1A73E8]">{activePlan.destination.station_code}</span>
            <span className="w-9 text-right font-bold text-[#14233B]">{Math.round(progress)}%</span>
          </div>
        </div>
      )}
    </div>
  );
}
