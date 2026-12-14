import { NextResponse } from "next/server";
import gvmcWards from "@/lib/data/gvmc-wards.json";
import { checkRateLimit, getClientIp } from "@/lib/auth/serverAuth";

export async function GET(req: Request) {
  const rl = checkRateLimit(`geocode:${getClientIp(req)}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many location lookups. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const { searchParams } = new URL(req.url);
  const queryText = searchParams.get("q")?.trim() || "";
  const latStr = searchParams.get("lat");
  const lngStr = searchParams.get("lng");

  // Mode 1: Forward landmark / place search
  if (queryText.length >= 3) {
    try {
      const nominatimUrl = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(
        queryText
      )}`;
      const res = await fetch(nominatimUrl, {
        headers: {
          "User-Agent": "JanVoice-Civic-Platform/1.0 (civic-stabilization)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(5500),
      });
      if (!res.ok) {
        return NextResponse.json({ results: [], failed: true });
      }
      const raw = (await res.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
      }>;
      const results = (Array.isArray(raw) ? raw : [])
        .map((item) => ({
          label: String(item.display_name || ""),
          lat: Number(item.lat),
          lng: Number(item.lon),
        }))
        .filter((r) => Boolean(r.label) && Number.isFinite(r.lat) && Number.isFinite(r.lng));
      return NextResponse.json({ results, failed: false });
    } catch {
      return NextResponse.json({ results: [], failed: true });
    }
  }

  // Mode 2: Reverse geocoding coordinates -> address (never fabricating streets or wards on failure)
  const lat = Number(latStr);
  const lng = Number(lngStr);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
    return NextResponse.json({ error: "Valid lat and lng or q query required." }, { status: 400 });
  }

  let formattedAddress: string | null = null;
  const googleMapsKey = (process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "").trim();

  if (googleMapsKey && !googleMapsKey.includes("your_")) {
    try {
      const gUrl = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(
        googleMapsKey
      )}`;
      const gRes = await fetch(gUrl, { signal: AbortSignal.timeout(4500) });
      if (gRes.ok) {
        const gJson = (await gRes.json()) as {
          status?: string;
          results?: Array<{ formatted_address?: string }>;
        };
        if (gJson.status === "OK" && gJson.results?.[0]?.formatted_address) {
          formattedAddress = gJson.results[0].formatted_address;
        }
      }
    } catch {
      // Fallback cleanly to Nominatim
    }
  }

  if (!formattedAddress) {
    try {
      const nUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
      const nRes = await fetch(nUrl, {
        headers: {
          "User-Agent": "JanVoice-Civic-Platform/1.0 (civic-stabilization)",
          Accept: "application/json",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (nRes.ok) {
        const nJson = (await nRes.json()) as { display_name?: string };
        if (nJson.display_name) {
          formattedAddress = nJson.display_name;
        }
      }
    } catch {
      // Retain failed=true honestly
    }
  }

  if (!formattedAddress) {
    return NextResponse.json({
      formattedAddress: null,
      suggestedWard: null,
      failed: true,
    });
  }

  let suggestedWard: string | null = null;
  const lower = formattedAddress.toLowerCase();
  for (const w of gvmcWards) {
    if (w.wardNumber === "other") continue;
    const hit = w.localities.some((loc) => lower.includes(loc.toLowerCase()));
    if (hit || lower.includes(w.wardName.toLowerCase())) {
      suggestedWard = w.wardNumber;
      break;
    }
  }

  return NextResponse.json({
    formattedAddress,
    suggestedWard,
    failed: false,
  });
}
