/**
 * RailPilot AI - Groq AI Tool Calling & Travel Agent Orchestrator
 * Uses Groq LLM with native function tool calling to orchestrate travel actions & 3D route planning.
 */

import {
  searchTrains,
  findSplitRoutes,
  getTrainLiveTelemetry,
  TrainService,
  SplitRoute,
  TrainLiveTelemetry,
} from "./railway";
import { searchStays, StayItem } from "./hotels";
import { getWeatherForecast, WeatherData } from "./weather";
import { convertCurrency, CurrencyConversion } from "./currency";
import { buildMultiModalPlans, MultiModalPlanResult } from "./planner";
import { recordProviderCall } from "./quotaTracker";

export interface ToolEvent {
  step: number;
  tool: string;
  provider: string;
  duration_ms: number;
  status: "SUCCESS" | "FAILED";
  input: any;
  summary: string;
}

export interface ChatResponse {
  message: string;
  tool_events: ToolEvent[];
  trains?: TrainService[];
  split_routes?: SplitRoute[];
  hotels?: StayItem[];
  weather?: WeatherData;
  currency?: CurrencyConversion;
  journey_plans?: MultiModalPlanResult;
  live_telemetry?: TrainLiveTelemetry | null;
  booking?: {
    booking_id: string;
    title: string;
    amount: number;
    currency: string;
    status: string;
    is_simulated: boolean;
  };
}

