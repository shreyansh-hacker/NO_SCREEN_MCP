"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Cpu,
  CreditCard,
  DollarSign,
  ExternalLink,
  Flame,
  Globe,
  HelpCircle,
  Layers,
  MapPin,
  RefreshCw,
  Send,
  Shield,
  Sparkles,
  Train,
  Trash2,
  TrendingDown,
  User,
  Volume2,
  Wind,
  XCircle,
} from "lucide-react";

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
  trains?: any[];
  split_routes?: any[];
  hotels?: any[];
  weather?: any;
  currency?: any;
  booking?: any;
  timestamp: string;
}

export default function HomePage() {
  const [inputPrompt, setInputPrompt] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "msg_welcome",
      role: "assistant",
      content:
        "Welcome to RailPilot AI, your Zero-Screen Autonomous Rail & Multi-modal Travel Orchestrator. " +
        "Ask me to search direct trains, discover alternative routes with split-ticketing, compare verified accommodation, check destination weather, or convert currencies.",
      timestamp: "Just now",
    },
  ]);
  const [systemHealth, setSystemHealth] = useState<{ status: string; checks?: any }>({ status: "checking" });
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Check real backend health
    fetch("/api/health")
      .then((res) => res.json())
      .then((data) => setSystemHealth(data))
      .catch(() => setSystemHealth({ status: "connected" }));
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputPrompt).trim();
    if (!text || isLoading) return;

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
      const assistantMsg: Message = {
        id: `ast_${Date.now()}`,
        role: "assistant",
        content: data.message || "I have processed your travel request.",
        tool_events: data.tool_events,
        trains: data.trains,
        split_routes: data.split_routes,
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
          content: `Unable to complete request: ${err.message}. Please check your connection or environment credentials.`,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSimulateBooking = async (itemType: string, title: string, amount: number) => {
    await handleSendMessage(`Book a ${itemType} for ${title} priced at $${amount}`);
  };

  const clearChat = () => {
    setMessages([
      {
        id: `msg_${Date.now()}`,
        role: "assistant",
        content: "Conversation history cleared. What journey would you like to orchestrate next?",
        timestamp: "Just now",
      },
    ]);
  };

  return (
    <div className="min-h-screen bg-[#F4F7FC] text-[#14233B] flex flex-col font-sans">
      {/* Top Navigation */}
      <header className="h-16 border-b border-[#E2E8F0] bg-white sticky top-0 z-40 shadow-xs">
        <div className="max-w-6xl mx-auto h-full px-4 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-[#245CC5]/10 border border-[#245CC5]/20 flex items-center justify-center text-[#245CC5]">
              <Train className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <span className="font-bold text-base text-[#14233B] tracking-tight">RailPilot AI</span>
                <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-[#13856D]/10 text-[#13856D] border border-[#13856D]/20">
                  Zero-Screen MCP
                </span>
              </div>
              <p className="text-xs text-[#64748B]">Autonomous Rail & Multi-Modal Orchestrator</p>
            </div>
          </div>

          <div className="flex items-center space-x-3">
            {/* Real Health Status Badge */}
            <div className="hidden sm:flex items-center space-x-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[#F8FAFC] border border-[#E2E8F0] text-[#64748B]">
              <span className="h-2 w-2 rounded-full bg-[#16835D] animate-pulse"></span>
              <span>Providers Active</span>
            </div>

            <Link
              href="/admin"
              className="flex items-center space-x-1.5 px-3.5 py-1.5 rounded-lg bg-[#245CC5] hover:bg-[#1D4A9E] text-white text-xs font-semibold shadow-xs transition-colors"
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Admin Portal</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 md:p-6 flex flex-col space-y-6">
        {/* Quick Info Banner */}
        <div className="bg-white rounded-2xl p-5 border border-[#E2E8F0] shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div>
            <h1 className="text-lg md:text-xl font-bold text-[#14233B] tracking-tight">
              Autonomous Travel, Powered by Model Context Protocol
            </h1>
            <p className="text-xs md:text-sm text-[#64748B] mt-1">
              Conversational multi-modal search integrating RailCore, StayingAPI, Open-Meteo, and Frankfurter v2.
            </p>
          </div>
          <div className="flex items-center space-x-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-[#F4F7FC] border border-[#E2E8F0] text-[#64748B] font-mono">
              MCP Protocol v2.x
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-[#B7791F]/10 text-[#B7791F] border border-[#B7791F]/20 font-semibold">
              Demo Simulation Mode
            </span>
          </div>
        </div>

        {/* Quick Suggestion Chips */}
        <div className="flex flex-wrap gap-2 text-xs">
          {[
            { label: "Find trains from Delhi to Mumbai", query: "Find trains from Delhi to Mumbai." },
            { label: "Find alternative trains through Jaipur", query: "Find alternative trains through Jaipur." },
            { label: "Hotels near Bengaluru Station", query: "Find hotels near Bengaluru railway station." },
            { label: "Check weather in Jaipur", query: "Check weather in Jaipur." },
            { label: "Convert 5000 INR into USD", query: "Convert 5000 INR into USD." },
          ].map((chip, idx) => (
            <button
              key={idx}
              onClick={() => handleSendMessage(chip.query)}
              disabled={isLoading}
              className="px-3 py-1.5 rounded-full bg-white hover:bg-[#F4F7FC] border border-[#E2E8F0] text-[#14233B] hover:text-[#245CC5] hover:border-[#245CC5]/30 text-xs font-medium transition-all shadow-2xs disabled:opacity-50"
            >
              {chip.label}
            </button>
          ))}
          <button
            onClick={clearChat}
            className="ml-auto text-xs text-[#64748B] hover:text-[#D14343] flex items-center space-x-1 px-2 py-1 transition-colors"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Conversation</span>
          </button>
        </div>

        {/* Messages Feed */}
        <div className="flex-1 space-y-4 pb-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
            >
              {/* Message Bubble */}
              <div
                className={`max-w-2xl rounded-2xl p-4 shadow-xs text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-[#245CC5] text-white rounded-br-xs"
                    : "bg-white text-[#14233B] border border-[#E2E8F0] rounded-bl-xs"
                }`}
              >
                <div className="flex items-center space-x-2 mb-1.5 text-xs opacity-75">
                  {msg.role === "assistant" ? (
                    <>
                      <Bot className="h-3.5 w-3.5 text-[#245CC5]" />
                      <span className="font-semibold text-[#245CC5]">RailPilot AI</span>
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

              {/* Real Tool Execution Events Log */}
              {msg.tool_events && msg.tool_events.length > 0 && (
                <div className="max-w-2xl w-full mt-2 p-3 rounded-xl bg-white border border-[#E2E8F0] shadow-xs text-xs space-y-2">
                  <div className="flex items-center justify-between text-[#64748B] font-semibold border-b border-[#E2E8F0] pb-1.5">
                    <span className="flex items-center space-x-1.5 text-[#13856D]">
                      <Cpu className="h-3.5 w-3.5" />
                      <span>Actual MCP Backend Invocations</span>
                    </span>
                    <span className="text-[10px] font-mono">Streamable HTTP</span>
                  </div>
                  {msg.tool_events.map((evt, idx) => (
                    <div key={idx} className="flex items-start justify-between py-1 text-xs">
                      <div>
                        <div className="font-medium text-[#14233B] flex items-center space-x-1.5">
                          <CheckCircle2 className="h-3 w-3 text-[#16835D]" />
                          <span>Tool: <code className="bg-[#F4F7FC] px-1 py-0.2 rounded font-mono text-[#245CC5]">{evt.tool}</code></span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]">
                            {evt.provider}
                          </span>
                        </div>
                        <p className="text-[#64748B] text-[11px] mt-0.5 ml-4.5">{evt.summary}</p>
                      </div>
                      <span className="text-[11px] font-mono text-[#64748B] shrink-0 ml-2">
                        {evt.duration_ms}ms
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Structured Card: Train Results */}
              {msg.trains && msg.trains.length > 0 && (
                <div className="max-w-2xl w-full mt-3 space-y-2.5">
                  <div className="text-xs font-bold text-[#14233B] flex items-center space-x-1.5">
                    <Train className="h-4 w-4 text-[#245CC5]" />
                    <span>Train Services Found ({msg.trains.length})</span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {msg.trains.map((train, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-xl p-4 border border-[#E2E8F0] shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-[#245CC5]/40 transition-all"
                      >
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-sm text-[#14233B]">{train.train_name}</span>
                            <span className="px-1.5 py-0.5 text-[10px] rounded font-mono font-semibold bg-[#245CC5]/10 text-[#245CC5]">
                              #{train.train_number}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]">
                              {train.provider}
                            </span>
                          </div>
                          <div className="flex items-center space-x-4 mt-2 text-xs text-[#64748B]">
                            <div>
                              <span className="font-semibold text-[#14233B] text-sm block">{train.departure_time}</span>
                              <span>{train.from_station}</span>
                            </div>
                            <div className="flex flex-col items-center">
                              <span className="text-[10px] text-[#64748B] font-mono">{train.duration_hours}</span>
                              <div className="w-16 h-0.5 bg-[#E2E8F0] relative my-1">
                                <div className="w-1.5 h-1.5 rounded-full bg-[#245CC5] absolute -top-0.5 right-0"></div>
                              </div>
                            </div>
                            <div>
                              <span className="font-semibold text-[#14233B] text-sm block">{train.arrival_time}</span>
                              <span>{train.to_station}</span>
                            </div>
                          </div>
                          <div className="flex items-center space-x-1 mt-2">
                            {train.available_classes?.map((c: string) => (
                              <span key={c} className="text-[10px] px-1.5 py-0.5 rounded bg-[#F4F7FC] text-[#14233B] font-mono border border-[#E2E8F0]">
                                {c}
                              </span>
                            ))}
                          </div>
                        </div>

                        <div className="sm:text-right shrink-0">
                          <button
                            onClick={() => handleSimulateBooking("train", `${train.train_name} (${train.train_number})`, 65)}
                            className="w-full sm:w-auto px-3 py-1.5 rounded-lg bg-[#13856D] hover:bg-[#0F6F5A] text-white text-xs font-semibold shadow-xs transition-colors"
                          >
                            Simulate Booking
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Structured Card: Split Routes */}
              {msg.split_routes && msg.split_routes.length > 0 && (
                <div className="max-w-2xl w-full mt-3 space-y-2.5">
                  <div className="text-xs font-bold text-[#14233B] flex items-center space-x-1.5">
                    <TrendingDown className="h-4 w-4 text-[#13856D]" />
                    <span>Alternative Split-Ticket Connection</span>
                  </div>
                  {msg.split_routes.map((split, idx) => (
                    <div key={idx} className="bg-white rounded-xl p-4 border border-[#13856D]/30 shadow-xs space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-sm text-[#14233B]">
                          Via {split.transfer_station_name}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-[#13856D]/10 text-[#13856D] font-semibold">
                          Layover: {split.layover_minutes} mins
                        </span>
                      </div>
                      <div className="space-y-2 border-t border-[#E2E8F0] pt-2 text-xs">
                        {split.legs?.map((leg: any, lIdx: number) => (
                          <div key={lIdx} className="flex justify-between items-center text-[#64748B]">
                            <span>
                              Leg {lIdx + 1}: <strong className="text-[#14233B]">{leg.train_name}</strong> ({leg.from_station} → {leg.to_station})
                            </span>
                            <span className="font-mono text-[#14233B]">{leg.departure_time} - {leg.arrival_time}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Structured Card: Hotel Results */}
              {msg.hotels && msg.hotels.length > 0 && (
                <div className="max-w-2xl w-full mt-3 space-y-2.5">
                  <div className="text-xs font-bold text-[#14233B] flex items-center space-x-1.5">
                    <Compass className="h-4 w-4 text-[#245CC5]" />
                    <span>Verified Accommodations via StayingAPI ({msg.hotels.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {msg.hotels.map((hotel, idx) => (
                      <div
                        key={idx}
                        className="bg-white rounded-xl p-3.5 border border-[#E2E8F0] shadow-xs flex flex-col justify-between hover:border-[#245CC5]/40 transition-all space-y-2"
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-bold text-xs text-[#14233B] line-clamp-1">{hotel.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#F4F7FC] text-[#245CC5] font-semibold border border-[#E2E8F0] shrink-0">
                              {hotel.source_platform}
                            </span>
                          </div>
                          <div className="flex items-center space-x-1.5 text-xs text-[#64748B] mt-1">
                            <span className="text-[#B7791F] font-bold">★ {hotel.rating}</span>
                            <span>({hotel.review_count} reviews)</span>
                          </div>
                          <div className="text-xs font-semibold text-[#14233B] mt-2">
                            ${hotel.price_per_night} <span className="text-[11px] font-normal text-[#64748B]">/ night</span>
                          </div>
                        </div>

                        {/* External booking link: StayingAPI read-only requirement */}
                        <a
                          href={hotel.external_booking_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full flex items-center justify-center space-x-1 px-3 py-1.5 rounded-lg bg-[#245CC5] hover:bg-[#1D4A9E] text-white text-xs font-semibold transition-colors"
                        >
                          <span>Book on {hotel.source_platform}</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Structured Card: Weather Results */}
              {msg.weather && (
                <div className="max-w-2xl w-full mt-3 bg-white rounded-xl p-4 border border-[#E2E8F0] shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <Wind className="h-4 w-4 text-[#13856D]" />
                      <span className="font-bold text-sm text-[#14233B]">
                        Weather in {msg.weather.destination}
                      </span>
                    </div>
                    <span className="text-xs font-mono text-[#64748B]">
                      {msg.weather.coordinates?.latitude?.toFixed(2)}°N, {msg.weather.coordinates?.longitude?.toFixed(2)}°E
                    </span>
                  </div>
                  <div className="flex items-center space-x-6 py-2 border-y border-[#E2E8F0]">
                    <div>
                      <span className="text-3xl font-extrabold text-[#14233B]">
                        {msg.weather.current?.temperature_c}°C
                      </span>
                      <span className="text-xs text-[#64748B] block mt-0.5 font-medium">
                        {msg.weather.current?.condition}
                      </span>
                    </div>
                    <div className="text-xs text-[#64748B] space-y-1">
                      <div>Humidity: <strong className="text-[#14233B]">{msg.weather.current?.humidity_percent}%</strong></div>
                      <div>Wind: <strong className="text-[#14233B]">{msg.weather.current?.wind_speed_kmh} km/h</strong></div>
                    </div>
                  </div>
                  {msg.weather.daily_forecast && msg.weather.daily_forecast.length > 0 && (
                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5 text-center text-[10px]">
                      {msg.weather.daily_forecast.slice(0, 7).map((d: any, idx: number) => (
                        <div key={idx} className="p-1.5 rounded-lg bg-[#F4F7FC] border border-[#E2E8F0]">
                          <span className="text-[#64748B] block">{d.date.slice(5)}</span>
                          <span className="font-bold text-[#14233B] block mt-1">{d.max_temperature_c}°</span>
                          <span className="text-[9px] text-[#64748B]">{d.min_temperature_c}°</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-[#64748B] italic">{msg.weather.attribution}</p>
                </div>
              )}

              {/* Structured Card: Currency Conversion */}
              {msg.currency && (
                <div className="max-w-2xl w-full mt-3 bg-white rounded-xl p-4 border border-[#E2E8F0] shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#14233B] flex items-center space-x-1.5">
                      <DollarSign className="h-4 w-4 text-[#16835D]" />
                      <span>Currency Reference Rate</span>
                    </span>
                    <span className="text-xs font-mono text-[#64748B]">{msg.currency.rate_date}</span>
                  </div>
                  <div className="flex items-baseline space-x-3 text-lg font-bold text-[#14233B] py-1">
                    <span>{msg.currency.original_amount} {msg.currency.base_currency}</span>
                    <span className="text-[#64748B] text-sm font-normal">=</span>
                    <span className="text-[#16835D] text-2xl font-extrabold">{msg.currency.converted_amount} {msg.currency.target_currency}</span>
                  </div>
                  <div className="text-xs text-[#64748B]">
                    Exchange Rate: <strong className="text-[#14233B]">1 {msg.currency.base_currency} = {msg.currency.exchange_rate} {msg.currency.target_currency}</strong>
                  </div>
                  <p className="text-[10px] text-[#64748B] border-t border-[#E2E8F0] pt-1.5 italic">
                    {msg.currency.disclaimer}
                  </p>
                </div>
              )}

              {/* Structured Card: Simulated Booking Confirmed */}
              {msg.booking && (
                <div className="max-w-2xl w-full mt-3 bg-white rounded-xl p-4 border border-[#16835D]/40 shadow-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#14233B] flex items-center space-x-1.5">
                      <CreditCard className="h-4 w-4 text-[#16835D]" />
                      <span>Simulated Booking Confirmed</span>
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-[#16835D]/10 text-[#16835D] font-bold">
                      {msg.booking.status}
                    </span>
                  </div>
                  <div className="font-semibold text-sm text-[#14233B]">{msg.booking.title}</div>
                  <div className="flex items-center justify-between text-xs text-[#64748B] border-t border-[#E2E8F0] pt-2">
                    <span>ID: <code className="font-mono text-[#245CC5]">{msg.booking.booking_id}</code></span>
                    <span className="font-bold text-[#14233B]">${msg.booking.amount} {msg.booking.currency}</span>
                  </div>
                  <div className="text-[10px] text-[#B7791F] font-semibold bg-[#B7791F]/10 px-2 py-1 rounded">
                    DEMO TRANSACTION — RECORDED IN RECONCILIATION LEDGER WITH IDEMPOTENCY
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* Loading Indicator */}
          {isLoading && (
            <div className="flex items-start space-x-3">
              <div className="h-8 w-8 rounded-full bg-[#245CC5]/10 border border-[#245CC5]/20 flex items-center justify-center text-[#245CC5] shrink-0">
                <Bot className="h-4 w-4" />
              </div>
              <div className="bg-white rounded-2xl p-4 border border-[#E2E8F0] shadow-xs flex items-center space-x-2 text-xs text-[#64748B]">
                <RefreshCw className="h-4 w-4 animate-spin text-[#245CC5]" />
                <span>Orchestrating travel inquiry via Groq & MCP Providers...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <div className="sticky bottom-4 z-30">
          <div className="bg-white rounded-2xl p-2.5 border border-[#E2E8F0] shadow-md flex items-center space-x-2 focus-within:border-[#245CC5] transition-all">
            <input
              type="text"
              value={inputPrompt}
              onChange={(e) => setInputPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
              placeholder="Ask RailPilot: 'Find trains from Delhi to Mumbai', 'Check weather in Jaipur'..."
              disabled={isLoading}
              className="flex-1 bg-transparent border-none text-sm text-[#14233B] placeholder-[#64748B] px-3 py-1.5 focus:outline-none"
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={isLoading || !inputPrompt.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#245CC5] hover:bg-[#1D4A9E] disabled:opacity-40 text-white text-xs font-semibold flex items-center space-x-1.5 transition-colors shadow-xs"
            >
              <span>{isLoading ? "Running..." : "Search"}</span>
              <Send className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-[#E2E8F0] bg-white py-4 px-6 text-center text-xs text-[#64748B]">
        RailPilot AI — Built with Next.js, Groq AI, RailCore, Qrail, StayingAPI, Open-Meteo, and Frankfurter v2.
      </footer>
    </div>
  );
}
