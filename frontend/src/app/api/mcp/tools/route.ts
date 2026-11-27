import { NextResponse } from "next/server";

export const MCP_TOOLS_LIST = [
  { name: "search_trains", description: "Search direct train services between stations", category: "Railway" },
  { name: "get_train_schedule", description: "Timetable, stops, and halt durations", category: "Railway" },
  { name: "get_train_status", description: "Live train running status and delays", category: "Railway" },
  { name: "find_split_routes", description: "Graph-based split routes with intermediate layovers", category: "Railway" },
  { name: "resolve_stations", description: "Fuzzy station search with GPS coordinates via RailCore", category: "Railway" },
  { name: "track_live_train", description: "Live GPS location, speed, and stop-by-stop telemetry", category: "Railway" },
  { name: "plan_multimodal_journey", description: "Multi-plan 3D route comparison (Rail, Split-Rail, Bus DEMO)", category: "Routing" },
  { name: "search_stays", description: "Search hotels and accommodation across platforms", category: "Hotels" },
  { name: "check_stay_availability", description: "Check room availability on host platform", category: "Hotels" },
  { name: "compare_stay_prices", description: "Compare prices across platforms (Booking, Airbnb, Agoda)", category: "Hotels" },
  { name: "get_stay_details", description: "Property amenities, images, and booking links", category: "Hotels" },
  { name: "get_stay_reviews", description: "Guest reviews and ratings", category: "Hotels" },
  { name: "get_weather_forecast", description: "7-day daily forecast and current temperature", category: "Weather" },
  { name: "convert_currency", description: "Convert currency amounts using reference rates", category: "Currency" },
  { name: "get_supported_currencies", description: "List of supported currency codes", category: "Currency" },
  { name: "create_itinerary", description: "Create persistent travel itinerary", category: "Itinerary" },
  { name: "get_itinerary", description: "Retrieve travel itinerary by ID", category: "Itinerary" },
  { name: "modify_itinerary", description: "Update itinerary segments and budget", category: "Itinerary" },
  { name: "get_booking_quote", description: "Transparent price breakdown before simulated booking", category: "Booking" },
  { name: "confirm_booking", description: "Confirm simulated booking with idempotency read-back", category: "Booking" },
  { name: "get_booking_status", description: "Retrieve booking status and audit trail", category: "Booking" },
  { name: "modify_booking", description: "Modify simulated booking and record ledger adjustment", category: "Booking" },
  { name: "cancel_booking", description: "Cancel booking, calculate fee, and settle refund in ledger", category: "Booking" },
  { name: "get_budget_ledger", description: "Financial ledger balance and transaction entries", category: "Budget" },
  { name: "get_provider_status", description: "Operational health and circuit breaker states", category: "Management" },
  { name: "search_flights", description: "Flight search adapter (Future integration)", category: "Flights" },
  { name: "search_buses", description: "Bus search adapter (Future integration)", category: "Buses" },
];

export async function GET() {
  return NextResponse.json({
    tools: MCP_TOOLS_LIST,
    total: MCP_TOOLS_LIST.length,
    mcp_protocol: "2.x",
    streamable_http: true,
  });
}
