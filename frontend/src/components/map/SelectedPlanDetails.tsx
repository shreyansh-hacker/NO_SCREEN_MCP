"use client";

import React, { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Compass,
  MapPin,
  Navigation,
  Radio,
  Train,
  Bus,
  Wind,
} from "lucide-react";
import type { JourneyPlan } from "@/lib/providers/planner";

interface SelectedPlanDetailsProps {
  plan: JourneyPlan;
  onFocusStop: (coords: [number, number]) => void;
  onAskAI: (prompt: string) => void;
}

export default function SelectedPlanDetails({
  plan,
  onFocusStop,
  onAskAI,
}: SelectedPlanDetailsProps) {
  const [showAllStops, setShowAllStops] = useState(true);
  const firstLeg = plan.legs[0];
  const lastLeg = plan.legs[plan.legs.length - 1];
  const telemetry = firstLeg?.live_telemetry;
  const allStops = plan.legs.flatMap((l) => l.stops);

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] shadow-xs overflow-hidden text-xs">
      {/* Header Banner */}
      <div className="px-4 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center space-x-2">
          <div
            className={`h-7 w-7 rounded-lg flex items-center justify-center text-white ${
              plan.mode === "ROAD" ? "bg-[#13856D]" : "bg-[#1A73E8]"
            }`}
          >
            {plan.mode === "ROAD" ? <Bus className="h-4 w-4" /> : <Train className="h-4 w-4" />}
          </div>
          <div>
            <div className="font-bold text-sm text-[#14233B]">{plan.label}</div>
            <div className="text-[11px] text-[#64748B]">
              {plan.journey_date} · {plan.distance_km} km · {plan.total_duration_text}
            </div>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#16835D]/10 text-[#16835D] border border-[#16835D]/20">
          {plan.badge}
        </span>
      </div>

      {/* Departure & Arrival Summary */}
      <div className="p-4 space-y-3">
        <div className="grid grid-cols-3 items-center gap-2 bg-[#F4F7FC] rounded-xl p-3 border border-[#E2E8F0]">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold block">
              Departure
            </span>
            <div className="text-lg font-extrabold text-[#14233B] font-mono">{plan.departure_time}</div>
            <div className="font-semibold text-[#13856D] truncate">
              {plan.origin.station_name} ({plan.origin.station_code})
            </div>
            {firstLeg?.stops?.[0]?.platform_number && (
              <span className="text-[10px] text-[#64748B]">Platform {firstLeg.stops[0].platform_number}</span>
            )}
          </div>

          <div className="flex flex-col items-center text-center">
            <span className="text-[11px] font-bold text-[#14233B] flex items-center space-x-1">
              <Clock className="h-3 w-3 text-[#245CC5]" />
              <span>{plan.total_duration_text}</span>
            </span>
            <div className="w-full h-0.5 bg-[#CBD5E1] my-1.5 relative">
              <div className="w-2 h-2 rounded-full bg-[#13856D] absolute -top-[3px] left-0" />
              <div className="w-2 h-2 rounded-full bg-[#1A73E8] absolute -top-[3px] right-0" />
            </div>
            <span className="text-[10px] text-[#64748B]">
              {allStops.length} stops · {plan.distance_km} km
            </span>
          </div>

          <div className="text-right">
            <span className="text-[10px] uppercase tracking-wider text-[#64748B] font-semibold block">
              Arrival
            </span>
            <div className="text-lg font-extrabold text-[#14233B] font-mono">{plan.arrival_time}</div>
            <div className="font-semibold text-[#1A73E8] truncate">
              {plan.destination.station_name} ({plan.destination.station_code})
            </div>
            {lastLeg?.stops?.[lastLeg.stops.length - 1]?.platform_number && (
              <span className="text-[10px] text-[#64748B]">
                Platform {lastLeg.stops[lastLeg.stops.length - 1].platform_number}
              </span>
            )}
          </div>
        </div>

        {/* Classes & Weather Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {firstLeg?.available_classes && firstLeg.available_classes.length > 0 && (
            <div className="flex items-center space-x-1">
              <span className="text-[10px] text-[#64748B] font-semibold mr-1">Classes:</span>
              {firstLeg.available_classes.map((cls) => (
                <span
                  key={cls}
                  className="px-1.5 py-0.5 rounded bg-[#F4F7FC] border border-[#E2E8F0] font-mono text-[10px] font-bold text-[#14233B]"
                >
                  {cls}
                </span>
              ))}
            </div>
          )}

          {plan.weather_destination && (
            <div className="flex items-center space-x-1.5 text-[11px] text-[#64748B]">
              <Wind className="h-3.5 w-3.5 text-[#13856D]" />
              <span>
                {plan.destination.city}: <strong className="text-[#14233B]">{plan.weather_destination.current.temperature_c}°C</strong> ({plan.weather_destination.current.condition})
              </span>
            </div>
          )}
        </div>

        {/* Live Telemetry Status */}
        {telemetry && (
          <div className="p-2.5 rounded-xl bg-[#16835D]/5 border border-[#16835D]/20 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Radio className="h-3.5 w-3.5 text-[#16835D]" />
              <div>
                <div className="font-bold text-[#14233B]">{telemetry.status_text}</div>
                <div className="text-[10px] text-[#64748B]">
                  Current: {telemetry.current_station_name} ({telemetry.current_station_code}) · Speed:{" "}
                  {telemetry.speed_kmph} km/h ·{" "}
                  {telemetry.delay_minutes > 0 ? `+${telemetry.delay_minutes}m delay` : "On Time"}
                </div>
              </div>
            </div>
            <span className="font-mono font-bold text-[#16835D]">{telemetry.progress_percent}%</span>
          </div>
        )}

        {/* Stop-by-Stop Interactive Timetable */}
        <div className="border-t border-[#E2E8F0] pt-2.5">
          <button
            onClick={() => setShowAllStops((s) => !s)}
            className="w-full flex items-center justify-between font-bold text-[#14233B] py-1"
          >
            <span className="flex items-center space-x-1.5">
              <Navigation className="h-3.5 w-3.5 text-[#1A73E8]" />
              <span>Full Route & Stop-by-Stop Timings ({allStops.length})</span>
            </span>
            {showAllStops ? <ChevronUp className="h-4 w-4 text-[#64748B]" /> : <ChevronDown className="h-4 w-4 text-[#64748B]" />}
          </button>

          {showAllStops && (
            <div className="mt-2 max-h-52 overflow-y-auto space-y-1 pr-1">
              {allStops.map((stop, idx) => (
                <button
                  key={`${stop.station_code}-${idx}`}
                  onClick={() => onFocusStop([stop.longitude, stop.latitude])}
                  className="w-full text-left flex items-center justify-between p-2 rounded-lg hover:bg-[#F4F7FC] border border-transparent hover:border-[#E2E8F0] transition-all"
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        stop.travelled
                          ? "bg-[#16835D]"
                          : idx === 0
                          ? "bg-[#13856D]"
                          : idx === allStops.length - 1
                          ? "bg-[#1A73E8]"
                          : "border-2 border-[#1A73E8] bg-white"
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-[#14233B] truncate flex items-center space-x-1">
                        <span>{stop.station_name}</span>
                        <span className="font-mono text-[10px] text-[#64748B]">({stop.station_code})</span>
                        {stop.travelled && <CheckCircle2 className="h-3 w-3 text-[#16835D]" />}
                      </div>
                      <div className="text-[10px] text-[#64748B]">
                        {stop.distance_km} km
                        {stop.platform_number ? ` · PF ${stop.platform_number}` : ""}
                        {stop.halt_minutes > 0 ? ` · Halt ${stop.halt_minutes}m` : ""}
                      </div>
                    </div>
                  </div>

                  <div className="text-right font-mono text-[11px] shrink-0 ml-2">
                    <div className="font-bold text-[#14233B]">
                      {stop.scheduled_departure || stop.scheduled_arrival || "—"}
                    </div>
                    {stop.delay_minutes > 0 && (
                      <div className="text-[9px] text-[#D14343]">+{stop.delay_minutes}m</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#E2E8F0]">
          <button
            onClick={() => onAskAI(`Find hotels near ${plan.destination.city} railway station`)}
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#F4F7FC] hover:bg-[#E2E8F0] text-[#14233B] font-semibold flex items-center justify-center space-x-1 transition-colors"
          >
            <Compass className="h-3.5 w-3.5 text-[#13856D]" />
            <span>Hotels at {plan.destination.station_code}</span>
          </button>
          <button
            onClick={() =>
              onAskAI(
                `Explain details, timing, and weather for ${plan.label} from ${plan.origin.station_code} to ${plan.destination.station_code}`
              )
            }
            className="flex-1 py-1.5 px-2.5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white font-semibold flex items-center justify-center space-x-1 transition-colors"
          >
            <span>Ask AI About Plan</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
