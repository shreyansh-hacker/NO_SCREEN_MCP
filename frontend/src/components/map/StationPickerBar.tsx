"use client";

import React, { useState, useEffect, useRef } from "react";
import { ArrowLeftRight, Calendar, MapPin, Navigation, Search, Loader2 } from "lucide-react";

interface StationOption {
  station_code: string;
  station_name: string;
  display_name: string;
  city: string;
  state: string;
}

interface StationPickerBarProps {
  originValue: string;
  destValue: string;
  travelDate: string;
  isLoading: boolean;
  onPlanRoute: (origin: string, destination: string, date: string) => void;
}

export default function StationPickerBar({
  originValue,
  destValue,
  travelDate,
  isLoading,
  onPlanRoute,
}: StationPickerBarProps) {
  const [origin, setOrigin] = useState(originValue);
  const [dest, setDest] = useState(destValue);
  const [date, setDate] = useState(travelDate);
  const [originResults, setOriginResults] = useState<StationOption[]>([]);
  const [destResults, setDestResults] = useState<StationOption[]>([]);
  const [activeDropdown, setActiveDropdown] = useState<"origin" | "dest" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setOrigin(originValue);
  }, [originValue]);

  useEffect(() => {
    setDest(destValue);
  }, [destValue]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const fetchSuggestions = async (query: string, target: "origin" | "dest") => {
    if (!query.trim()) {
      if (target === "origin") setOriginResults([]);
      else setDestResults([]);
      return;
    }
    try {
      const res = await fetch(`/api/stations/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        if (target === "origin") setOriginResults(data.results || []);
        else setDestResults(data.results || []);
      }
    } catch {
      // Ignore autocomplete network errors
    }
  };

  const handleSwap = () => {
    const prevO = origin;
    setOrigin(dest);
    setDest(prevO);
    if (dest.trim() && prevO.trim()) {
      onPlanRoute(dest, prevO, date);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveDropdown(null);
    if (!origin.trim() || !dest.trim()) return;
    onPlanRoute(origin, dest, date);
  };

  return (
    <div ref={containerRef} className="bg-white border border-[#E2E8F0] rounded-xl p-2.5 shadow-xs">
      <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
        {/* Origin Input */}
        <div className="relative flex-1 min-w-[140px]">
          <div className="flex items-center space-x-1.5 bg-[#F4F7FC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 focus-within:border-[#245CC5]">
            <MapPin className="h-3.5 w-3.5 text-[#13856D] shrink-0" />
            <input
              type="text"
              value={origin}
              onFocus={() => {
                setActiveDropdown("origin");
                fetchSuggestions(origin, "origin");
              }}
              onChange={(e) => {
                setOrigin(e.target.value);
                setActiveDropdown("origin");
                fetchSuggestions(e.target.value, "origin");
              }}
              placeholder="From (e.g. Kishangarh, NDLS)"
              className="w-full bg-transparent text-xs font-medium text-[#14233B] placeholder-[#64748B] focus:outline-none"
            />
          </div>
          {activeDropdown === "origin" && originResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg z-50 max-h-52 overflow-y-auto">
              {originResults.map((st) => (
                <button
                  type="button"
                  key={st.station_code}
                  onClick={() => {
                    setOrigin(st.station_code);
                    setActiveDropdown(null);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[#F4F7FC] flex items-center justify-between text-xs border-b border-[#E2E8F0]/50 last:border-none"
                >
                  <div>
                    <div className="font-semibold text-[#14233B]">{st.station_name}</div>
                    <div className="text-[10px] text-[#64748B]">{st.city}{st.state ? `, ${st.state}` : ""}</div>
                  </div>
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#245CC5]/10 text-[#245CC5]">
                    {st.station_code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Swap Button */}
        <button
          type="button"
          onClick={handleSwap}
          title="Swap Origin and Destination"
          className="p-1.5 rounded-lg bg-[#F4F7FC] hover:bg-[#E2E8F0] border border-[#E2E8F0] text-[#64748B] hover:text-[#245CC5] transition-colors shrink-0"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
        </button>

        {/* Destination Input */}
        <div className="relative flex-1 min-w-[140px]">
          <div className="flex items-center space-x-1.5 bg-[#F4F7FC] border border-[#E2E8F0] rounded-lg px-2.5 py-1.5 focus-within:border-[#245CC5]">
            <Navigation className="h-3.5 w-3.5 text-[#245CC5] shrink-0" />
            <input
              type="text"
              value={dest}
              onFocus={() => {
                setActiveDropdown("dest");
                fetchSuggestions(dest, "dest");
              }}
              onChange={(e) => {
                setDest(e.target.value);
                setActiveDropdown("dest");
                fetchSuggestions(e.target.value, "dest");
              }}
              placeholder="To (e.g. Ajmer, MMCT)"
              className="w-full bg-transparent text-xs font-medium text-[#14233B] placeholder-[#64748B] focus:outline-none"
            />
          </div>
          {activeDropdown === "dest" && destResults.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-[#E2E8F0] rounded-xl shadow-lg z-50 max-h-52 overflow-y-auto">
              {destResults.map((st) => (
                <button
                  type="button"
                  key={st.station_code}
                  onClick={() => {
                    setDest(st.station_code);
                    setActiveDropdown(null);
                  }}
                  className="w-full text-left px-3 py-2 hover:bg-[#F4F7FC] flex items-center justify-between text-xs border-b border-[#E2E8F0]/50 last:border-none"
                >
                  <div>
                    <div className="font-semibold text-[#14233B]">{st.station_name}</div>
                    <div className="text-[10px] text-[#64748B]">{st.city}{st.state ? `, ${st.state}` : ""}</div>
                  </div>
                  <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#245CC5]/10 text-[#245CC5]">
                    {st.station_code}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Date Input */}
        <div className="flex items-center space-x-1.5 bg-[#F4F7FC] border border-[#E2E8F0] rounded-lg px-2 py-1.5">
          <Calendar className="h-3.5 w-3.5 text-[#64748B] shrink-0" />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="bg-transparent text-xs font-medium text-[#14233B] focus:outline-none"
          />
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading || !origin.trim() || !dest.trim()}
          className="px-3.5 py-1.5 rounded-lg bg-[#245CC5] hover:bg-[#1D4A9E] disabled:opacity-50 text-white text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-2xs shrink-0"
        >
          {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
          <span>Map Routes</span>
        </button>
      </form>
    </div>
  );
}