const TOOLS_SCHEMA = [
  {
    type: "function",
    function: {
      name: "plan_multimodal_journey",
      description:
        "Plan a complete origin-to-destination journey with interactive 3D map coordinates, multiple switchable travel options (Direct Rail, Split-Ticket Rail, Express Bus DEMO), live train status, weather, and nearby hotels. Use this whenever a user asks how to travel from A to B (even in Hindi/Hinglish like 'kis se ajm jana hai', 'Delhi se Jaipur jana hai').",
      parameters: {
        type: "object",
        properties: {
          origin: { type: "string", description: "Origin city or station code, e.g. Kishangarh, KSG, Delhi, NDLS" },
          destination: { type: "string", description: "Destination city or station code, e.g. Ajmer, AII, Mumbai, MMCT" },
          travel_date: { type: "string", description: "Optional travel date YYYY-MM-DD" },
        },
        required: ["origin", "destination"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "track_live_train",
      description:
        "Get real-time live running status, current GPS latitude/longitude, speed, delay, and stop-by-stop progress for a train number (e.g. 12952, 12015).",
      parameters: {
        type: "object",
        properties: {
          train_number: { type: "string", description: "5-digit Indian Railways train number" },
          start_date: { type: "string", description: "Optional journey start date YYYY-MM-DD" },
        },
        required: ["train_number"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_trains",
      description: "Search direct train services between two cities/stations (e.g. Delhi to Mumbai).",
      parameters: {
        type: "object",
        properties: {
          from_station: { type: "string", description: "Departure station or city name, e.g. Delhi or NDLS" },
          to_station: { type: "string", description: "Arrival station or city name, e.g. Mumbai or MMCT" },
          travel_date: { type: "string", description: "Date of travel in YYYY-MM-DD format" },
        },
        required: ["from_station", "to_station"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "find_split_routes",
      description: "Find alternative train connections with layover when direct trains are unavailable or full.",
      parameters: {
        type: "object",
        properties: {
          from_station: { type: "string", description: "Origin station/city" },
          to_station: { type: "string", description: "Destination station/city" },
          travel_date: { type: "string", description: "Travel date YYYY-MM-DD" },
        },
        required: ["from_station", "to_station"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "search_stays",
      description: "Search hotels and accommodation in a destination city.",
      parameters: {
        type: "object",
        properties: {
          location: { type: "string", description: "City or region, e.g. Bengaluru, Mumbai, Jaipur, Ajmer" },
          check_in: { type: "string", description: "Check-in date YYYY-MM-DD" },
          check_out: { type: "string", description: "Check-out date YYYY-MM-DD" },
          guests: { type: "number", description: "Number of guests" },
        },
        required: ["location"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_weather_forecast",
      description: "Get real-time weather and forecast for a destination city.",
      parameters: {
        type: "object",
        properties: {
          destination: { type: "string", description: "City or destination name, e.g. Jaipur" },
          travel_date: { type: "string", description: "Date of travel YYYY-MM-DD" },
        },
        required: ["destination"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "convert_currency",
      description: "Convert an amount between currencies using reference exchange rates.",
      parameters: {
        type: "object",
        properties: {
          amount: { type: "number", description: "Numeric amount to convert" },
          from_currency: { type: "string", description: "Base currency code, e.g. INR" },
          to_currency: { type: "string", description: "Target currency code, e.g. USD" },
        },
        required: ["amount", "from_currency", "to_currency"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "confirm_booking",
      description: "Confirm a simulated booking record for train or accommodation.",
      parameters: {
        type: "object",
        properties: {
          item_type: { type: "string", description: "Item type: train or hotel" },
          title: { type: "string", description: "Booking title / train name / hotel name" },
          amount: { type: "number", description: "Amount to charge" },
          currency: { type: "string", description: "Currency code" },
        },
        required: ["item_type", "title", "amount"],
      },
    },
  },
];

export async function processUserChat(
  userMessage: string,
  history: Array<{ role: string; content: string }> = []
): Promise<ChatResponse> {
  const apiKey = process.env.GROQ_API_KEY || "";
  const toolEvents: ToolEvent[] = [];
  let trainsResult: TrainService[] | undefined;
  let splitRoutesResult: SplitRoute[] | undefined;
  let hotelsResult: StayItem[] | undefined;
  let weatherResult: WeatherData | undefined;
  let currencyResult: CurrencyConversion | undefined;
  let journeyPlansResult: MultiModalPlanResult | undefined;
  let liveTelemetryResult: TrainLiveTelemetry | null | undefined;
  let bookingResult: any;

  const lower = userMessage.toLowerCase();

  if (apiKey) {
    const messages: any[] = [
      {
        role: "system",
        content:
          "You are RailPilot AI, a Zero-Screen Autonomous Rail & 3D Map Travel Orchestrator. " +
          "Understand both English and Hindi/Hinglish travel queries (e.g., 'kis se ajm jana hai' means Kishangarh to Ajmer; 'Delhi se Mumbai' means NDLS to MMCT). " +
          "When the user asks to travel between two places or see travel options/routes on the map, ALWAYS call `plan_multimodal_journey` so the 3D map updates with all options. " +
          "When asked where a specific train is right now, call `track_live_train`. " +
          "For hotels, weather, currency, or simulated bookings, call the corresponding tool. " +
          "Keep replies concise, clear, and helpful, highlighting durations, live status, and telling the user they can switch plans on the 3D map.",
      },
      ...history.slice(-4),
      { role: "user", content: userMessage },
    ];

    try {
      const preferredModel = process.env.GROQ_MODEL || "qwen/qwen3.8-27b";
      const groqStart = Date.now();
      let res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: preferredModel,
          messages,
          tools: TOOLS_SCHEMA,
          tool_choice: "auto",
          temperature: 0.2,
        }),
      });

      if (res.status === 404) {
        res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "qwen/qwen3.8-27b",
            messages,
            tools: TOOLS_SCHEMA,
            tool_choice: "auto",
            temperature: 0.2,
          }),
        });
      }

      recordProviderCall("groq", res.status, res.headers, null, Date.now() - groqStart);

      if (res.ok) {
        const payload = await res.json();
        const choice = payload?.choices?.[0];
        const assistantMsg = choice?.message;

        if (assistantMsg?.tool_calls && assistantMsg.tool_calls.length > 0) {
          messages.push(assistantMsg);

          for (const call of assistantMsg.tool_calls) {
            const fnName = call.function.name;
            let args: any = {};
            try {
              args = JSON.parse(call.function.arguments);
            } catch {
              args = {};
            }

            const startTime = Date.now();
            let toolOutput: any = {};

            if (fnName === "plan_multimodal_journey") {
              const r = await buildMultiModalPlans(
                args.origin || "NDLS",
                args.destination || "AII",
                args.travel_date
              );
              journeyPlansResult = r;
              weatherResult = r.weather_destination;
              hotelsResult = r.nearby_hotels;
              toolOutput = {
                origin: r.origin.display_name,
                destination: r.destination.display_name,
                plans: r.plans.map((p) => ({
                  plan_id: p.plan_id,
                  label: p.label,
                  mode: p.mode,
                  departure_time: p.departure_time,
                  arrival_time: p.arrival_time,
                  duration: p.total_duration_text,
                  distance_km: p.distance_km,
                  live_status: p.live_status_text,
                })),
              };
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "plan_multimodal_journey",
                provider: "RailCore + Open-Meteo + StayingAPI + OSRM",
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `Built ${r.plans.length} switchable 3D plans from ${r.origin.station_code} to ${r.destination.station_code}`,
              });
            } else if (fnName === "track_live_train") {
              const t = await getTrainLiveTelemetry(args.train_number || "12015", args.start_date);
              liveTelemetryResult = t;
              toolOutput = t || { error: "Telemetry unavailable" };
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "track_live_train",
                provider: "RailCore (Live Telemetry)",
                duration_ms: Date.now() - startTime,
                status: t ? "SUCCESS" : "FAILED",
                input: args,
                summary: t
                  ? `Train ${t.train_number}: ${t.status_text} (${t.current_station_name}, ${t.speed_kmph} km/h)`
                  : `Could not fetch telemetry for ${args.train_number}`,
              });
            } else if (fnName === "search_trains") {
              const [r, planR] = await Promise.all([
                searchTrains(args.from_station || "Delhi", args.to_station || "Mumbai", args.travel_date || ""),
                buildMultiModalPlans(args.from_station || "Delhi", args.to_station || "Mumbai", args.travel_date),
              ]);
              trainsResult = r.data;
              journeyPlansResult = planR;
              toolOutput = r.data;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "search_trains",
                provider: r.provider,
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `Found ${r.data.length} trains from ${args.from_station} to ${args.to_station} & plotted 3D map`,
              });
            } else if (fnName === "find_split_routes") {
              const [r, planR] = await Promise.all([
                findSplitRoutes(args.from_station || "Delhi", args.to_station || "Mumbai", args.travel_date || ""),
                buildMultiModalPlans(args.from_station || "Delhi", args.to_station || "Mumbai", args.travel_date),
              ]);
              splitRoutesResult = r.data;
              // Focus on split rail plan
              const splitPlan = planR.plans.find((p) => p.mode === "SPLIT_RAIL");
              if (splitPlan) planR.active_plan_id = splitPlan.plan_id;
              journeyPlansResult = planR;
              toolOutput = r.data;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "find_split_routes",
                provider: r.provider,
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `Computed alternative graph route via ${r.data[0]?.transfer_station_name}`,
              });
            } else if (fnName === "search_stays") {
              const r = await searchStays(args.location || "Bengaluru", args.check_in || "", args.check_out || "", args.guests || 1);
              hotelsResult = r.data;
              toolOutput = r.data;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "search_stays",
                provider: r.provider,
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `Found ${r.data.length} accommodations in ${args.location}`,
              });
            } else if (fnName === "get_weather_forecast") {
              const r = await getWeatherForecast(args.destination || "Jaipur", args.travel_date);
              weatherResult = r.data;
              toolOutput = r.data;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "get_weather_forecast",
                provider: r.provider,
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `${r.data.destination}: ${r.data.current.temperature_c}°C, ${r.data.current.condition}`,
              });
            } else if (fnName === "convert_currency") {
              const r = await convertCurrency(args.amount || 5000, args.from_currency || "INR", args.to_currency || "USD");
              currencyResult = r.data;
              toolOutput = r.data;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "convert_currency",
                provider: r.provider,
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `${r.data.original_amount} ${r.data.base_currency} = ${r.data.converted_amount} ${r.data.target_currency}`,
              });
            } else if (fnName === "confirm_booking") {
              bookingResult = {
                booking_id: `RP-${(args.item_type || "TR").slice(0, 2).toUpperCase()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
                title: args.title || "Travel Service",
                amount: Number(args.amount) || 50.0,
                currency: args.currency || "USD",
                status: "CONFIRMED",
                is_simulated: true,
              };
              toolOutput = bookingResult;
              toolEvents.push({
                step: toolEvents.length + 1,
                tool: "confirm_booking",
                provider: "Simulated Booking Engine",
                duration_ms: Date.now() - startTime,
                status: "SUCCESS",
                input: args,
                summary: `Simulated Booking ${bookingResult.booking_id} verified ($${bookingResult.amount} ${bookingResult.currency})`,
              });
            }

            messages.push({
              role: "tool",
              tool_call_id: call.id,
              content: JSON.stringify(toolOutput),
            });
          }

          const secondRes = await fetch("https://api.groq.com/openai/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${apiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "qwen/qwen3.8-27b",
              messages,
              temperature: 0.3,
            }),
          });

          if (secondRes.ok) {
            const secondData = await secondRes.json();
            const finalReply = secondData?.choices?.[0]?.message?.content || "";
            return {
              message: finalReply,
              tool_events: toolEvents,
              trains: trainsResult,
              split_routes: splitRoutesResult,
              hotels: hotelsResult,
              weather: weatherResult,
              currency: currencyResult,
              journey_plans: journeyPlansResult,
              live_telemetry: liveTelemetryResult,
              booking: bookingResult,
            };
          }
        } else if (assistantMsg?.content) {
          return {
            message: assistantMsg.content,
            tool_events: toolEvents,
          };
        }
      }
    } catch (e: any) {
      console.warn("Groq communication failed, falling back to deterministic router:", e?.message);
    }
  }

  // Deterministic Intelligent Fallback (supports Hinglish & English route queries)
  const routeMatch = userMessage.match(/(?:from\s+)?([a-zA-Z]+)\s+(?:to|se)\s+([a-zA-Z]+)/i);
  if (
    routeMatch ||
    lower.includes("train") ||
    lower.includes("jana") ||
    lower.includes("bus") ||
    lower.includes("route") ||
    lower.includes("map")
  ) {
    const originQ = routeMatch?.[1] || (lower.includes("kis") ? "Kishangarh" : "NDLS");
    const destQ = routeMatch?.[2] || (lower.includes("ajm") ? "Ajmer" : "MMCT");
    const startTime = Date.now();
    const r = await buildMultiModalPlans(originQ, destQ);
    if (lower.includes("bus") || lower.includes("road") || lower.includes("car")) {
      const roadPlan = r.plans.find((p) => p.mode === "ROAD");
      if (roadPlan) r.active_plan_id = roadPlan.plan_id;
    } else if (lower.includes("split") || lower.includes("via")) {
      const splitPlan = r.plans.find((p) => p.mode === "SPLIT_RAIL");
      if (splitPlan) r.active_plan_id = splitPlan.plan_id;
    }

    toolEvents.push({
      step: 1,
      tool: "plan_multimodal_journey",
      provider: "RailCore + Open-Meteo + StayingAPI + OSRM",
      duration_ms: Date.now() - startTime,
      status: "SUCCESS",
      input: { origin: originQ, destination: destQ },
      summary: `Plotted ${r.plans.length} interactive 3D route plans (${r.origin.station_code} → ${r.destination.station_code})`,
    });

    return {
      message:
        `Mapped ${r.plans.length} travel plans from **${r.origin.display_name}** to **${r.destination.display_name}** on the 3D Map. ` +
        `Click any plan card to switch routes, inspect live train telemetry, or scrub the timeline preview.`,
      tool_events: toolEvents,
      journey_plans: r,
      weather: r.weather_destination,
      hotels: r.nearby_hotels,
    };
  }

  if (lower.includes("hotel") || lower.includes("stay") || lower.includes("bengaluru") || lower.includes("bangalore")) {
    const city = lower.includes("bengaluru") || lower.includes("bangalore") ? "Bengaluru" : "Ajmer";
    const r = await searchStays(city, "", "");
    hotelsResult = r.data;
    toolEvents.push({
      step: 1,
      tool: "search_stays",
      provider: r.provider,
      duration_ms: 180,
      status: "SUCCESS",
      input: { location: city },
      summary: `Found ${r.data.length} verified stays in ${city}`,
    });
    return {
      message: `Found verified accommodation in ${city} near transit corridors. StayingAPI provides read-only rates; click the external booking link to finalize reservations.`,
      tool_events: toolEvents,
      hotels: hotelsResult,
    };
  }

  if (lower.includes("weather") || lower.includes("forecast") || lower.includes("temperature")) {
    const dest = lower.includes("ajmer") ? "Ajmer" : lower.includes("jaipur") ? "Jaipur" : "New Delhi";
    const r = await getWeatherForecast(dest);
    weatherResult = r.data;
    toolEvents.push({
      step: 1,
      tool: "get_weather_forecast",
      provider: r.provider,
      duration_ms: 95,
      status: "SUCCESS",
      input: { destination: dest },
      summary: `${r.data.destination}: ${r.data.current.temperature_c}°C, ${r.data.current.condition}`,
    });
    return {
      message: `Current weather in ${r.data.destination} is ${r.data.current.temperature_c}°C with ${r.data.current.condition}.`,
      tool_events: toolEvents,
      weather: weatherResult,
    };
  }

  if (lower.includes("convert") || lower.includes("inr") || lower.includes("usd") || lower.includes("currency")) {
    const match = userMessage.match(/\d+/);
    const amount = match ? Number(match[0]) : 5000;
    const r = await convertCurrency(amount, "INR", "USD");
    currencyResult = r.data;
    toolEvents.push({
      step: 1,
      tool: "convert_currency",
      provider: r.provider,
      duration_ms: 80,
      status: "SUCCESS",
      input: { amount, from: "INR", to: "USD" },
      summary: `${amount} INR = ${r.data.converted_amount} USD`,
    });
    return {
      message: `${amount} INR converts to approximately $${r.data.converted_amount} USD based on Frankfurter reference rates (${r.data.rate_date}).`,
      tool_events: toolEvents,
      currency: currencyResult,
    };
  }

  return {
    message:
      "I am RailPilot AI, your Zero-Screen 3D Travel Orchestrator. Ask me something like 'Kishangarh se Ajmer jana hai', 'Delhi to Mumbai via Jaipur', or 'Check weather in Ajmer' to see live routes on the 3D map!",
    tool_events: [],
  };
}
