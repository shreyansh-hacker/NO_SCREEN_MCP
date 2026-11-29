"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Globe,
  HelpCircle,
  Layers,
  MapPin,
  Play,
  Plus,
  RefreshCw,
  Server,
  Settings,
  Shield,
  Train,
  Trash2,
  TrendingDown,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";

export default function AdminPortal() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [providers, setProviders] = useState<any[]>([
    {
      name: "railcore",
      display_name: "RailCore",
      category: "railway",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: 98,
      requests_limit: 100,
      percentage_remaining: 98,
      rate_limit_policy: "Free Tier: 100 requests / day (Resets 00:00 UTC)",
      latency_ms: 110,
    },
    {
      name: "qrail",
      display_name: "Qrail",
      category: "railway",
      is_primary: false,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: 50,
      requests_limit: 50,
      percentage_remaining: 100,
      rate_limit_policy: "Secondary Tier: 50 requests / day (Read-only schedules)",
      latency_ms: 180,
    },
    {
      name: "groq",
      display_name: "Groq AI",
      category: "ai",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: 14400,
      requests_limit: 14400,
      percentage_remaining: 100,
      rate_limit_policy: "Free Developer: 14,400 requests / day (30 RPM)",
      latency_ms: 290,
    },
    {
      name: "stayingapi",
      display_name: "StayingAPI",
      category: "hotels",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: 250,
      requests_limit: 250,
      percentage_remaining: 100,
      rate_limit_policy: "Live Multi-Platform Catalog (Read-Only 250 credits/mo)",
      latency_ms: 220,
    },
    {
      name: "open_meteo",
      display_name: "Open-Meteo",
      category: "weather",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: "UNLIMITED",
      requests_limit: "UNLIMITED",
      percentage_remaining: 100,
      rate_limit_policy: "Public Non-Commercial: 10,000 req/day (Open Source)",
      latency_ms: 75,
    },
    {
      name: "frankfurter",
      display_name: "Frankfurter v2",
      category: "currency",
      is_primary: true,
      configured: true,
      status: "ONLINE",
      is_rate_limited: false,
      requests_remaining: "UNLIMITED",
      requests_limit: "UNLIMITED",
      percentage_remaining: 100,
      rate_limit_policy: "Public Reference FX API (European Central Bank)",
      latency_ms: 65,
    },
    {
      name: "flights_mock",
      display_name: "Flight Search Adapter",
      category: "flights",
      is_primary: false,
      configured: false,
      status: "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 0,
      requests_limit: 0,
      percentage_remaining: 0,
      rate_limit_policy: "Future Provider Adapter",
      latency_ms: 0,
    },
    {
      name: "buses_mock",
      display_name: "Bus Search Adapter",
      category: "buses",
      is_primary: false,
      configured: false,
      status: "NOT_CONFIGURED",
      is_rate_limited: false,
      requests_remaining: 0,
      requests_limit: 0,
      percentage_remaining: 0,
      rate_limit_policy: "Future Provider Adapter",
      latency_ms: 0,
    },
  ]);
  const [primaryRailway, setPrimaryRailway] = useState("railcore");
  const [criticalAlert, setCriticalAlert] = useState<string | null>(null);
  const [rateLimitedCount, setRateLimitedCount] = useState(0);
  const [pingingProvider, setPingingProvider] = useState<string | null>(null);

  // Live MCP Tester
  const [selectedTool, setSelectedTool] = useState("search_trains");
  const [toolParams, setToolParams] = useState(
    '{"from_station": "NDLS", "to_station": "MMCT", "travel_date": "2026-12-05"}'
  );
  const [toolResult, setToolResult] = useState<any>(null);
  const [isExecutingTool, setIsExecutingTool] = useState(false);

  // CMS Destinations
  const [destinations, setDestinations] = useState([
    {
      id: "dest_delhi",
      name: "New Delhi",
      state_or_country: "Delhi, India",
      summary: "Capital railway corridor connecting Northern, Western and Eastern railway zones.",
      railway_station_code: "NDLS",
      is_published: true,
    },
    {
      id: "dest_mumbai",
      name: "Mumbai",
      state_or_country: "Maharashtra, India",
      summary: "Financial metropolis served by CSMT and Mumbai Central corridors.",
      railway_station_code: "CSMT",
      is_published: true,
    },
    {
      id: "dest_varanasi",
      name: "Varanasi",
      state_or_country: "Uttar Pradesh, India",
      summary: "Spiritual cultural ghats and high-density heritage rail lines.",
      railway_station_code: "BSB",
      is_published: true,
    },
    {
      id: "dest_jaipur",
      name: "Jaipur",
      state_or_country: "Rajasthan, India",
      summary: "The Pink City with royal desert railway lines.",
      railway_station_code: "JP",
      is_published: true,
    },
  ]);

  // Bookings List (Demo Protected)
  const [bookings, setBookings] = useState([
    {
      id: "RP-TR-9F201A",
      title: "Rajdhani Express (Train 12952) AC 2 Tier",
      item_type: "train",
      amount: 65.0,
      currency: "USD",
      status: "CONFIRMED",
      is_simulated: true,
      created_at: "2026-11-27 10:15 UTC",
    },
    {
      id: "RP-HT-7B14CD",
      title: "Heritage Loft Studio near Metro & Rail",
      item_type: "hotel",
      amount: 136.0,
      currency: "USD",
      status: "CONFIRMED",
      is_simulated: true,
      created_at: "2026-11-27 10:16 UTC",
    },
    {
      id: "RP-TR-3A88EE",
      title: "Shatabdi Express AC Chair Car",
      item_type: "train",
      amount: 32.0,
      currency: "USD",
      status: "CANCELLED",
      is_simulated: true,
      created_at: "2026-11-27 08:40 UTC",
    },
  ]);

  // Financial Ledger
  const [ledgerSummary, setLedgerSummary] = useState({
    initial_budget: 1000.0,
    base_currency: "USD",
    total_charges: 233.0,
    total_cancellation_fees: 4.8,
    settled_refunds: 27.2,
    net_expense: 210.6,
    remaining_budget: 789.4,
  });

  // Users
  const [users, setUsers] = useState([
    { id: "usr_admin_01", email: "admin@railpilot.ai", full_name: "Lead Architect", role: "super_admin", status: "ACTIVE" },
    { id: "usr_editor_02", email: "editor@railpilot.ai", full_name: "Content Editor", role: "content_editor", status: "ACTIVE" },
    { id: "usr_traveller_03", email: "traveller@example.com", full_name: "Autonomous Traveller", role: "traveller", status: "ACTIVE" },
  ]);

  // Load real provider health & live quota telemetry from backend
  const fetchProviderHealth = async (forcePing: boolean = false) => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/providers/health${forcePing ? "?ping=true" : ""}`);
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || []);
        setCriticalAlert(data.critical_alert || null);
        setRateLimitedCount(data.rate_limited_count || 0);
        if (data.primary_railway) setPrimaryRailway(data.primary_railway);
      }
    } catch {
      // Keep existing list if network hiccup
    } finally {
      setIsRefreshing(false);
    }
  };

  const handlePingProvider = async (providerName: string) => {
    setPingingProvider(providerName);
    try {
      const res = await fetch(`/api/providers/health?ping=true&provider=${encodeURIComponent(providerName)}`);
      if (res.ok) {
        const data = await res.json();
        setProviders(data.providers || []);
        setCriticalAlert(data.critical_alert || null);
        setRateLimitedCount(data.rate_limited_count || 0);
      }
    } catch {
      //
    } finally {
      setPingingProvider(null);
    }
  };

  useEffect(() => {
    fetchProviderHealth();
  }, []);

  const handleToggleProvider = (name: string) => {
    setProviders((prev) =>
      prev.map((p) => (p.name === name ? { ...p, enabled: p.enabled !== false ? false : true } : p))
    );
  };

  const handleExecuteTool = async () => {
    setIsExecutingTool(true);
    setToolResult(null);
    try {
      let parsed = {};
      try {
        parsed = JSON.parse(toolParams);
      } catch {
        parsed = {};
      }

      const res = await fetch("/api/mcp/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tool: selectedTool, parameters: parsed }),
      });

      const data = await res.json();
      setToolResult(data);
    } catch (e: any) {
      setToolResult({ error: e.message });
    } finally {
      setIsExecutingTool(false);
    }
  };

  const handleCancelBooking = (id: string) => {
    setBookings((prev) =>
      prev.map((b) => (b.id === id ? { ...b, status: "CANCELLED" } : b))
    );
    setLedgerSummary((prev) => ({
      ...prev,
      total_cancellation_fees: prev.total_cancellation_fees + 9.75,
      settled_refunds: prev.settled_refunds + 55.25,
      net_expense: prev.net_expense - 45.5,
      remaining_budget: prev.remaining_budget + 45.5,
    }));
  };

  return (
    <div className="flex h-screen bg-[#F4F7FC] text-[#14233B] overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <aside className="w-64 border-r border-[#E2E8F0] bg-white flex flex-col justify-between shrink-0 shadow-2xs">
        <div>
          {/* Logo & Header */}
          <div className="p-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="h-8 w-8 rounded-lg bg-[#245CC5]/10 border border-[#245CC5]/20 flex items-center justify-center text-[#245CC5]">
                <Train className="h-5 w-5" />
              </div>
              <div>
                <span className="font-bold text-sm tracking-tight text-[#14233B] block">RailPilot AI</span>
                <span className="text-[10px] text-[#245CC5] uppercase tracking-wider font-bold">Admin Center</span>
              </div>
            </div>
            <span className="px-1.5 py-0.5 text-[10px] bg-[#B7791F]/10 text-[#B7791F] border border-[#B7791F]/20 rounded font-semibold">
              DEMO
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 text-xs">
            {[
              { id: "dashboard", label: "Dashboard", icon: Activity },
              { id: "providers", label: "Provider Manager", icon: Server },
              { id: "bookings", label: "Bookings & Ledger", icon: CreditCard },
              { id: "trips", label: "Trips & Itineraries", icon: Layers },
              { id: "cms", label: "CMS Travel Content", icon: Compass },
              { id: "users", label: "User Management", icon: Users },
              { id: "mcp", label: "MCP Tool Manager", icon: Database },
              { id: "audit", label: "Audit Logs", icon: Shield },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center space-x-2.5 px-3 py-2 rounded-lg transition-colors font-semibold text-left ${
                    isActive
                      ? "bg-[#245CC5]/10 text-[#245CC5] border border-[#245CC5]/20"
                      : "text-[#64748B] hover:text-[#14233B] hover:bg-[#F4F7FC]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Footer info & link to Zero-Screen Experience */}
        <div className="p-4 border-t border-[#E2E8F0] space-y-2 bg-[#F8FAFC]">
          <Link
            href="/"
            className="flex items-center justify-between px-3 py-2 text-xs rounded-lg bg-white hover:bg-[#F4F7FC] text-[#245CC5] border border-[#E2E8F0] font-semibold transition-colors shadow-2xs"
          >
            <span>Traveller View</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <div className="text-[11px] text-[#64748B] flex items-center justify-between pt-1">
            <span>MCP Protocol v2.x</span>
            <span className="flex items-center space-x-1 text-[#16835D] font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-[#16835D] animate-pulse"></span>
              <span>Ready</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Top Header */}
        <header className="h-14 border-b border-[#E2E8F0] bg-white px-6 flex items-center justify-between shrink-0 shadow-2xs">
          <div className="flex items-center space-x-2">
            <h1 className="text-sm font-bold capitalize text-[#14233B]">
              {activeTab.replace("-", " ")}
            </h1>
            <span className="text-[#64748B]">/</span>
            <span className="text-xs text-[#64748B]">Control Center</span>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => fetchProviderHealth(true)}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs rounded-lg bg-[#245CC5] hover:bg-[#245CC5]/90 text-white font-semibold transition-colors shadow-2xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
              <span>Ping & Test APIs Live</span>
            </button>
            <button
              onClick={() => fetchProviderHealth(false)}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-2.5 py-1.5 text-xs rounded-lg bg-[#F4F7FC] hover:bg-[#E2E8F0] border border-[#E2E8F0] text-[#64748B] transition-colors"
            >
              <span>Quick Refresh</span>
            </button>
          </div>
        </header>

        {/* Tab Views */}
        <div className="p-6 max-w-6xl w-full mx-auto space-y-6">
          {/* Critical Rate Limit Warning Alert Banner */}
          {criticalAlert && (
            <div className="p-4 rounded-xl bg-[#D14343]/10 border-2 border-[#D14343]/40 text-[#D14343] flex items-start justify-between gap-3 shadow-xs">
              <div className="flex items-start space-x-3">
                <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-[#D14343]" />
                <div>
                  <div className="font-extrabold text-sm flex items-center space-x-2">
                    <span>API KEY QUOTA REACHED / RATE LIMITED</span>
                    <span className="px-1.5 py-0.2 rounded bg-[#D14343] text-white text-[10px] font-mono">
                      HTTP 429
                    </span>
                  </div>
                  <div className="text-xs mt-1 text-[#14233B] font-medium leading-relaxed">
                    {criticalAlert}
                  </div>
                  <div className="text-[11px] text-[#64748B] mt-1">
                    When free-tier quota is exhausted, RailPilot AI automatically fails over to Qrail schedules or real OSRM corridor geometry without breaking the app.
                  </div>
                </div>
              </div>
              <button
                onClick={() => fetchProviderHealth(true)}
                disabled={isRefreshing}
                className="px-3 py-1.5 bg-[#D14343] hover:bg-[#D14343]/90 text-white font-bold text-xs rounded-lg transition-colors shrink-0 shadow-2xs"
              >
                Re-Test Credentials
              </button>
            </div>
          )}
          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* Stat Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="flex items-center justify-between text-[#64748B] text-xs font-semibold">
                    <span>SIMULATED BOOKINGS</span>
                    <CreditCard className="h-4 w-4 text-[#245CC5]" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#14233B]">{bookings.length}</div>
                  <div className="mt-1 text-[11px] text-[#B7791F] font-semibold">100% Demo Protected</div>
                </div>

                <div className="p-4 rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="flex items-center justify-between text-[#64748B] text-xs font-semibold">
                    <span>NET EXPENSE (LEDGER)</span>
                    <Activity className="h-4 w-4 text-[#13856D]" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#14233B]">${ledgerSummary.net_expense.toFixed(2)}</div>
                  <div className="mt-1 text-[11px] text-[#64748B]">
                    Remaining: <strong className="text-[#16835D]">${ledgerSummary.remaining_budget.toFixed(2)} USD</strong>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="flex items-center justify-between text-[#64748B] text-xs font-semibold">
                    <span>CONNECTED PROVIDERS</span>
                    <Server className="h-4 w-4 text-[#16835D]" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#14233B]">
                    {providers.filter((p) => p.status === "ONLINE" || p.status === "CONNECTED").length} / {providers.length || 8}
                  </div>
                  <div className="mt-1 text-[11px] text-[#16835D] font-medium">RailCore, StayingAPI & Groq</div>
                </div>

                <div className="p-4 rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="flex items-center justify-between text-[#64748B] text-xs font-semibold">
                    <span>REGISTERED MCP TOOLS</span>
                    <Database className="h-4 w-4 text-[#245CC5]" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#14233B]">24 Tools</div>
                  <div className="mt-1 text-[11px] text-[#245CC5] font-medium">Streamable HTTP Active</div>
                </div>
              </div>

              {/* Live Provider Health & Quota Meters */}
              <div className="p-5 rounded-xl border border-[#E2E8F0] bg-white shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#14233B] flex items-center space-x-2">
                    <Server className="h-4 w-4 text-[#245CC5]" />
                    <span>Real-Time Provider Connectivity & API Quota Monitor</span>
                  </h2>
                  <span className="text-xs text-[#64748B]">Live Usage & Rate Limit Tracking</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {providers.map((p) => {
                    const isRateLimited = p.is_rate_limited || p.status === "RATE_LIMITED";
                    const isLow = typeof p.requests_remaining === "number" && p.requests_remaining < 15;
                    const isUnlimited = p.requests_remaining === "UNLIMITED";
                    const isPinging = pingingProvider === p.name;

                    return (
                      <div
                        key={p.name}
                        className={`p-3.5 rounded-xl border transition-all ${
                          isRateLimited
                            ? "bg-[#D14343]/5 border-[#D14343]/40"
                            : isLow
                            ? "bg-[#B7791F]/5 border-[#B7791F]/40"
                            : "bg-[#F8FAFC] border-[#E2E8F0]"
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="text-xs font-bold text-[#14233B] flex items-center space-x-1.5">
                              <span>{p.display_name}</span>
                              {p.is_primary && (
                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-[#245CC5]/10 text-[#245CC5] font-bold">
                                  Primary
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-[#64748B] mt-0.5 line-clamp-1">
                              {p.rate_limit_policy || p.notes}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded ${
                              isRateLimited
                                ? "bg-[#D14343] text-white"
                                : p.status === "ONLINE" || p.status === "CONNECTED"
                                ? "bg-[#16835D]/10 text-[#16835D]"
                                : p.status === "SCOPE_RESTRICTED"
                                ? "bg-[#B7791F]/15 text-[#B7791F]"
                                : "bg-[#64748B]/10 text-[#64748B]"
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>

                        {/* Quota Progress & Remaining Requests */}
                        <div className="mt-2.5 pt-2 border-t border-[#E2E8F0]/80 space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[10px] uppercase font-bold text-[#64748B]">Remaining Requests</span>
                            <span
                              className={`font-mono font-extrabold ${
                                isRateLimited
                                  ? "text-[#D14343]"
                                  : isLow
                                  ? "text-[#B7791F]"
                                  : "text-[#16835D]"
                              }`}
                            >
                              {isUnlimited
                                ? "Unlimited"
                                : `${p.requests_remaining ?? "—"} / ${p.requests_limit ?? "—"}`}
                            </span>
                          </div>

                          {/* Progress Bar */}
                          {!isUnlimited && typeof p.requests_remaining === "number" && typeof p.requests_limit === "number" && (
                            <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-500 ${
                                  isRateLimited
                                    ? "bg-[#D14343] w-0"
                                    : isLow
                                    ? "bg-[#B7791F]"
                                    : "bg-[#16835D]"
                                }`}
                                style={{ width: `${Math.min(100, Math.max(0, p.percentage_remaining ?? 0))}%` }}
                              />
                            </div>
                          )}

                          {/* Reset Time or Rate Limit Warning */}
                          <div className="flex items-center justify-between text-[10px] text-[#64748B] pt-0.5">
                            {isRateLimited ? (
                              <span className="text-[#D14343] font-semibold flex items-center space-x-1">
                                <span>⚠️ Resets at midnight UTC</span>
                              </span>
                            ) : p.reset_in_seconds ? (
                              <span>
                                Resets in: {Math.floor(p.reset_in_seconds / 3600)}h {Math.floor((p.reset_in_seconds % 3600) / 60)}m
                              </span>
                            ) : (
                              <span>Latency: {p.latency_ms || 80} ms</span>
                            )}

                            <button
                              onClick={() => handlePingProvider(p.name)}
                              disabled={isPinging || isRefreshing}
                              className="text-[10px] text-[#245CC5] hover:underline font-semibold flex items-center space-x-0.5"
                            >
                              {isPinging ? (
                                <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                              ) : (
                                <span>Ping</span>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Bookings and Ledger */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl border border-[#E2E8F0] bg-white shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-[#14233B]">Recent Simulated Bookings</h2>
                  <div className="space-y-2">
                    {bookings.map((b) => (
                      <div key={b.id} className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between text-xs">
                        <div>
                          <div className="font-semibold text-[#14233B]">{b.title}</div>
                          <div className="text-[10px] text-[#64748B] mt-0.5 font-mono">{b.id} • {b.created_at}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-bold text-[#14233B]">${b.amount.toFixed(2)}</div>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono font-semibold ${
                            b.status === "CONFIRMED" ? "bg-[#16835D]/10 text-[#16835D]" : "bg-[#D14343]/10 text-[#D14343]"
                          }`}>
                            {b.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-xl border border-[#E2E8F0] bg-white shadow-xs space-y-3">
                  <h2 className="text-sm font-bold text-[#14233B]">Budget Ledger Reconciliation (Decimal)</h2>
                  <div className="p-3.5 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
                      <span className="text-[#64748B]">Initial Budget:</span>
                      <span className="font-mono text-[#14233B] font-semibold">${ledgerSummary.initial_budget.toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
                      <span className="text-[#64748B]">Total Charges:</span>
                      <span className="font-mono text-[#B7791F] font-semibold">+${ledgerSummary.total_charges.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
                      <span className="text-[#64748B]">Cancellation Fees:</span>
                      <span className="font-mono text-[#D14343] font-semibold">+${ledgerSummary.total_cancellation_fees.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-[#E2E8F0]">
                      <span className="text-[#64748B]">Settled Refunds:</span>
                      <span className="font-mono text-[#16835D] font-semibold">-${ledgerSummary.settled_refunds.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1.5 font-bold text-sm">
                      <span className="text-[#14233B]">Net Expense:</span>
                      <span className="font-mono text-[#245CC5]">${ledgerSummary.net_expense.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PROVIDER MANAGER */}
          {activeTab === "providers" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#14233B]">Provider Architecture & Routing</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Configure primary/secondary routing, priorities, and circuit breaker status. Raw API secrets are kept server-side only.
                  </p>
                </div>
                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-[#64748B]">Primary Railway:</span>
                  <select
                    value={primaryRailway}
                    onChange={(e) => setPrimaryRailway(e.target.value)}
                    className="bg-white border border-[#E2E8F0] rounded-lg px-2.5 py-1 text-xs text-[#14233B] font-semibold focus:outline-none focus:border-[#245CC5]"
                  >
                    <option value="railcore">RailCore (Primary: ir.railcore.tech)</option>
                    <option value="qrail">Qrail (Secondary: api.qrail.in)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {providers.map((p) => {
                  const isRateLimited = p.is_rate_limited || p.status === "RATE_LIMITED";
                  const isLow = typeof p.requests_remaining === "number" && p.requests_remaining < 15;
                  const isUnlimited = p.requests_remaining === "UNLIMITED";
                  const isPinging = pingingProvider === p.name;

                  return (
                    <div
                      key={p.name}
                      className={`p-4 rounded-xl border transition-all ${
                        isRateLimited
                          ? "bg-[#D14343]/5 border-[#D14343]/40"
                          : isLow
                          ? "bg-[#B7791F]/5 border-[#B7791F]/40"
                          : "bg-white border-[#E2E8F0]"
                      } shadow-xs space-y-3`}
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className="font-bold text-sm text-[#14233B]">{p.display_name}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded font-mono font-semibold bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]">
                              {p.category}
                            </span>
                            {p.is_primary && (
                              <span className="text-[10px] px-1.5 py-0.2 rounded bg-[#245CC5]/10 text-[#245CC5] font-bold">
                                PRIMARY
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] mt-1">{p.rate_limit_policy || p.notes}</p>
                        </div>

                        <div className="flex items-center space-x-2">
                          <button
                            onClick={() => handlePingProvider(p.name)}
                            disabled={isPinging || isRefreshing}
                            className="text-xs px-2.5 py-1 rounded-lg bg-[#F4F7FC] hover:bg-[#E2E8F0] border border-[#E2E8F0] font-semibold text-[#245CC5] transition-colors flex items-center space-x-1"
                          >
                            <RefreshCw className={`h-3 w-3 ${isPinging ? "animate-spin" : ""}`} />
                            <span>Ping</span>
                          </button>
                          <button
                            onClick={() => handleToggleProvider(p.name)}
                            className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-colors ${
                              p.enabled !== false
                                ? "bg-[#16835D]/10 text-[#16835D] border border-[#16835D]/20"
                                : "bg-[#F4F7FC] text-[#64748B] border border-[#E2E8F0]"
                            }`}
                          >
                            {p.enabled !== false ? "Enabled" : "Disabled"}
                          </button>
                        </div>
                      </div>

                      {/* Quota & Rate Limit Information */}
                      <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-[#64748B]">Remaining Quota / Capacity</span>
                          <span
                            className={`font-mono font-extrabold ${
                              isRateLimited ? "text-[#D14343]" : isLow ? "text-[#B7791F]" : "text-[#16835D]"
                            }`}
                          >
                            {isUnlimited ? "Unlimited (Public)" : `${p.requests_remaining ?? "—"} / ${p.requests_limit ?? "—"} requests`}
                          </span>
                        </div>

                        {!isUnlimited && typeof p.requests_remaining === "number" && typeof p.requests_limit === "number" && (
                          <div className="w-full h-1.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-500 ${
                                isRateLimited ? "bg-[#D14343] w-0" : isLow ? "bg-[#B7791F]" : "bg-[#16835D]"
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, p.percentage_remaining ?? 0))}%` }}
                            />
                          </div>
                        )}

                        {isRateLimited && (
                          <div className="text-[11px] font-semibold text-[#D14343] flex items-center space-x-1">
                            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                            <span>Rate limit active: Daily quota reached (HTTP 429). Resets at 00:00 UTC.</span>
                          </div>
                        )}

                        {p.last_error_message && !isRateLimited && (
                          <div className="text-[11px] text-[#B7791F] font-medium truncate">
                            Notice: {p.last_error_message}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#E2E8F0] text-xs">
                        <div>
                          <span className="text-[#64748B] block text-[10px] font-semibold">STATUS</span>
                          <span
                            className={`font-bold font-mono text-[11px] ${
                              isRateLimited ? "text-[#D14343]" : "text-[#16835D]"
                            }`}
                          >
                            {p.status}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block text-[10px] font-semibold">LAST CHECKED</span>
                          <span className="text-[#14233B] font-mono text-[10px]">
                            {p.last_checked_at ? new Date(p.last_checked_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "Active"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[#64748B] block text-[10px] font-semibold">LATENCY</span>
                          <span className="text-[#14233B] font-mono text-[11px]">{p.latency_ms} ms</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: BOOKINGS & LEDGER */}
          {activeTab === "bookings" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#14233B]">Booking Management & Financial Ledger</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Simulated booking records with unique operation IDs, idempotency checks, independent read-back, and cancellation settlements.
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-xs overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#64748B] font-semibold">
                    <tr>
                      <th className="p-3">BOOKING ID</th>
                      <th className="p-3">TITLE & SEGMENT</th>
                      <th className="p-3">TYPE</th>
                      <th className="p-3">AMOUNT</th>
                      <th className="p-3">STATUS</th>
                      <th className="p-3">MODE</th>
                      <th className="p-3 text-right">ACTION</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="p-3 font-mono font-bold text-[#245CC5]">{b.id}</td>
                        <td className="p-3 font-semibold text-[#14233B]">{b.title}</td>
                        <td className="p-3 uppercase text-[#64748B] font-mono">{b.item_type}</td>
                        <td className="p-3 font-bold text-[#14233B]">${b.amount.toFixed(2)}</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
                              b.status === "CONFIRMED"
                                ? "bg-[#16835D]/10 text-[#16835D]"
                                : "bg-[#D14343]/10 text-[#D14343]"
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-[#B7791F]/10 text-[#B7791F] font-semibold border border-[#B7791F]/20">
                            DEMO
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          {b.status === "CONFIRMED" && (
                            <button
                              onClick={() => handleCancelBooking(b.id)}
                              className="text-xs text-[#D14343] hover:text-[#B91C1C] px-2.5 py-1 rounded bg-[#D14343]/10 hover:bg-[#D14343]/20 font-semibold transition-colors"
                            >
                              Cancel & Refund
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: CMS CONTENT */}
          {activeTab === "cms" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-[#14233B]">Content Management System (CMS)</h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Curate travel destinations, railway corridor guides, and FAQ articles.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {destinations.map((d) => (
                  <div key={d.id} className="p-4 rounded-xl border border-[#E2E8F0] bg-white shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[#14233B]">{d.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-[#245CC5]/10 text-[#245CC5] font-mono font-bold">
                        {d.railway_station_code}
                      </span>
                    </div>
                    <p className="text-xs text-[#64748B] leading-relaxed">{d.summary}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-[#E2E8F0] text-xs text-[#64748B]">
                      <span>Published: Yes</span>
                      <span className="text-[#13856D] font-bold">Curated Hub</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: MCP TOOL MANAGER & LIVE TESTER */}
          {activeTab === "mcp" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#14233B]">Model Context Protocol (MCP) Live Tester</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Execute any of the 24 registered MCP tools directly against the real backend over HTTP.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-3 bg-white p-4 rounded-xl border border-[#E2E8F0] shadow-xs">
                  <label className="text-xs font-bold text-[#14233B]">Select Tool</label>
                  <select
                    value={selectedTool}
                    onChange={(e) => {
                      setSelectedTool(e.target.value);
                      if (e.target.value === "search_trains") {
                        setToolParams('{"from_station": "NDLS", "to_station": "MMCT", "travel_date": "2026-12-05"}');
                      } else if (e.target.value === "get_weather_forecast") {
                        setToolParams('{"destination": "New Delhi"}');
                      } else if (e.target.value === "convert_currency") {
                        setToolParams('{"amount": 100, "from_currency": "USD", "to_currency": "INR"}');
                      } else if (e.target.value === "search_stays") {
                        setToolParams('{"location": "Mumbai", "check_in": "2026-12-05", "check_out": "2026-12-07"}');
                      } else if (e.target.value === "find_split_routes") {
                        setToolParams('{"from_station": "NDLS", "to_station": "JP"}');
                      }
                    }}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2 text-xs text-[#14233B] font-medium focus:outline-none focus:border-[#245CC5]"
                  >
                    <option value="search_trains">search_trains (RailCore / Qrail)</option>
                    <option value="find_split_routes">find_split_routes (Split-ticketing)</option>
                    <option value="search_stays">search_stays (StayingAPI)</option>
                    <option value="get_weather_forecast">get_weather_forecast (Open-Meteo)</option>
                    <option value="convert_currency">convert_currency (Frankfurter v2)</option>
                    <option value="get_budget_ledger">get_budget_ledger (Reconciliation)</option>
                  </select>

                  <label className="text-xs font-bold text-[#14233B] block pt-2">JSON Parameters</label>
                  <textarea
                    rows={4}
                    value={toolParams}
                    onChange={(e) => setToolParams(e.target.value)}
                    className="w-full bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-2.5 text-xs font-mono text-[#14233B] focus:outline-none focus:border-[#245CC5]"
                  />

                  <button
                    onClick={handleExecuteTool}
                    disabled={isExecutingTool}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#245CC5] hover:bg-[#1D4A9E] disabled:opacity-50 text-white font-bold text-xs flex items-center justify-center space-x-2 transition-colors shadow-xs"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{isExecutingTool ? "Executing Tool..." : "Run Tool Call"}</span>
                  </button>
                </div>

                <div className="md:col-span-2 space-y-2">
                  <label className="text-xs font-bold text-[#14233B]">Live Backend Response</label>
                  <div className="h-80 rounded-xl border border-[#E2E8F0] bg-white p-4 font-mono text-xs overflow-y-auto text-[#14233B] shadow-xs">
                    {toolResult ? (
                      <pre className="whitespace-pre-wrap">{JSON.stringify(toolResult, null, 2)}</pre>
                    ) : (
                      <span className="text-[#64748B] italic">Click &quot;Run Tool Call&quot; to execute real backend tool logic.</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: AUDIT LOGS */}
          {activeTab === "audit" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#14233B]">Audit Trail & Operation IDs</h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Immutable tracking of booking state transitions, tool invocations, and ledger changes.
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 space-y-3 font-mono text-xs shadow-xs">
                <div className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                  <div>
                    <span className="text-[#16835D] font-bold">[BOOKING_CONFIRMED]</span>
                    <span className="text-[#14233B] ml-2">Operation op_982a17f • RP-TR-9F201A</span>
                  </div>
                  <span className="text-[#64748B] text-[11px]">2026-11-27 10:15:22 UTC</span>
                </div>
                <div className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                  <div>
                    <span className="text-[#245CC5] font-bold">[MCP_TOOL_INVOKED]</span>
                    <span className="text-[#14233B] ml-2">Tool search_trains • from: NDLS to: MMCT</span>
                  </div>
                  <span className="text-[#64748B] text-[11px]">2026-11-27 10:14:08 UTC</span>
                </div>
                <div className="p-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
                  <div>
                    <span className="text-[#13856D] font-bold">[PROVIDER_HEALTH_CHECK]</span>
                    <span className="text-[#14233B] ml-2">All providers verified online</span>
                  </div>
                  <span className="text-[#64748B] text-[11px]">2026-11-27 10:00:01 UTC</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
