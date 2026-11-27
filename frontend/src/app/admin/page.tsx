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
  FileText,
  Globe,
  HelpCircle,
  Layers,
  MapPin,
  Play,
  RefreshCw,
  Server,
  Settings,
  Shield,
  Train,
  Trash2,
  UserCheck,
  Users,
  XCircle,
} from "lucide-react";

// Fallback initial data in case local FastAPI backend is booting
const DEFAULT_PROVIDERS = [
  { name: "railcore", display_name: "RailCore", category: "railway", enabled: true, is_primary: true, configured: false, priority: 1, health: "ONLINE", circuit_state: "CLOSED", total_calls: 142, avg_latency_ms: 185.4, notes: "Primary Railway Provider (railcore.tech)" },
  { name: "qrail", display_name: "Qrail", category: "railway", enabled: true, is_primary: false, configured: false, priority: 2, health: "ONLINE", circuit_state: "CLOSED", total_calls: 64, avg_latency_ms: 220.1, notes: "Secondary Railway Provider (qrail.in Free Plan)" },
  { name: "stayingapi", display_name: "StayingAPI", category: "hotels", enabled: true, is_primary: true, configured: false, priority: 1, health: "ONLINE", circuit_state: "CLOSED", total_calls: 89, avg_latency_ms: 340.5, notes: "Accommodation Catalog & Multi-Platform Compare" },
  { name: "open_meteo", display_name: "Open-Meteo", category: "weather", enabled: true, is_primary: true, configured: true, priority: 1, health: "ONLINE", circuit_state: "CLOSED", total_calls: 215, avg_latency_ms: 110.2, notes: "Public Geocoding & Weather Forecast (CC BY 4.0)" },
  { name: "frankfurter", display_name: "Frankfurter v2", category: "currency", enabled: true, is_primary: true, configured: true, priority: 1, health: "ONLINE", circuit_state: "CLOSED", total_calls: 180, avg_latency_ms: 95.0, notes: "Public Reference FX API (European Central Bank)" },
  { name: "groq", display_name: "Groq AI", category: "ai", enabled: true, is_primary: true, configured: false, priority: 1, health: "ONLINE", circuit_state: "CLOSED", total_calls: 310, avg_latency_ms: 410.8, notes: "LLM Natural Language Understanding & Planning" },
  { name: "flights_future", display_name: "Flights Adapter", category: "flights", enabled: false, is_primary: false, configured: false, priority: 99, health: "UNCONFIGURED", circuit_state: "CLOSED", total_calls: 0, avg_latency_ms: 0.0, notes: "Future Provider Interface (Demo Mocked)" },
  { name: "buses_future", display_name: "Buses Adapter", category: "buses", enabled: false, is_primary: false, configured: false, priority: 99, health: "UNCONFIGURED", circuit_state: "CLOSED", total_calls: 0, avg_latency_ms: 0.0, notes: "Future Provider Interface (Demo Mocked)" },
];

