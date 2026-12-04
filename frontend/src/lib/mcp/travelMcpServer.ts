import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  searchTrains,
  findSplitRoutes,
  searchStations,
  getTrainLiveTelemetry,
} from "@/lib/providers/railway";
import { buildMultiModalPlans } from "@/lib/providers/planner";
import { searchStays } from "@/lib/providers/hotels";
import { getWeatherForecast } from "@/lib/providers/weather";
import { convertCurrency } from "@/lib/providers/currency";
import { getQuotaState } from "@/lib/providers/quotaTracker";
import { isSoloConnectEnabled, registerSoloConnectTools } from "@/lib/soloconnect";

interface DemoBooking {
  booking_id: string;
  itinerary_id: string;
  user_id: string;
  item_type: string;
  title: string;
  amount: number;
  currency: string;
  status: "CONFIRMED" | "MODIFIED" | "CANCELLED";
  cancellation_fee: number;
  refund_amount: number;
  is_simulated: true;
  simulated_disclaimer: string;
  details: Record<string, unknown>;
  operation_history: Array<{
    operation_id: string;
    action: string;
    timestamp: string;
    details: Record<string, unknown>;
  }>;
  created_at: string;
  updated_at: string;
}

interface DemoItinerary {
  itinerary_id: string;
  title: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  budget_limit: number;
  currency: string;
  items: Array<Record<string, unknown>>;
  status: string;
  is_simulated: true;
  created_at: string;
  updated_at: string;
}

interface DemoLedgerTx {
  tx_id: string;
  operation_id: string;
  booking_id: string;
  type: "CHARGE" | "CANCELLATION_FEE" | "REFUND_SETTLED";
  amount: number;
  currency: string;
  description: string;
  is_simulated: true;
  created_at: string;
}

interface DemoMcpStore {
  itineraries: Map<string, DemoItinerary>;
  bookings: Map<string, DemoBooking>;
  idempotency: Map<string, Record<string, unknown>>;
  transactions: DemoLedgerTx[];
  initial_budget: number;
  base_currency: string;
}

declare global {
  // eslint-disable-next-line no-var
  var __railpilot_demo_mcp_store: DemoMcpStore | undefined;
}

