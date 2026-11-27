# Model Context Protocol (MCP) Tools Catalog

The RailPilot AI MCP Server exposes 24 typed tools over Streamable HTTP:

### Railway Tools
1. `search_trains(from_station, to_station, travel_date)`: Search direct trains.
2. `get_train_schedule(train_number)`: Stop-by-stop timetable with halt durations.
3. `get_train_status(train_number, start_date)`: Live running status (RailCore plan).
4. `find_split_routes(from_station, to_station, travel_date)`: Graph-based junction split routes.

### Hotel Tools
5. `search_stays(destination, check_in, check_out, guests)`: Multi-platform search with external booking links.
6. `check_stay_availability(listing_id, platform, check_in, check_out)`: Live listing availability.
7. `compare_stay_prices(query, check_in, check_out)`: Price comparison across Booking.com, Airbnb, Agoda, Expedia.
8. `get_stay_details(platform, listing_id)`: Detailed property amenities and booking links.
9. `get_stay_reviews(platform, listing_id, page)`: Guest reviews and ratings.

### Weather & Currency Tools
10. `get_weather_forecast(destination, travel_date)`: Current weather & 7-day forecast.
11. `convert_currency(amount, from_currency, to_currency)`: Decimal financial conversion.
12. `get_supported_currencies()`: List of supported currency codes.

### Itinerary Tools
13. `create_itinerary(title, origin, destination, start_date, end_date, budget_limit, currency)`: Create multi-modal trip.
14. `get_itinerary(itinerary_id)`: Retrieve itinerary details.
15. `modify_itinerary(itinerary_id, title, budget_limit)`: Update itinerary parameters.

### Booking Tools (Simulation Protected)
16. `get_booking_quote(item_type, title, base_amount, currency)`: Pre-booking price breakdown.
17. `confirm_booking(itinerary_id, user_id, item_type, title, amount, currency, idempotency_key)`: Confirm simulated booking.
18. `get_booking_status(booking_id)`: Retrieve booking state and operation audit trail.
19. `modify_booking(booking_id, new_details_json, fare_difference)`: Update booking record.
20. `cancel_booking(booking_id, reason)`: Cancel booking, apply 15% cancellation fee, and settle refund.

### Ledger & Provider Management Tools
21. `get_budget_ledger()`: Total charges, fees, refunds, and remaining budget.
22. `get_provider_status()`: Health checks and circuit breaker states across all 8 providers.
23. `search_flights(origin, destination, departure_date)`: Flight search adapter (is_mock=True).
24. `search_buses(origin, destination, travel_date)`: Bus search adapter (is_mock=True).
