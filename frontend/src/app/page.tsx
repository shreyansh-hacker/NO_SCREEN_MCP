"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  CreditCard,
  DollarSign,
  ExternalLink,
  Globe,
  ListChecks,
  Map as MapIcon,
  MessageSquare,
  RefreshCw,
  Send,
  Shield,
  Train,
  Bus,
  Trash2,
  User,
  Wind,
} from "lucide-react";
import StationPickerBar from "@/components/map/StationPickerBar";
import SelectedPlanDetails from "@/components/map/SelectedPlanDetails";
import type { JourneyPlan, MultiModalPlanResult } from "@/lib/providers/planner";
import type { TrainLiveTelemetry } from "@/lib/providers/railway";

const MapViewport3D = dynamic(() => import("@/components/map/MapViewport3D"), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full min-h-[480px] rounded-2xl border border-[#E2E8F0] bg-white flex flex-col items-center justify-center text-[#64748B] space-y-2">
      <RefreshCw className="h-6 w-6 animate-spin text-[#1A73E8]" />
      <span className="text-xs font-medium">Loading Interactive Map...</span>
    </div>
  ),
});

interface ToolEvent {
  step: number;
  tool: string;
  provider: string;
  duration_ms: number;
  status: "SUCCESS" | "FAILED";
  input: any;
  summary: string;
}

interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  tool_events?: ToolEvent[];
  hotels?: any[];
  weather?: any;
  currency?: any;
  booking?: any;
  timestamp: string;
}