function getDemoStore(): DemoMcpStore {
  if (!globalThis.__railpilot_demo_mcp_store) {
    globalThis.__railpilot_demo_mcp_store = {
      itineraries: new Map(),
      bookings: new Map(),
      idempotency: new Map(),
      transactions: [],
      initial_budget: 1000.0,
      base_currency: "USD",
    };
  }
  return globalThis.__railpilot_demo_mcp_store;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function randomHex(len: number): string {
  return crypto.randomUUID().replace(/-/g, "").slice(0, len);
}

function jsonContent(payload: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function computeLedgerSummary(store: DemoMcpStore) {
  let totalCharges = 0;
  let totalCancellationFees = 0;
  let settledRefunds = 0;

  for (const tx of store.transactions) {
    if (tx.type === "CHARGE") totalCharges += tx.amount;
    else if (tx.type === "CANCELLATION_FEE") totalCancellationFees += tx.amount;
    else if (tx.type === "REFUND_SETTLED") settledRefunds += tx.amount;
  }

  // Retained cancellation fee equals (charge - settled_refund); do not double-count fees.
  const netExpense = roundMoney(totalCharges - settledRefunds);
  const remainingBudget = roundMoney(store.initial_budget - netExpense);

  return {
    initial_budget: store.initial_budget,
    base_currency: store.base_currency,
    total_charges: roundMoney(totalCharges),
    total_cancellation_fees: roundMoney(totalCancellationFees),
    settled_refunds: roundMoney(settledRefunds),
    net_expense: netExpense,
    remaining_budget: remainingBudget,
    total_transactions_count: store.transactions.length,
    is_simulated: true,
    disclaimer:
      "Simulated isolated demo ledger. No real payments or private user accounts are accessed.",
  };
}

export function createTravelMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: "RailPilot-AI-Server",
      version: "1.0.0",
    },
    {
      instructions:
        "RailPilot AI is a Zero-Screen Autonomous Rail & Multi-modal Travel Orchestrator. " +
        "Use these tools to search live trains, resolve railway stations, inspect live train telemetry, " +
        "compare multi-modal routes and split-ticketing options, search read-only hotel listings, " +
        "fetch weather forecasts, convert currencies, and run isolated simulated trip itineraries and bookings.",
    }
  );

  // 1. Railway Search
  server.registerTool(
    "search_trains",
    {
      description:
        "Search direct train services between two railway stations on a specific travel date (e.g. NDLS to MMCT on 2026-12-15).",
      inputSchema: {
        from_station: z.string().min(1).describe("Origin station code or city (e.g. NDLS, AII, Delhi)"),
        to_station: z.string().min(1).describe("Destination station code or city (e.g. MMCT, SBC, Mumbai)"),
        travel_date: z.string().optional().describe("Travel date in YYYY-MM-DD format"),
      },
    },
    async ({ from_station, to_station, travel_date }) => {
      const res = await searchTrains(from_station, to_station, travel_date || "");
      return jsonContent(res);
    }
  );

  // 2. Resolve Stations
  server.registerTool(
    "resolve_stations",
    {
      description:
        "Resolve fuzzy city or station queries (e.g. 'Ajmer', 'Kishangarh') into official station codes and GPS coordinates.",
      inputSchema: {
        query: z.string().min(1).describe("City name, station name, or station code"),
      },
    },
    async ({ query }) => {
      const stations = await searchStations(query);
      return jsonContent({ success: true, count: stations.length, stations });
    }
  );

  // 3. Track Live Train
  server.registerTool(
    "track_live_train",
    {
      description:
        "Fetch live running telemetry, current station, delay minutes, speed, and full stop-by-stop schedule for a 5-digit train number.",
      inputSchema: {
        train_number: z.string().min(1).describe("5-digit train number (e.g. 12952, 12015)"),
        start_date: z.string().optional().describe("Optional journey start date in YYYY-MM-DD format"),
      },
    },
    async ({ train_number, start_date }) => {
      const telemetry = await getTrainLiveTelemetry(train_number, start_date);
      if (!telemetry) {
        return jsonContent({
          success: false,
          error: `Live telemetry or schedule unavailable for train ${train_number}.`,
        });
      }
      return jsonContent({ success: true, telemetry });
    }
  );

  // 4. Find Split Routes
  server.registerTool(
    "find_split_routes",
    {
      description:
        "Find two-leg split-ticket rail alternatives through an intermediate junction hub between origin and destination.",
      inputSchema: {
        from_station: z.string().min(1).describe("Origin station code or city"),
        to_station: z.string().min(1).describe("Destination station code or city"),
        travel_date: z.string().optional().describe("Travel date in YYYY-MM-DD format"),
      },
    },
    async ({ from_station, to_station, travel_date }) => {
      const dateStr = travel_date || new Date().toISOString().split("T")[0];
      const res = await findSplitRoutes(from_station, to_station, dateStr);
      return jsonContent(res);
    }
  );

  // 5. Plan Multi-Modal Journey
  server.registerTool(
    "plan_multimodal_journey",
    {
      description:
        "Build a complete multi-modal travel plan comparing direct trains, split-rail alternatives, OSRM highway corridor, weather, and nearby hotels.",
      inputSchema: {
        origin: z.string().min(1).describe("Origin city or station code"),
        destination: z.string().min(1).describe("Destination city or station code"),
        travel_date: z.string().optional().describe("Optional travel date in YYYY-MM-DD format"),
      },
    },
    async ({ origin, destination, travel_date }) => {
      const result = await buildMultiModalPlans(origin, destination, travel_date);
      return jsonContent({ success: true, ...result });
    }
  );

  // 6. Search Stays (Read-Only)
  server.registerTool(
    "search_stays",
    {
      description:
        "Search hotels and accommodations across platforms (Booking.com, Airbnb, Agoda) via StayingAPI (read-only external booking URLs).",
      inputSchema: {
        destination: z.string().min(1).describe("Destination city name (e.g. Jaipur, Bengaluru)"),
        check_in: z.string().optional().describe("Check-in date YYYY-MM-DD"),
        check_out: z.string().optional().describe("Check-out date YYYY-MM-DD"),
        guests: z.number().int().positive().optional().default(1).describe("Number of guests"),
      },
    },
    async ({ destination, check_in, check_out, guests }) => {
      const res = await searchStays(destination, check_in || "", check_out || "", guests ?? 1);
      return jsonContent(res);
    }
  );

  // 7. Weather Forecast
  server.registerTool(
    "get_weather_forecast",
    {
      description:
        "Get current weather and 7-day daily forecast (temperature min/max, rain probability, wind speed) for a destination via Open-Meteo.",
      inputSchema: {
        destination: z.string().min(1).describe("Destination city name"),
        travel_date: z.string().optional().describe("Optional travel date YYYY-MM-DD"),
      },
    },
    async ({ destination, travel_date }) => {
      const res = await getWeatherForecast(destination, travel_date);
      return jsonContent(res);
    }
  );

  // 8. Currency Conversion
  server.registerTool(
    "convert_currency",
    {
      description:
        "Convert monetary amounts between currencies using reference exchange rates.",
      inputSchema: {
        amount: z.number().positive().describe("Amount to convert (must be > 0)"),
        from_currency: z.string().min(3).max(3).describe("3-letter ISO source currency code (e.g. INR, USD)"),
        to_currency: z.string().min(3).max(3).describe("3-letter ISO target currency code (e.g. USD, INR)"),
      },
    },
    async ({ amount, from_currency, to_currency }) => {
      const res = await convertCurrency(amount, from_currency, to_currency);
      return jsonContent(res);
    }
  );

  // 9. Create Isolated Demo Itinerary
  server.registerTool(
    "create_itinerary",
    {
      description:
        "Create an isolated demo multi-modal travel itinerary with budget cap and trip dates.",
      inputSchema: {
        title: z.string().min(1).describe("Itinerary title"),
        origin: z.string().min(1).describe("Origin city or station"),
        destination: z.string().min(1).describe("Destination city or station"),
        start_date: z.string().min(1).describe("Start date YYYY-MM-DD"),
        end_date: z.string().min(1).describe("End date YYYY-MM-DD"),
        budget_limit: z.number().positive().optional().default(500).describe("Trip budget cap"),
        currency: z.string().optional().default("USD").describe("3-letter currency code"),
      },
    },
    async ({ title, origin, destination, start_date, end_date, budget_limit, currency }) => {
      const store = getDemoStore();
      const now = new Date().toISOString();
      const itinId = `itin_${randomHex(10)}`;
      const itinerary: DemoItinerary = {
        itinerary_id: itinId,
        title,
        origin,
        destination,
        start_date,
        end_date,
        budget_limit: budget_limit ?? 500,
        currency: (currency || "USD").toUpperCase(),
        items: [],
        status: "DRAFT",
        is_simulated: true,
        created_at: now,
        updated_at: now,
      };
      store.itineraries.set(itinId, itinerary);
      return jsonContent({ success: true, is_simulated: true, itinerary });
    }
  );

  // 10. Get Itinerary
  server.registerTool(
    "get_itinerary",
    {
      description: "Retrieve a demo travel itinerary by its itinerary_id.",
      inputSchema: {
        itinerary_id: z.string().min(1).describe("Itinerary identifier (e.g. itin_...)"),
      },
    },
    async ({ itinerary_id }) => {
      const store = getDemoStore();
      const itinerary = store.itineraries.get(itinerary_id);
      if (!itinerary) {
        return jsonContent({ success: false, error: `Itinerary ${itinerary_id} not found.` });
      }
      return jsonContent({ success: true, itinerary });
    }
  );

  // 11. Modify Itinerary
  server.registerTool(
    "modify_itinerary",
    {
      description: "Modify a demo itinerary title or budget limit.",
      inputSchema: {
        itinerary_id: z.string().min(1).describe("Itinerary identifier"),
        title: z.string().optional().describe("Updated title"),
        budget_limit: z.number().positive().optional().describe("Updated budget limit"),
      },
    },
    async ({ itinerary_id, title, budget_limit }) => {
      const store = getDemoStore();
      const itinerary = store.itineraries.get(itinerary_id);
      if (!itinerary) {
        return jsonContent({ success: false, error: `Itinerary ${itinerary_id} not found.` });
      }
      if (title) itinerary.title = title;
      if (budget_limit !== undefined) itinerary.budget_limit = budget_limit;
      itinerary.updated_at = new Date().toISOString();
      store.itineraries.set(itinerary_id, itinerary);
      return jsonContent({ success: true, itinerary });
    }
  );

  // 12. Get Simulated Booking Quote
  server.registerTool(
    "get_booking_quote",
    {
      description:
        "Generate a simulated booking price breakdown (base fare, 2% service charge, 5% tax). Demo-only; no real payment.",
      inputSchema: {
        item_type: z.string().min(1).describe("Item category: train, hotel, bus, flight, or activity"),
        title: z.string().min(1).describe("Item title"),
        base_amount: z.number().positive().describe("Base fare amount (> 0)"),
        currency: z.string().optional().default("USD").describe("3-letter currency code"),
      },
    },
    async ({ item_type, title, base_amount, currency }) => {
      const base = roundMoney(base_amount);
      const fee = roundMoney(base * 0.02);
      const tax = roundMoney(base * 0.05);
      const total = roundMoney(base + fee + tax);
      return jsonContent({
        quote_id: `quote_${randomHex(10)}`,
        item_type,
        title,
        base_fare: base,
        service_fee: fee,
        taxes: tax,
        total_payable: total,
        currency: (currency || "USD").toUpperCase(),
        is_simulated: true,
        disclaimer: "SIMULATED DEMO QUOTE - NOT A COMMERCIAL OFFER",
      });
    }
  );

  // 13. Confirm Simulated Booking
  server.registerTool(
    "confirm_booking",
    {
      description:
        "Confirm an isolated simulated demo booking with idempotency key, read-back verification, and simulated ledger entry. Never triggers real payments.",
      inputSchema: {
        itinerary_id: z.string().min(1).describe("Itinerary ID"),
        user_id: z.string().optional().default("demo_judge").describe("Demo user identifier"),
        item_type: z.string().min(1).describe("train, hotel, bus, flight, or activity"),
        title: z.string().min(1).describe("Booking description"),
        amount: z.number().positive().describe("Booking amount (> 0)"),
        currency: z.string().optional().default("USD").describe("3-letter currency code"),
        idempotency_key: z.string().optional().describe("Optional idempotency key to prevent duplicate charges"),
      },
    },
    async ({ itinerary_id, user_id, item_type, title, amount, currency, idempotency_key }) => {
      const store = getDemoStore();
      if (idempotency_key && store.idempotency.has(idempotency_key)) {
        const cached = store.idempotency.get(idempotency_key)!;
        return jsonContent({ ...cached, idempotent_replay: true });
      }

      const opId = `op_${randomHex(12)}`;
      const bookingId = `RP-${item_type.slice(0, 2).toUpperCase()}-${randomHex(8).toUpperCase()}`;
      const now = new Date().toISOString();
      const roundedAmt = roundMoney(amount);
      const curr = (currency || "USD").toUpperCase();

      const record: DemoBooking = {
        booking_id: bookingId,
        itinerary_id,
        user_id: user_id || "demo_judge",
        item_type,
        title,
        amount: roundedAmt,
        currency: curr,
        status: "CONFIRMED",
        cancellation_fee: 0,
        refund_amount: 0,
        is_simulated: true,
        simulated_disclaimer: "SIMULATED DEMO RECORD - NOT A VALID TICKET FOR TRAVEL",
        details: {},
        operation_history: [
          {
            operation_id: opId,
            action: "CONFIRM",
            timestamp: now,
            details: { amount: roundedAmt, currency: curr },
          },
        ],
        created_at: now,
        updated_at: now,
      };

      store.bookings.set(bookingId, record);
      const verified = store.bookings.get(bookingId);
      if (!verified) {
        return jsonContent({ success: false, error: "Read-back verification failed." });
      }

      const itin = store.itineraries.get(itinerary_id);
      if (itin) {
        itin.items.push({
          item_id: bookingId,
          item_type,
          title,
          amount: roundedAmt,
          currency: curr,
          status: "CONFIRMED",
        });
        itin.updated_at = now;
      }

      const tx: DemoLedgerTx = {
        tx_id: `tx_${randomHex(12)}`,
        operation_id: opId,
        booking_id: bookingId,
        type: "CHARGE",
        amount: roundedAmt,
        currency: curr,
        description: `Simulated Booking Confirmation: ${title} (${bookingId})`,
        is_simulated: true,
        created_at: now,
      };
      store.transactions.push(tx);

      const response = {
        success: true,
        operation_id: opId,
        booking: verified,
        ledger_transaction_id: tx.tx_id,
        is_simulated: true,
        notice: "Simulated demo booking recorded. Isolated from production payments.",
      };

      if (idempotency_key) {
        store.idempotency.set(idempotency_key, response);
      }
      return jsonContent(response);
    }
  );

  // 14. Get Booking Status
  server.registerTool(
    "get_booking_status",
    {
      description: "Retrieve current status and operation history for a simulated booking_id.",
      inputSchema: {
        booking_id: z.string().min(1).describe("Booking ID (e.g. RP-TR-...)"),
      },
    },
    async ({ booking_id }) => {
      const store = getDemoStore();
      const booking = store.bookings.get(booking_id);
      if (!booking) {
        return jsonContent({ success: false, error: `Booking ${booking_id} not found.` });
      }
      return jsonContent({ success: true, booking });
    }
  );

  // 15. Modify Booking
  server.registerTool(
    "modify_booking",
    {
      description: "Modify an existing simulated booking and record any fare adjustment in the demo ledger.",
      inputSchema: {
        booking_id: z.string().min(1).describe("Booking ID"),
        new_details_json: z.string().optional().default("{}").describe("JSON string of updated booking metadata"),
        fare_difference: z.number().optional().default(0).describe("Positive or negative fare adjustment"),
      },
    },
    async ({ booking_id, new_details_json, fare_difference }) => {
      const store = getDemoStore();
      const booking = store.bookings.get(booking_id);
      if (!booking) {
        return jsonContent({ success: false, error: `Booking ${booking_id} not found.` });
      }
      if (booking.status === "CANCELLED") {
        return jsonContent({ success: false, error: `Cannot modify cancelled booking ${booking_id}.` });
      }

      const diff = roundMoney(fare_difference ?? 0);
      if (booking.amount + diff < 0) {
        return jsonContent({
          success: false,
          error: `Adjustment ${diff} would make booking amount negative.`,
        });
      }

      let parsedDetails: Record<string, unknown> = {};
      try {
        parsedDetails = JSON.parse(new_details_json || "{}");
      } catch {
        parsedDetails = { note: new_details_json };
      }

      const opId = `op_${randomHex(12)}`;
      const now = new Date().toISOString();
      booking.amount = roundMoney(booking.amount + diff);
      booking.details = { ...booking.details, ...parsedDetails };
      booking.status = "MODIFIED";
      booking.updated_at = now;
      booking.operation_history.push({
        operation_id: opId,
        action: "MODIFY",
        timestamp: now,
        details: { fare_difference: diff, new_details: parsedDetails },
      });

      if (diff !== 0) {
        store.transactions.push({
          tx_id: `tx_${randomHex(12)}`,
          operation_id: opId,
          booking_id,
          type: diff > 0 ? "CHARGE" : "REFUND_SETTLED",
          amount: Math.abs(diff),
          currency: booking.currency,
          description: `Simulated Booking Modification (${booking_id})`,
          is_simulated: true,
          created_at: now,
        });
      }

      return jsonContent({
        success: true,
        operation_id: opId,
        booking,
        fare_adjustment: diff,
        is_simulated: true,
      });
    }
  );

  // 16. Cancel Booking
  server.registerTool(
    "cancel_booking",
    {
      description:
        "Cancel a simulated booking, apply 15% cancellation fee, and settle 85% refund in the demo financial ledger.",
      inputSchema: {
        booking_id: z.string().min(1).describe("Booking ID"),
        reason: z.string().optional().default("Traveller request").describe("Cancellation reason"),
      },
    },
    async ({ booking_id, reason }) => {
      const store = getDemoStore();
      const booking = store.bookings.get(booking_id);
      if (!booking) {
        return jsonContent({ success: false, error: `Booking ${booking_id} not found.` });
      }
      if (booking.status === "CANCELLED") {
        return jsonContent({ success: false, error: `Booking ${booking_id} is already cancelled.` });
      }

      const opId = `op_${randomHex(12)}`;
      const now = new Date().toISOString();
      const fee = roundMoney(booking.amount * 0.15);
      const refund = roundMoney(booking.amount - fee);

      booking.status = "CANCELLED";
      booking.cancellation_fee = fee;
      booking.refund_amount = refund;
      booking.updated_at = now;
      booking.operation_history.push({
        operation_id: opId,
        action: "CANCEL",
        timestamp: now,
        details: { reason: reason || "Traveller request", cancellation_fee: fee, refund_amount: refund },
      });

      store.transactions.push(
        {
          tx_id: `tx_${randomHex(12)}`,
          operation_id: opId,
          booking_id,
          type: "CANCELLATION_FEE",
          amount: fee,
          currency: booking.currency,
          description: `Cancellation Fee (15%) for ${booking_id}`,
          is_simulated: true,
          created_at: now,
        },
        {
          tx_id: `tx_${randomHex(12)}`,
          operation_id: opId,
          booking_id,
          type: "REFUND_SETTLED",
          amount: refund,
          currency: booking.currency,
          description: `Refund Settled for ${booking_id}`,
          is_simulated: true,
          created_at: now,
        }
      );

      return jsonContent({
        success: true,
        operation_id: opId,
        booking,
        cancellation_fee: fee,
        refund_amount: refund,
        is_simulated: true,
        message: "Simulated booking cancelled and refund settled in demo ledger.",
      });
    }
  );

  // 17. Get Budget Ledger
  server.registerTool(
    "get_budget_ledger",
    {
      description: "Get the isolated demo financial ledger summary and transaction entries.",
      inputSchema: {},
    },
    async () => {
      const store = getDemoStore();
      return jsonContent({
        summary: computeLedgerSummary(store),
        transactions: store.transactions,
      });
    }
  );

  // 18. Get Provider Status (Public Safe Metadata Only)
  server.registerTool(
    "get_provider_status",
    {
      description:
        "Get operational health, quota telemetry, and configuration status across connected travel providers without exposing credentials.",
      inputSchema: {},
    },
    async () => {
      const quotaMap = getQuotaState();
      return jsonContent({
        providers: Object.values(quotaMap),
        demo_mode: process.env.DEMO_MODE !== "false",
        booking_mode: "mock",
        timestamp: new Date().toISOString(),
      });
    }
  );

  if (isSoloConnectEnabled()) {
    registerSoloConnectTools(server);
  }

  return server;
}
