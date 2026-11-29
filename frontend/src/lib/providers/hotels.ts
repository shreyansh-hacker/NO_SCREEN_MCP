/**
 * RailPilot AI - Hotel Provider Integration (Next.js Server-side)
 * StayingAPI (api.stayingapi.com) - Read-only live accommodation search. Zero mock hotels.
 */

import { recordProviderCall } from "./quotaTracker";

export interface StayItem {
  listing_id: string;
  source_platform: string;
  name: string;
  city: string;
  rating: number;
  review_count: number;
  price_per_night: number;
  currency: string;
  external_booking_url: string;
  amenities: string[];
  is_available: boolean;
  image_url?: string;
}

export async function searchStays(
  location: string,
  checkIn: string,
  checkOut: string,
  guests: number = 1
): Promise<{ success: boolean; data: StayItem[]; provider: string; error?: string }> {
  const apiKey = process.env.STAYINGAPI_KEY || "";
  const city = location.trim();
  const cIn = checkIn || new Date(Date.now() + 86400000 * 2).toISOString().split("T")[0];
  const cOut = checkOut || new Date(Date.now() + 86400000 * 4).toISOString().split("T")[0];

  if (!apiKey) {
    return {
      success: false,
      data: [],
      provider: "StayingAPI",
      error: "STAYINGAPI_KEY not configured.",
    };
  }

  try {
    const startT = Date.now();
    const url = `https://api.stayingapi.com/v1/search?location=${encodeURIComponent(city)}&checkIn=${cIn}&checkOut=${cOut}&guests=${guests}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
        "User-Agent": "RailPilotAI/1.0",
      },
    });
    const latency = Date.now() - startT;
    recordProviderCall("stayingapi", res.status, res.headers, null, latency);

    if (res.status === 202) {
      const payload = await res.json();
      const jobId = payload?.data?.jobId;
      if (jobId) {
        for (let attempt = 0; attempt < 4; attempt++) {
          await new Promise((r) => setTimeout(r, 1100));
          const pollRes = await fetch(`https://api.stayingapi.com/v1/jobs/${jobId}`, {
            headers: { Authorization: `Bearer ${apiKey}` },
          });
          if (pollRes.ok) {
            const pollData = await pollRes.json();
            const status = String(pollData?.status || "").toUpperCase();
            if (status === "COMPLETED" || status === "DONE") {
              const results = pollData?.result || pollData?.data || [];
              if (results.length > 0) {
                const normalized: StayItem[] = results.slice(0, 6).map((item: any) => {
                  const platform = item.source_platform || item.platform || "Booking.com";
                  const lid = item.listing_id || item.id || "stay_001";
                  return {
                    listing_id: String(lid),
                    source_platform: platform,
                    name: item.name || "Hotel",
                    city: item.city || city,
                    rating: Number(item.rating || 4.5),
                    review_count: Number(item.review_count || 0),
                    price_per_night: Number(item.price_per_night || item.price || 0),
                    currency: item.currency || "USD",
                    external_booking_url:
                      item.booking_url ||
                      `https://www.${platform.toLowerCase().replace(/\s+/g, "")}.com/hotel/${lid}`,
                    amenities: item.amenities || [],
                    is_available: true,
                  };
                });
                return { success: true, data: normalized, provider: "StayingAPI (Live)" };
              }
            }
          }
        }
      }
    } else if (res.ok) {
      const payload = await res.json();
      const raw = payload?.data || payload?.listings || [];
      if (raw.length > 0) {
        const normalized: StayItem[] = raw.slice(0, 6).map((item: any) => {
          const platform = item.source_platform || item.platform || "Booking.com";
          const lid = item.listing_id || item.id || "stay_001";
          return {
            listing_id: String(lid),
            source_platform: platform,
            name: item.name || "Hotel",
            city: item.city || city,
            rating: Number(item.rating || 4.5),
            review_count: Number(item.review_count || 0),
            price_per_night: Number(item.price_per_night || item.price || 0),
            currency: item.currency || "USD",
            external_booking_url:
              item.booking_url ||
              `https://www.${platform.toLowerCase().replace(/\s+/g, "")}.com/hotel/${lid}`,
            amenities: item.amenities || [],
            is_available: true,
          };
        });
        return { success: true, data: normalized, provider: "StayingAPI (Live)" };
      }
    }
  } catch (e: any) {
    console.warn("StayingAPI query error:", e?.message);
  }

  return {
    success: false,
    data: [],
    provider: "StayingAPI (Live)",
    error: `No live accommodations returned for ${city} right now.`,
  };
}