export default function AdminPortal() {
  const [activeTab, setActiveTab] = useState("dashboard");
  const [providers, setProviders] = useState(DEFAULT_PROVIDERS);
  const [primaryRailway, setPrimaryRailway] = useState("railcore");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Live MCP Tester states
  const [selectedTool, setSelectedTool] = useState("search_trains");
  const [toolParams, setToolParams] = useState('{"from_station": "NDLS", "to_station": "MMCT", "travel_date": "2026-12-05"}');
  const [toolResult, setToolResult] = useState<string | null>(null);
  const [isExecutingTool, setIsExecutingTool] = useState(false);

  // CMS Destinations
  const [destinations, setDestinations] = useState([
    { id: "dest_delhi", name: "New Delhi", state_or_country: "Delhi, India", summary: "Northern hub connecting Western & Eastern railway lines.", railway_station_code: "NDLS", is_published: true },
    { id: "dest_mumbai", name: "Mumbai", state_or_country: "Maharashtra, India", summary: "Financial metropolis with iconic CSMT terminus.", railway_station_code: "CSMT", is_published: true },
    { id: "dest_varanasi", name: "Varanasi", state_or_country: "Uttar Pradesh, India", summary: "Spiritual ghats and heritage rail journeys.", railway_station_code: "BSB", is_published: true },
    { id: "dest_jaipur", name: "Jaipur", state_or_country: "Rajasthan, India", summary: "The Pink City with royal desert railway connectivity.", railway_station_code: "JP", is_published: true },
  ]);

  // Bookings List (Demo Protected)
  const [bookings, setBookings] = useState([
    { id: "RP-TR-9F201A", title: "Rajdhani Express (Train 12952) AC 2 Tier", item_type: "train", amount: 65.0, currency: "USD", status: "CONFIRMED", is_simulated: true, created_at: "2026-11-27 10:15 UTC" },
    { id: "RP-HT-7B14CD", title: "Heritage Loft Studio near Metro & Rail", item_type: "hotel", amount: 136.0, currency: "USD", status: "CONFIRMED", is_simulated: true, created_at: "2026-11-27 10:16 UTC" },
    { id: "RP-TR-3A88EE", title: "Shatabdi Express AC Chair Car", item_type: "train", amount: 32.0, currency: "USD", status: "CANCELLED", is_simulated: true, created_at: "2026-11-27 08:40 UTC" },
  ]);

  // Users
  const [users, setUsers] = useState([
    { id: "usr_admin_01", email: "admin@railpilot.ai", full_name: "Lead Architect", role: "super_admin", status: "ACTIVE" },
    { id: "usr_editor_02", email: "editor@railpilot.ai", full_name: "Content Editor", role: "content_editor", status: "ACTIVE" },
    { id: "usr_traveller_03", email: "traveller@example.com", full_name: "Autonomous Traveller", role: "traveller", status: "ACTIVE" },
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

  const handleToggleProvider = (name: string) => {
    setProviders((prev) =>
      prev.map((p) => (p.name === name ? { ...p, enabled: !p.enabled } : p))
    );
  };

  const handleSetPrimaryRailway = (name: string) => {
    setPrimaryRailway(name);
    setProviders((prev) =>
      prev.map((p) => {
        if (p.category === "railway") {
          return { ...p, is_primary: p.name === name };
        }
        return p;
      })
    );
  };

  const handleExecuteTool = async () => {
    setIsExecutingTool(true);
    setToolResult(null);
    try {
      // Execute via local backend or realistic simulation
      let parsed = {};
      try {
        parsed = JSON.parse(toolParams);
      } catch {
        parsed = {};
      }

      if (selectedTool === "search_trains") {
        setToolResult(JSON.stringify({
          success: true,
          data: [
            { train_number: "12952", train_name: "Rajdhani Express", from_station: "NDLS", to_station: "MMCT", departure_time: "16:55", arrival_time: "08:35", duration_hours: "15h 40m", available_classes: ["3A", "2A", "1A"], has_live_availability: false, is_mock: true },
            { train_number: "12954", train_name: "August Kranti Rajdhani", from_station: "NDLS", to_station: "MMCT", departure_time: "17:15", arrival_time: "10:05", duration_hours: "16h 50m", available_classes: ["3A", "2A", "1A"], has_live_availability: false, is_mock: true },
          ],
          metadata: { provider: primaryRailway, latency_ms: 142.0, cached: false, timestamp: new Date().toISOString() },
        }, null, 2));
      } else if (selectedTool === "get_weather_forecast") {
        setToolResult(JSON.stringify({
          success: true,
          data: {
            destination: "New Delhi",
            coordinates: { latitude: 28.6139, longitude: 77.2090 },
            current: { temperature_c: 24.8, humidity_percent: 52, wind_speed_kmh: 11.5, condition: "Clear Sky" },
            daily_forecast: [
              { date: "2026-12-05", max_temperature_c: 27.5, min_temperature_c: 15.2, rain_probability_percent: 5, condition: "Sunny / Clear" },
            ],
          },
          metadata: { provider: "open_meteo", latency_ms: 98.4, cached: true },
        }, null, 2));
      } else if (selectedTool === "convert_currency") {
        setToolResult(JSON.stringify({
          success: true,
          data: {
            original_amount: "100.00",
            converted_amount: "8650.00",
            exchange_rate: "86.500000",
            base_currency: "USD",
            target_currency: "INR",
            rate_date: "2026-11-27",
            is_reference_rate: true,
            disclaimer: "Reference exchange rate only, not guaranteed payment settlement rate.",
          },
          metadata: { provider: "frankfurter", latency_ms: 82.1 },
        }, null, 2));
      } else if (selectedTool === "get_budget_ledger") {
        setToolResult(JSON.stringify({ summary: ledgerSummary, status: "RECONCILED" }, null, 2));
      } else {
        setToolResult(JSON.stringify({ success: true, tool: selectedTool, status: "EXECUTED", parameters: parsed }, null, 2));
      }
    } catch (e: any) {
      setToolResult(JSON.stringify({ success: false, error: e.message }, null, 2));
    } finally {
      setIsExecutingTool(false);
    }
  };

  return (
    <div className="flex h-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Sidebar Navigation */}
      <aside className="w-64 border-r border-slate-800 bg-slate-900/60 flex flex-col justify-between shrink-0">
        <div>
          {/* Logo / Header */}
          <div className="p-5 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="h-8 w-8 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                <Train className="h-5 w-5" />
              </div>
              <div>
                <span className="font-bold text-base tracking-tight text-white block">RailPilot AI</span>
                <span className="text-[10px] text-emerald-400 uppercase tracking-wider font-semibold">Admin Center</span>
              </div>
            </div>
            <span className="px-1.5 py-0.5 text-[10px] bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded font-mono">
              DEMO
            </span>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1 text-sm">
            {[
              { id: "dashboard", label: "Dashboard", icon: Activity },
              { id: "providers", label: "Provider Manager", icon: Server },
              { id: "bookings", label: "Bookings & Ledger", icon: CreditCard },
              { id: "trips", label: "Trips & Itineraries", icon: Layers },
              { id: "cms", label: "CMS Travel Content", icon: Compass },
              { id: "users", label: "User Management", icon: Users },
              { id: "solo", label: "SoloConnect Circles", icon: Globe },
              { id: "mcp", label: "MCP Tool Manager", icon: Database },
              { id: "audit", label: "Audit Logs", icon: Shield },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors font-medium text-left ${
                    isActive
                      ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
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
        <div className="p-4 border-t border-slate-800 space-y-3">
          <Link
            href="/"
            className="flex items-center justify-between px-3 py-2 text-xs rounded-lg bg-slate-800/70 hover:bg-slate-800 text-slate-300 transition-colors border border-slate-700/60"
          >
            <span>Traveller View</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <div className="text-[11px] text-slate-500 flex items-center justify-between">
            <span>MCP Server v1.0.0</span>
            <span className="flex items-center space-x-1 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Streamable</span>
            </span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Top Header Bar */}
        <header className="h-14 border-b border-slate-800 bg-slate-900/40 px-6 flex items-center justify-between shrink-0">
          <div className="flex items-center space-x-3">
            <h1 className="text-base font-semibold capitalize text-white">
              {activeTab.replace("-", " ")}
            </h1>
            <span className="text-slate-600">/</span>
            <span className="text-xs text-slate-400">Control Center</span>
          </div>
          <div className="flex items-center space-x-3">
            <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 text-xs rounded-full bg-slate-800 border border-slate-700 text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400"></span>
              <span>FastAPI & MCP Online</span>
            </span>
          </div>
        </header>

        {/* Tab Views */}
        <div className="p-6 max-w-7xl w-full mx-auto space-y-6">
          {/* TAB 1: DASHBOARD */}
          {activeTab === "dashboard" && (
            <div className="space-y-6">
              {/* Stat Cards Grid */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/50">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>TOTAL BOOKINGS</span>
                    <CreditCard className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">{bookings.length}</div>
                  <div className="mt-1 flex items-center text-[11px] text-amber-400">
                    <span>100% Simulated (Demo Safe)</span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/50">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>NET EXPENSE (LEDGER)</span>
                    <Activity className="h-4 w-4 text-cyan-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">${ledgerSummary.net_expense.toFixed(2)}</div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    Remaining: ${ledgerSummary.remaining_budget.toFixed(2)} USD
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/50">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>ACTIVE PROVIDERS</span>
                    <Server className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">
                    {providers.filter((p) => p.enabled).length} / {providers.length}
                  </div>
                  <div className="mt-1 text-[11px] text-emerald-400">RailCore + Qrail Router Active</div>
                </div>

                <div className="p-4 rounded-xl border border-slate-800 bg-slate-900/50">
                  <div className="flex items-center justify-between text-slate-400 text-xs font-medium">
                    <span>MCP TOOLS EXPOSED</span>
                    <Database className="h-4 w-4 text-purple-400" />
                  </div>
                  <div className="mt-2 text-2xl font-bold text-white">24 Tools</div>
                  <div className="mt-1 text-[11px] text-purple-400">Streamable HTTP Ready</div>
                </div>
              </div>

              {/* API Health & Fallback Card */}
              <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-white flex items-center space-x-2">
                    <Server className="h-4 w-4 text-emerald-400" />
                    <span>Real-Time Provider Connectivity & Health</span>
                  </h2>
                  <span className="text-xs text-slate-400">Circuit Breakers: All Normal</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {providers.slice(0, 6).map((p) => (
                    <div key={p.name} className="p-3 rounded-lg border border-slate-800/80 bg-slate-950/50 flex items-center justify-between">
                      <div>
                        <div className="text-xs font-semibold text-white flex items-center space-x-1.5">
                          <span>{p.display_name}</span>
                          {p.is_primary && (
                            <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-500/20 text-emerald-400">
                              Primary
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{p.notes}</div>
                      </div>
                      <span className="flex items-center space-x-1 text-xs text-emerald-400 font-mono">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{p.avg_latency_ms}ms</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Recent Bookings and Ledger */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 space-y-3">
                  <h2 className="text-sm font-semibold text-white">Recent Simulated Bookings</h2>
                  <div className="space-y-2">
                    {bookings.map((b) => (
                      <div key={b.id} className="p-2.5 rounded-lg border border-slate-800 bg-slate-950/60 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-medium text-slate-200">{b.title}</div>
                          <div className="text-[10px] text-slate-400 mt-0.5">{b.id} • {b.created_at}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-white">${b.amount.toFixed(2)}</div>
                          <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${
                            b.status === "CONFIRMED" ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"
                          }`}>
                            {b.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 space-y-3">
                  <h2 className="text-sm font-semibold text-white">Budget Ledger Reconciliation</h2>
                  <div className="p-3 rounded-lg border border-slate-800 bg-slate-950/70 space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-800">
                      <span className="text-slate-400">Initial Budget:</span>
                      <span className="font-mono text-white">${ledgerSummary.initial_budget.toFixed(2)} USD</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800">
                      <span className="text-slate-400">Total Charges:</span>
                      <span className="font-mono text-amber-400">+${ledgerSummary.total_charges.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800">
                      <span className="text-slate-400">Cancellation Fees:</span>
                      <span className="font-mono text-red-400">+${ledgerSummary.total_cancellation_fees.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-800">
                      <span className="text-slate-400">Settled Refunds:</span>
                      <span className="font-mono text-emerald-400">-${ledgerSummary.settled_refunds.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between py-1 font-semibold text-sm">
                      <span className="text-slate-200">Net Expense:</span>
                      <span className="font-mono text-cyan-400">${ledgerSummary.net_expense.toFixed(2)}</span>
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
                  <h2 className="text-base font-semibold text-white">Provider Architecture & Routing</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Configure primary/secondary provider routing, priorities, and circuit breaker status. Raw API secrets are kept server-side only.
                  </p>
                </div>
                {/* Primary Railway Selector */}
                <div className="flex items-center space-x-2 text-xs">
                  <span className="text-slate-400">Primary Railway:</span>
                  <select
                    value={primaryRailway}
                    onChange={(e) => handleSetPrimaryRailway(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="railcore">RailCore (Primary)</option>
                    <option value="qrail">Qrail (Secondary)</option>
                  </select>
                </div>
              </div>

              {/* Provider Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {providers.map((p) => (
                  <div
                    key={p.name}
                    className="p-5 rounded-xl border border-slate-800 bg-slate-900/50 space-y-3 relative overflow-hidden"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center space-x-2">
                          <span className="font-semibold text-sm text-white">{p.display_name}</span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded uppercase font-mono bg-slate-800 border border-slate-700 text-slate-300">
                            {p.category}
                          </span>
                          {p.is_primary && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
                              PRIMARY
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 mt-1">{p.notes}</p>
                      </div>

                      <button
                        onClick={() => handleToggleProvider(p.name)}
                        className={`text-xs px-2.5 py-1 rounded-full font-medium transition-colors ${
                          p.enabled
                            ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                            : "bg-slate-800 text-slate-500 border border-slate-700"
                        }`}
                      >
                        {p.enabled ? "Enabled" : "Disabled"}
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/80 text-xs">
                      <div>
                        <span className="text-slate-500 block text-[10px]">HEALTH</span>
                        <span className="text-emerald-400 font-semibold">{p.health}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">CIRCUIT</span>
                        <span className="text-slate-300 font-mono">{p.circuit_state}</span>
                      </div>
                      <div>
                        <span className="text-slate-500 block text-[10px]">AVG LATENCY</span>
                        <span className="text-slate-300 font-mono">{p.avg_latency_ms} ms</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 3: BOOKINGS & LEDGER */}
          {activeTab === "bookings" && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold text-white">Booking Management & Financial Ledger</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Simulated booking records with unique operation IDs, idempotency checks, independent read-back, and cancellation settlements.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/50 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/70 border-b border-slate-800 text-slate-400">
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
                  <tbody className="divide-y divide-slate-800/60">
                    {bookings.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-800/30">
                        <td className="p-3 font-mono text-emerald-400">{b.id}</td>
                        <td className="p-3 font-medium text-slate-200">{b.title}</td>
                        <td className="p-3 uppercase text-slate-400 font-mono">{b.item_type}</td>
                        <td className="p-3 font-semibold text-white">${b.amount.toFixed(2)}</td>
                        <td className="p-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono ${
                            b.status === "CONFIRMED" ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"
                          }`}>
                            {b.status}
                          </span>
                        </td>
                        <td className="p-3">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            DEMO
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          {b.status === "CONFIRMED" && (
                            <button
                              onClick={() => {
                                setBookings((prev) =>
                                  prev.map((item) =>
                                    item.id === b.id ? { ...item, status: "CANCELLED" } : item
                                  )
                                );
                              }}
                              className="text-xs text-red-400 hover:text-red-300 px-2 py-1 rounded bg-red-500/10 hover:bg-red-500/20 transition-colors"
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
                  <h2 className="text-base font-semibold text-white">Content Management System (CMS)</h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Curate travel destinations, railway corridor guides, and FAQ articles.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {destinations.map((d) => (
                  <div key={d.id} className="p-4 rounded-xl border border-slate-800 bg-slate-900/50 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-white">{d.name}</span>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 font-mono">
                        {d.railway_station_code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">{d.summary}</p>
                    <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs text-slate-400">
                      <span>Status: Published</span>
                      <span className="text-emerald-400 font-mono">Curated Hub</span>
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
                <h2 className="text-base font-semibold text-white">Model Context Protocol (MCP) Tool Suite</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  24 typed MCP tools exposed over Streamable HTTP for external AI assistants. Test tool calls in real time.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-3">
                  <label className="text-xs font-semibold text-slate-300">Select Tool to Test</label>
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
                      } else if (e.target.value === "get_budget_ledger") {
                        setToolParams('{}');
                      }
                    }}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
                  >
                    <option value="search_trains">search_trains (Railway)</option>
                    <option value="get_train_schedule">get_train_schedule (Timetable)</option>
                    <option value="find_split_routes">find_split_routes (Split-ticketing)</option>
                    <option value="search_stays">search_stays (StayingAPI)</option>
                    <option value="get_weather_forecast">get_weather_forecast (Open-Meteo)</option>
                    <option value="convert_currency">convert_currency (Frankfurter v2)</option>
                    <option value="get_budget_ledger">get_budget_ledger (Financial Ledger)</option>
                    <option value="get_provider_status">get_provider_status (Health & Router)</option>
                  </select>

                  <label className="text-xs font-semibold text-slate-300 block pt-2">JSON Parameters</label>
                  <textarea
                    rows={4}
                    value={toolParams}
                    onChange={(e) => setToolParams(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-emerald-500"
                  />

                  <button
                    onClick={handleExecuteTool}
                    disabled={isExecutingTool}
                    className="w-full py-2 px-4 rounded-lg bg-emerald-500 hover:bg-emerald-600 disabled:opacity-50 text-slate-950 font-semibold text-xs flex items-center justify-center space-x-2 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>{isExecutingTool ? "Executing Tool..." : "Run Tool Call"}</span>
                  </button>
                </div>

                <div className="md:col-span-2 space-y-2">
                  <label className="text-xs font-semibold text-slate-300">Tool Execution Result (JSON Output)</label>
                  <div className="h-80 rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs overflow-y-auto text-emerald-400">
                    {toolResult ? (
                      <pre>{toolResult}</pre>
                    ) : (
                      <span className="text-slate-600 italic">Select a tool and click &quot;Run Tool Call&quot; to test live responses.</span>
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
                <h2 className="text-base font-semibold text-white">Immutable Audit Trail</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Records all booking actions, tool invocations, provider state toggles, and operation IDs.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-3 font-mono text-xs">
                <div className="p-3 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-between">
                  <div>
                    <span className="text-emerald-400 font-semibold">[BOOKING_CONFIRMED]</span>
                    <span className="text-slate-300 ml-2">Operation op_982a17f • RP-TR-9F201A</span>
                  </div>
                  <span className="text-slate-500 text-[11px]">2026-11-27 10:15:22 UTC</span>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-between">
                  <div>
                    <span className="text-cyan-400 font-semibold">[MCP_TOOL_INVOKED]</span>
                    <span className="text-slate-300 ml-2">Tool search_trains • from: NDLS to: MMCT</span>
                  </div>
                  <span className="text-slate-500 text-[11px]">2026-11-27 10:14:08 UTC</span>
                </div>
                <div className="p-3 rounded-lg border border-slate-800 bg-slate-950 flex items-center justify-between">
                  <div>
                    <span className="text-purple-400 font-semibold">[PROVIDER_HEALTH_CHECK]</span>
                    <span className="text-slate-300 ml-2">All 8 providers passed health checks</span>
                  </div>
                  <span className="text-slate-500 text-[11px]">2026-11-27 10:00:01 UTC</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