export default function HomePage() {
  const [inputPrompt, setInputPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isPlanningMap, setIsPlanningMap] = useState(false);
  const [mobileTab, setMobileTab] = useState<"chat" | "map">("chat");
  const [leftTab, setLeftTab] = useState<"details" | "chat">("details");

  const [originQuery, setOriginQuery] = useState("KSG");
  const [destQuery, setDestQuery] = useState("NDLS");
  const [travelDate, setTravelDate] = useState("");

  const [plans, setPlans] = useState<JourneyPlan[]>([]);
  const [activePlanId, setActivePlanId] = useState<string>("");
  const [railNotice, setRailNotice] = useState<string | null>(null);
  const [standaloneTelemetry, setStandaloneTelemetry] = useState<TrainLiveTelemetry | null>(null);
  const [focusStopCoords, setFocusStopCoords] = useState<[number, number] | null>(null);

  const [messages, setMessages] = useState<Message[]>([
    {
      id: "msg_welcome",
      role: "assistant",
      content:
        "Welcome to RailPilot AI Live Mission Control. Search any two stations above or ask me in English/Hinglish (e.g., 'Kishangarh se Ajmer jana hai', 'Delhi to Mumbai via Jaipur') to compare live RailCore trains, timings, stop-by-stop schedules, and highway corridors on the map.",
      timestamp: "Just now",
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  const activePlan = useMemo(
    () => plans.find((p) => p.plan_id === activePlanId) || plans[0] || null,
    [plans, activePlanId]
  );

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    setTravelDate(today);
    handleDirectRoutePlan("KSG", "NDLS", today);
  }, []);

  useEffect(() => {
    if (leftTab === "chat") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoading, leftTab]);

  const handleDirectRoutePlan = async (origin: string, destination: string, date: string) => {
    setIsPlanningMap(true);
    setOriginQuery(origin);
    setDestQuery(destination);
    setTravelDate(date);
    try {
      const res = await fetch("/api/routes/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin, destination, date }),
      });
      if (res.ok) {
        const data: MultiModalPlanResult = await res.json();
        if (data.plans && data.plans.length > 0) {
          setPlans(data.plans);
          setActivePlanId(data.active_plan_id || data.plans[0].plan_id);
          setOriginQuery(data.origin.station_code);
          setDestQuery(data.destination.station_code);
          setRailNotice(data.rail_notice || null);
          setLeftTab("details");
        }
      }
    } catch {
      // Ignore transient error
    } finally {
      setIsPlanningMap(false);
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputPrompt).trim();
    if (!text || isLoading) return;

    setLeftTab("chat");

    const userMsg: Message = {
      id: `usr_${Date.now()}`,
      role: "user",
      content: text,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputPrompt("");
    setIsLoading(true);

    try {
      const history = messages.map((m) => ({ role: m.role, content: m.content }));
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });

      if (!res.ok) {
        throw new Error(`API responded with status ${res.status}`);
      }

      const data = await res.json();

      if (data.journey_plans?.plans?.length > 0) {
        setPlans(data.journey_plans.plans);
        setActivePlanId(data.journey_plans.active_plan_id || data.journey_plans.plans[0].plan_id);
        setOriginQuery(data.journey_plans.origin.station_code);
        setDestQuery(data.journey_plans.destination.station_code);
      }
      if (data.live_telemetry) {
        setStandaloneTelemetry(data.live_telemetry);
      }

      const assistantMsg: Message = {
        id: `ast_${Date.now()}`,
        role: "assistant",
        content: data.message || "Processed your travel request.",
        tool_events: data.tool_events,
        hotels: data.hotels,
        weather: data.weather,
        currency: data.currency,
        booking: data.booking,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, assistantMsg]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          role: "assistant",
          content: `Unable to complete request: ${err.message}.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: `msg_${Date.now()}`,
        role: "assistant",
        content: "Conversation cleared. Ask for any route or select a station above!",
        timestamp: "Just now",
      },
    ]);
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#14233B] flex flex-col font-sans">
      {/* Top Navigation */}
      <header className="h-14 border-b border-[#E2E8F0] bg-white sticky top-0 z-40 shadow-2xs">
        <div className="max-w-[1600px] mx-auto h-full px-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-9 w-9 rounded-xl bg-[#1A73E8]/10 border border-[#1A73E8]/20 flex items-center justify-center text-[#1A73E8]">
              <Train className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-sm md:text-base text-[#14233B] tracking-tight">RailPilot AI</span>
                <span className="px-2 py-0.5 text-[10px] font-semibold rounded-full bg-[#13856D]/10 text-[#13856D] border border-[#13856D]/20">
                  Live Map MCP
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-[#64748B]">
                Autonomous Rail & Multi-Modal Travel Orchestrator
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2.5">
            {/* Mobile View Toggle */}
            <div className="flex lg:hidden bg-[#F4F7FC] p-0.5 rounded-lg border border-[#E2E8F0]">
              <button
                onClick={() => setMobileTab("chat")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center space-x-1 ${
                  mobileTab === "chat" ? "bg-white text-[#1A73E8] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>Plans & Chat</span>
              </button>
              <button
                onClick={() => setMobileTab("map")}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold flex items-center space-x-1 ${
                  mobileTab === "map" ? "bg-white text-[#1A73E8] shadow-2xs" : "text-[#64748B]"
                }`}
              >
                <MapIcon className="h-3.5 w-3.5" />
                <span>Map</span>
              </button>
            </div>

            <div className="hidden md:flex items-center space-x-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B]">
              <span className="h-2 w-2 rounded-full bg-[#16835D] animate-pulse"></span>
              <span>RailCore Live</span>
            </div>

            <Link
              href="/admin"
              className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-semibold shadow-2xs transition-colors"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Admin</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Split-Screen Container */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-3 md:p-4 flex flex-col space-y-3">
        <StationPickerBar
          originValue={originQuery}
          destValue={destQuery}
          travelDate={travelDate}
          isLoading={isPlanningMap}
          onPlanRoute={handleDirectRoutePlan}
        />

        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Plan Switcher + Plan Details / AI Chat */}
          <section
            className={`lg:col-span-5 flex flex-col space-y-3 lg:h-[calc(100vh-146px)] ${
              mobileTab === "chat" ? "flex" : "hidden lg:flex"
            }`}
          >
            {/* Interactive Plan Switcher Cards */}
            {plans.length > 0 && (
              <div className="bg-white rounded-2xl p-3 border border-[#E2E8F0] shadow-xs space-y-2 shrink-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#14233B] flex items-center space-x-1.5">
                    <Globe className="h-3.5 w-3.5 text-[#1A73E8]" />
                    <span>Available Plans ({plans.length})</span>
                  </span>
                  <span className="text-[10px] text-[#64748B]">Click a plan to inspect & map</span>
                </div>

                {railNotice && (
                  <div className="px-2.5 py-1.5 rounded-lg bg-[#B7791F]/10 border border-[#B7791F]/25 text-[11px] text-[#8B5A12] font-medium">
                    {railNotice}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-0.5">
                  {plans.map((plan) => {
                    const isActive = plan.plan_id === activePlanId;
                    return (
                      <button
                        key={plan.plan_id}
                        onClick={() => {
                          setActivePlanId(plan.plan_id);
                          setLeftTab("details");
                        }}
                        className={`text-left p-2.5 rounded-xl border transition-all ${
                          isActive
                            ? "bg-[#1A73E8]/5 border-[#1A73E8] ring-1 ring-[#1A73E8]/30 shadow-2xs"
                            : "bg-[#F8FAFC] hover:bg-white border-[#E2E8F0]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[11px] text-[#14233B] line-clamp-1 flex items-center space-x-1">
                            {plan.mode === "ROAD" ? (
                              <Bus className="h-3 w-3 text-[#13856D] shrink-0" />
                            ) : (
                              <Train className="h-3 w-3 text-[#1A73E8] shrink-0" />
                            )}
                            <span className="truncate">{plan.label}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1.5 text-[11px]">
                          <span className="font-mono font-bold text-[#14233B]">
                            {plan.departure_time} → {plan.arrival_time}
                          </span>
                          <span className="font-semibold text-[#13856D] flex items-center space-x-0.5">
                            <Clock className="h-3 w-3" />
                            <span>{plan.total_duration_text}</span>
                          </span>
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#16835D]/15 text-[#16835D]">
                            {plan.badge}
                          </span>
                          <span className="text-[10px] font-mono text-[#64748B]">{plan.distance_km} km</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Left Pane Mode Switcher: Plan Details vs AI Chat */}
            <div className="flex items-center justify-between bg-white rounded-xl p-1 border border-[#E2E8F0] shrink-0">
              <button
                onClick={() => setLeftTab("details")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors ${
                  leftTab === "details" ? "bg-[#1A73E8] text-white" : "text-[#64748B] hover:text-[#14233B]"
                }`}
              >
                <ListChecks className="h-3.5 w-3.5" />
                <span>Selected Plan Details</span>
              </button>
              <button
                onClick={() => setLeftTab("chat")}
                className={`flex-1 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors ${
                  leftTab === "chat" ? "bg-[#1A73E8] text-white" : "text-[#64748B] hover:text-[#14233B]"
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>AI Assistant ({messages.length})</span>
              </button>
            </div>

            {/* Scrollable Body: Either Selected Plan Details OR Chat Feed */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {leftTab === "details" && activePlan ? (
                <SelectedPlanDetails
                  plan={activePlan}
                  onFocusStop={(coords) => {
                    setFocusStopCoords(coords);
                    setMobileTab("map");
                  }}
                  onAskAI={(prompt) => handleSendMessage(prompt)}
                />
              ) : (
                <>
                  {/* Quick Suggestion Chips */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {[
                      { label: "Kishangarh → Ajmer", query: "Kishangarh se Ajmer jana hai" },
                      { label: "Delhi → Mumbai via Jaipur", query: "Delhi to Mumbai via Jaipur" },
                      { label: "Road route to Jaipur", query: "Delhi se Jaipur road route dikhao" },
                      { label: "5000 INR → USD", query: "Convert 5000 INR into USD" },
                    ].map((chip, idx) => (
                      <button
                        key={idx}
                        onClick={() => handleSendMessage(chip.query)}
                        disabled={isLoading}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-[#F4F7FC] border border-[#E2E8F0] text-[#14233B] hover:text-[#1A73E8] font-medium transition-colors disabled:opacity-50"
                      >
                        {chip.label}
                      </button>
                    ))}
                    <button
                      onClick={clearChat}
                      className="ml-auto text-[#64748B] hover:text-[#D14343] flex items-center space-x-1 px-1.5 py-1"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>Clear</span>
                    </button>
                  </div>

                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                    >
                      <div
                        className={`max-w-[92%] rounded-2xl p-3.5 shadow-2xs text-xs md:text-sm leading-relaxed ${
                          msg.role === "user"
                            ? "bg-[#1A73E8] text-white rounded-br-xs"
                            : "bg-white text-[#14233B] border border-[#E2E8F0] rounded-bl-xs"
                        }`}
                      >
                        <div className="flex items-center space-x-1.5 mb-1 text-[11px] opacity-75">
                          {msg.role === "assistant" ? (
                            <>
                              <Bot className="h-3.5 w-3.5 text-[#1A73E8]" />
                              <span className="font-semibold text-[#1A73E8]">RailPilot AI</span>
                            </>
                          ) : (
                            <>
                              <User className="h-3.5 w-3.5 text-white/80" />
                              <span className="font-semibold">You</span>
                            </>
                          )}
                          <span>•</span>
                          <span>{msg.timestamp}</span>
                        </div>
                        <div className="whitespace-pre-wrap">{msg.content}</div>
                      </div>

                      {msg.tool_events && msg.tool_events.length > 0 && (
                        <div className="w-full mt-1.5 p-2.5 rounded-xl bg-white border border-[#E2E8F0] text-[11px] space-y-1.5">
                          <div className="flex items-center justify-between text-[#13856D] font-semibold">
                            <span className="flex items-center space-x-1">
                              <Cpu className="h-3 w-3" />
                              <span>MCP Backend Tools</span>
                            </span>
                            <span className="font-mono text-[10px] text-[#64748B]">LIVE</span>
                          </div>
                          {msg.tool_events.map((evt, idx) => (
                            <div key={idx} className="flex items-start justify-between border-t border-[#E2E8F0]/60 pt-1">
                              <div>
                                <div className="font-medium text-[#14233B] flex items-center space-x-1">
                                  <CheckCircle2 className="h-3 w-3 text-[#16835D]" />
                                  <code className="font-mono text-[#1A73E8]">{evt.tool}</code>
                                  <span className="text-[9px] px-1 rounded bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]">
                                    {evt.provider}
                                  </span>
                                </div>
                                <p className="text-[#64748B] text-[10px] ml-4">{evt.summary}</p>
                              </div>
                              <span className="font-mono text-[10px] text-[#64748B]">{evt.duration_ms}ms</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.hotels && msg.hotels.length > 0 && (
                        <div className="w-full mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {msg.hotels.slice(0, 4).map((hotel, idx) => (
                            <div key={idx} className="bg-white rounded-xl p-3 border border-[#E2E8F0] space-y-1.5 text-xs">
                              <div className="flex justify-between items-start gap-1">
                                <span className="font-bold text-[#14233B] line-clamp-1">{hotel.name}</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-[#F4F7FC] text-[#1A73E8] font-semibold shrink-0">
                                  {hotel.source_platform}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#64748B]">
                                <span className="text-[#B7791F] font-bold">★ {hotel.rating}</span> · ${hotel.price_per_night}/nt
                              </div>
                              <a
                                href={hotel.external_booking_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full flex items-center justify-center space-x-1 px-2 py-1 rounded-lg bg-[#1A73E8] text-white text-[11px] font-semibold"
                              >
                                <span>Book on {hotel.source_platform}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.weather && (
                        <div className="w-full mt-2 bg-white rounded-xl p-3 border border-[#E2E8F0] text-xs flex items-center justify-between">
                          <div className="flex items-center space-x-2">
                            <Wind className="h-4 w-4 text-[#13856D]" />
                            <div>
                              <span className="font-bold text-[#14233B]">{msg.weather.destination}</span>
                              <span className="text-[#64748B] block text-[11px]">{msg.weather.current?.condition}</span>
                            </div>
                          </div>
                          <span className="text-lg font-extrabold text-[#14233B]">
                            {msg.weather.current?.temperature_c}°C
                          </span>
                        </div>
                      )}

                      {msg.currency && (
                        <div className="w-full mt-2 bg-white rounded-xl p-3 border border-[#E2E8F0] text-xs space-y-1">
                          <div className="flex justify-between font-bold text-[#14233B]">
                            <span className="flex items-center space-x-1">
                              <DollarSign className="h-3.5 w-3.5 text-[#16835D]" />
                              <span>
                                {msg.currency.original_amount} {msg.currency.base_currency} = {msg.currency.converted_amount}{" "}
                                {msg.currency.target_currency}
                              </span>
                            </span>
                            <span className="font-mono text-[10px] text-[#64748B]">{msg.currency.rate_date}</span>
                          </div>
                          <p className="text-[10px] text-[#64748B] italic">{msg.currency.disclaimer}</p>
                        </div>
                      )}

                      {msg.booking && (
                        <div className="w-full mt-2 bg-white rounded-xl p-3 border border-[#16835D]/40 text-xs space-y-1">
                          <div className="flex justify-between font-bold text-[#14233B]">
                            <span className="flex items-center space-x-1">
                              <CreditCard className="h-3.5 w-3.5 text-[#16835D]" />
                              <span>{msg.booking.title}</span>
                            </span>
                            <span className="text-[#16835D]">{msg.booking.status}</span>
                          </div>
                          <div className="text-[10px] text-[#B7791F] font-semibold bg-[#B7791F]/10 px-2 py-0.5 rounded">
                            SIMULATED TRANSACTION · {msg.booking.booking_id}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}

                  {isLoading && (
                    <div className="flex items-center space-x-2 text-xs text-[#64748B] bg-white rounded-xl p-3 border border-[#E2E8F0]">
                      <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#1A73E8]" />
                      <span>Fetching live RailCore schedules & plotting map...</span>
                    </div>
                  )}

                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Always-Visible Chat Input Bar */}
            <div className="bg-white rounded-xl p-2 border border-[#E2E8F0] shadow-sm flex items-center space-x-2 focus-within:border-[#1A73E8] shrink-0">
              <input
                type="text"
                value={inputPrompt}
                onChange={(e) => setInputPrompt(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                placeholder="Ask: 'Kishangarh se Ajmer jana hai', 'Train timings batao'..."
                disabled={isLoading}
                className="flex-1 bg-transparent text-xs md:text-sm text-[#14233B] placeholder-[#64748B] px-2 py-1 focus:outline-none"
              />
              <button
                onClick={() => handleSendMessage()}
                disabled={isLoading || !inputPrompt.trim()}
                className="px-3.5 py-2 rounded-lg bg-[#1A73E8] hover:bg-[#1557B0] disabled:opacity-40 text-white text-xs font-semibold flex items-center space-x-1 transition-colors"
              >
                <span>Send</span>
                <Send className="h-3.5 w-3.5" />
              </button>
            </div>
          </section>

          {/* RIGHT PANE: Google-Maps-Grade Interactive Map */}
          <section
            className={`lg:col-span-7 h-[520px] lg:h-[calc(100vh-146px)] ${
              mobileTab === "map" ? "block" : "hidden lg:block"
            }`}
          >
            <MapViewport3D
              plans={plans}
              activePlanId={activePlanId}
              onSelectPlan={(pid) => {
                setActivePlanId(pid);
                setLeftTab("details");
              }}
              standaloneTelemetry={standaloneTelemetry}
              focusStopCoords={focusStopCoords}
              onRequestHotelsNear={(city) => {
                setMobileTab("chat");
                handleSendMessage(`Find hotels near ${city} railway station`);
              }}
            />
          </section>
        </div>
      </main>
    </div>
  );
}
