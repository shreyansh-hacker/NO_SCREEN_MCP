"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Calendar,
  CheckCircle2,
  Compass,
  Cpu,
  CreditCard,
  MapPin,
  Mic,
  MicOff,
  Navigation,
  Radio,
  Send,
  Shield,
  Sparkles,
  Train,
  Volume2,
} from "lucide-react";

export default function ZeroScreenExperience() {
  const [prompt, setPrompt] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [orchestrationStream, setOrchestrationStream] = useState<any[]>([
    {
      step: 1,
      type: "intent",
      message: "Natural Language Prompt: 'Find an overnight train from Delhi to Mumbai, book a verified heritage hotel near the station, and check weather'",
      timestamp: "10:15:02",
    },
    {
      step: 2,
      type: "tool_call",
      tool: "search_trains",
      provider: "RailCore (Primary)",
      output: "Discovered 12952 Rajdhani Express (Dep: 16:55 NDLS -> Arr: 08:35 MMCT, 2A Tier)",
      timestamp: "10:15:03",
    },
    {
      step: 3,
      type: "tool_call",
      tool: "search_stays",
      provider: "StayingAPI (Multi-Platform)",
      output: "Heritage Loft Studio ($68/night, 4.85 rating on Airbnb). External booking link attached.",
      timestamp: "10:15:04",
    },
    {
      step: 4,
      type: "tool_call",
      tool: "get_weather_forecast",
      provider: "Open-Meteo",
      output: "Mumbai: 28°C max, Clear Sky, 0% Rain probability during travel dates.",
      timestamp: "10:15:05",
    },
    {
      step: 5,
      type: "booking_simulated",
      output: "Simulated Booking RP-TR-9F201A confirmed with idempotency read-back and ledger entry ($65.00).",
      timestamp: "10:15:06",
    },
  ]);

  const handleSimulateVoice = () => {
    setIsListening(true);
    setTimeout(() => {
      setIsListening(false);
      setPrompt("Find split routes from Delhi to Varanasi with layover under 90 minutes");
    }, 2000);
  };

  const handleSendPrompt = () => {
    if (!prompt.trim()) return;
    setIsProcessing(true);
    setTimeout(() => {
      setOrchestrationStream((prev) => [
        ...prev,
        {
          step: prev.length + 1,
          type: "intent",
          message: `Voice Prompt: "${prompt}"`,
          timestamp: new Date().toLocaleTimeString(),
        },
        {
          step: prev.length + 2,
          type: "tool_call",
          tool: "find_split_routes",
          provider: "RailPilot Split-Ticketing Engine",
          output: "Optimal route via Kanpur Central (CNB): Shatabdi 12004 -> Vande Bharat 22436 (Saves 45 min, 75 min layover).",
          timestamp: new Date().toLocaleTimeString(),
        },
      ]);
      setPrompt("");
      setIsProcessing(false);
    }, 1200);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Navigation Header */}
      <header className="h-16 border-b border-slate-800/80 bg-slate-900/30 backdrop-blur-md px-6 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
            <Train className="h-5 w-5" />
          </div>
          <div>
            <div className="font-bold text-sm text-white tracking-tight flex items-center space-x-2">
              <span>RailPilot AI</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                MCP 2.x
              </span>
            </div>
            <span className="text-[11px] text-slate-400">Zero-Screen Autonomous Travel Orchestrator</span>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <Link
            href="/admin"
            className="flex items-center space-x-2 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700/80 border border-slate-700 text-xs font-medium text-slate-200 transition-colors"
          >
            <Shield className="h-3.5 w-3.5 text-emerald-400" />
            <span>Admin Control Center</span>
          </Link>
        </div>
      </header>

      {/* Hero / Ambient Assistant Showcase */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-6 space-y-8 flex flex-col justify-center">
        <div className="text-center space-y-3 pt-6">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-medium">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>Ambient Voice & Model Context Protocol Orchestration</span>
          </div>
          <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-white">
            Travel Without Screens.
          </h1>
          <p className="text-sm md:text-base text-slate-400 max-w-2xl mx-auto">
            RailPilot AI connects external voice assistants to railway networks, hotel multi-platform comparisons,
            live weather forecasts, and currency conversions through a unified MCP server.
          </p>
        </div>

        {/* Voice & Prompt Input Component */}
        <div className="p-3 rounded-2xl border border-slate-800 bg-slate-900/60 shadow-2xl backdrop-blur-xl flex items-center space-x-3">
          <button
            onClick={handleSimulateVoice}
            className={`h-11 w-11 rounded-xl flex items-center justify-center transition-all ${
              isListening
                ? "bg-red-500 text-white animate-bounce shadow-lg shadow-red-500/30"
                : "bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/30"
            }`}
            title="Simulate Ambient Voice Input"
          >
            {isListening ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
          </button>

          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSendPrompt()}
            placeholder={isListening ? "Listening to voice input..." : "Ask RailPilot AI to plan travel, book trains, or compare stays..."}
            className="flex-1 bg-transparent border-none text-sm text-slate-100 placeholder-slate-500 focus:outline-none"
          />

          <button
            onClick={handleSendPrompt}
            disabled={isProcessing}
            className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 text-xs font-bold flex items-center space-x-1.5 transition-colors disabled:opacity-50"
          >
            <span>{isProcessing ? "Orchestrating..." : "Execute"}</span>
            <Send className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Real-Time Autonomous MCP Tool Call Stream */}
        <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <div className="flex items-center space-x-2">
              <Cpu className="h-4 w-4 text-emerald-400" />
              <span className="text-xs font-bold text-white uppercase tracking-wider">
                Autonomous Execution & Tool Invocation Stream
              </span>
            </div>
            <span className="text-[11px] text-slate-500 font-mono">Streamable HTTP • Port 8000/mcp</span>
          </div>

          <div className="space-y-3 font-sans text-xs">
            {orchestrationStream.map((item, idx) => (
              <div
                key={idx}
                className="p-3 rounded-xl border border-slate-800/80 bg-slate-950/60 flex items-start space-x-3 transition-all hover:border-slate-700"
              >
                <div className="mt-0.5">
                  {item.type === "intent" && <Bot className="h-4 w-4 text-cyan-400" />}
                  {item.type === "tool_call" && <CheckCircle2 className="h-4 w-4 text-emerald-400" />}
                  {item.type === "booking_simulated" && <CreditCard className="h-4 w-4 text-amber-400" />}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-200">
                      {item.tool ? `Tool Invoked: ${item.tool}` : item.type === "intent" ? "User Intent Discovered" : "Simulation Ledger Verified"}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">{item.timestamp}</span>
                  </div>
                  <p className="text-slate-400 mt-1">{item.output || item.message}</p>
                  {item.provider && (
                    <span className="inline-block mt-1.5 text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-mono">
                      Source: {item.provider}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-4 px-6 text-center text-xs text-slate-500">
        RailPilot AI — Built with FastAPI, Groq AI, RailCore, Qrail, StayingAPI, Open-Meteo, Frankfurter v2, and Next.js.
      </footer>
    </div>
  );
}
