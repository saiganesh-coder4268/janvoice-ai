"use client";

import { useCallback, useRef, useState } from "react";
import { APIProvider, AdvancedMarker, Map } from "@vis.gl/react-google-maps";
import { AlertTriangle, CheckCircle2, Loader2, MapPin, Navigation, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocationSource } from "@/types";
import { useResolvedTheme, MapErrorBoundary } from "@/store/useUIStore";
import { InteractiveFallbackMap } from "@/components/maps/InteractiveFallbackMap";
import { getGoogleMapsApiKey, useGoogleMapsFailureGuard } from "@/lib/maps/config";

export interface SelectedLocationState {
  lat: number | null;
  lng: number | null;
  accuracyMeters?: number;
  locationSource: LocationSource;
  locationConfirmed: boolean;
}

interface SearchResultItem {
  label: string;
  lat: number;
  lng: number;
}

const DEFAULT_VIZAG_VIEW = { lat: 17.7168, lng: 83.2885 };

export function LocationPicker({
  value,
  address,
  ward,
  onLocationChange,
  onAddressDetected,
  onWardSuggested,
  labels,
}: {
  value: SelectedLocationState;
  address: string;
  ward: string;
  onLocationChange: (next: SelectedLocationState) => void;
  onAddressDetected: (formattedAddress: string) => void;
  onWardSuggested: (wardNumber: string) => void;
  labels: {
    useCurrentLocation: string;
  };
}) {
  const [locating, setLocating] = useState(false);
  const [reverseBusy, setReverseBusy] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [geoWarning, setGeoWarning] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<SearchResultItem[]>([]);
  const [showManualCoords, setShowManualCoords] = useState(false);
  const [manualLat, setManualLat] = useState("");
  const [manualLng, setManualLng] = useState("");

  const mapsApiKey = getGoogleMapsApiKey();
  const resolvedTheme = useResolvedTheme();
  const isDark = resolvedTheme === "dark";
  const pickerMapRef = useRef<HTMLDivElement>(null);
  const { failedReason, markRuntimeFailure, readyToken, markTilesLoaded } = useGoogleMapsFailureGuard(pickerMapRef, "location-picker");

  const reverseGeocode = useCallback(
    async (lat: number, lng: number) => {
      setReverseBusy(true);
      try {
        const res = await fetch(
          `/api/geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
        );
        if (!res.ok) throw new Error("Geocode HTTP error");
        const data = (await res.json()) as {
          formattedAddress?: string | null;
          suggestedWard?: string | null;
          failed?: boolean;
        };
        if (data.formattedAddress) {
          onAddressDetected(data.formattedAddress);
          if (data.suggestedWard) {
            onWardSuggested(data.suggestedWard);
          }
        } else {
          setGeoWarning(
            "Address lookup returned no street name for these coordinates. Please type a landmark or street description below."
          );
        }
      } catch {
        setGeoWarning(
          "Reverse address lookup is unavailable. Your exact GPS/pin coordinates are preserved — enter the nearest landmark below."
        );
      } finally {
        setReverseBusy(false);
      }
    },
    [onAddressDetected, onWardSuggested]
  );

  const handleUseGps = () => {
    setGeoError(null);
    setGeoWarning(null);
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeoError(
        "Geolocation is not supported by this browser. Search your landmark, click on the map, or enter coordinates manually."
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        setLocating(false);
        const lat = Number(position.coords.latitude);
        const lng = Number(position.coords.longitude);
        const accuracy =
          typeof position.coords.accuracy === "number" && Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : undefined;

        if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
          setGeoError("Device returned invalid coordinates. Please place the pin manually.");
          return;
        }

        if (accuracy !== undefined && accuracy > 100) {
          setGeoWarning(
            `GPS accuracy is currently coarse (±${accuracy}m). Zoom in on the map below and drag the pin to the exact spot before confirming.`
          );
        }

        onLocationChange({
          lat,
          lng,
          accuracyMeters: accuracy,
          locationSource: "gps",
          locationConfirmed: false,
        });
        await reverseGeocode(lat, lng);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            "Location permission was denied. Allow location access in browser settings or pick your location via search/map pin below."
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            "GPS signal timed out. Try again outdoors or place the pin directly on the map below."
          );
        } else {
          setGeoError(
            "Device location is currently unavailable. Use landmark search or map pin placement instead."
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 0,
      }
    );
  };

  const handlePlaceSearch = async () => {
    const q = searchQuery.trim();
    if (q.length < 3) {
      setGeoError("Type at least 3 characters to search a street or landmark.");
      return;
    }
    setGeoError(null);
    setGeoWarning(null);
    setSearching(true);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { results?: SearchResultItem[]; failed?: boolean };
      const list = Array.isArray(data.results) ? data.results : [];
      setSearchResults(list);
      if (list.length === 0) {
        setGeoWarning("No matching places found. Try a broader locality name or click directly on the map.");
      }
    } catch {
      setGeoError("Location search failed. Use the map pin or manual fields below.");
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = async (item: SearchResultItem) => {
    setSearchResults([]);
    setSearchQuery(item.label);
    onAddressDetected(item.label);
    onLocationChange({
      lat: item.lat,
      lng: item.lng,
      locationSource: "search",
      locationConfirmed: false,
    });
    await reverseGeocode(item.lat, item.lng);
  };

  const handlePinPick = async (lat: number, lng: number) => {
    setGeoError(null);
    setGeoWarning(null);
    onLocationChange({
      lat,
      lng,
      locationSource: "pin",
      locationConfirmed: false,
    });
    await reverseGeocode(lat, lng);
  };

  const applyManualCoordinates = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180 || (lat === 0 && lng === 0)) {
      setGeoError("Enter valid non-zero latitude (-90..90) and longitude (-180..180).");
      return;
    }
    setGeoError(null);
    onLocationChange({
      lat,
      lng,
      locationSource: "manual",
      locationConfirmed: false,
    });
    void reverseGeocode(lat, lng);
  };

  const mapCenter =
    value.lat !== null && value.lng !== null
      ? { lat: value.lat, lng: value.lng }
      : DEFAULT_VIZAG_VIEW;

  const canConfirm =
    value.lat !== null &&
    value.lng !== null &&
    address.trim().length >= 5 &&
    Boolean(ward);

  return (
    <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-4">
      {/* Controls Row */}
      <div className="flex flex-col sm:flex-row gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={handleUseGps}
          disabled={locating}
          className="gap-2 border-border text-foreground hover:bg-muted shrink-0"
        >
          {locating ? (
            <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          ) : (
            <Navigation className="h-4 w-4 text-blue-600" />
          )}
          <span>{locating ? "Detecting GPS…" : labels.useCurrentLocation}</span>
        </Button>

        <div className="flex flex-1 gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handlePlaceSearch();
                }
              }}
              placeholder="Search street, school, or landmark…"
              className="w-full h-9 pl-8 pr-3 text-sm rounded-lg border border-border bg-background text-foreground focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={() => void handlePlaceSearch()}
            disabled={searching}
            className="h-9 px-3 text-xs shrink-0"
          >
            {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Find"}
          </Button>
        </div>
      </div>

      {searchResults.length > 0 && (
        <div className="rounded-lg border border-border bg-card divide-y divide-border max-h-40 overflow-y-auto shadow-sm">
          {searchResults.map((item, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => void handleSelectSearchResult(item)}
              className="w-full text-left px-3 py-2 text-xs hover:bg-muted transition-colors flex items-start gap-2 cursor-pointer"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
              <span className="text-foreground line-clamp-2">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {geoError && (
        <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{geoError}</span>
        </div>
      )}

      {geoWarning && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{geoWarning}</span>
        </div>
      )}

      {/* Interactive Pin Map (click or drag marker to fine-tune exact issue location) */}
      <div className="space-y-1.5">
        <div
          ref={pickerMapRef}
          className="h-52 w-full rounded-lg overflow-hidden border border-border relative bg-muted"
        >
          {(() => {
            const pickerFallback = (
              <InteractiveFallbackMap
                isDark={isDark}
                initialCenter={mapCenter}
                initialZoom={value.lat !== null ? 15 : 12}
                pickMode
                pickedPosition={
                  value.lat !== null && value.lng !== null
                    ? { lat: value.lat, lng: value.lng }
                    : null
                }
                onPickPosition={(lat, lng) => void handlePinPick(lat, lng)}
                failureReason={failedReason}
              />
            );
            return (
              <>
                {mapsApiKey && (
                  <MapErrorBoundary fallback={null} onError={markRuntimeFailure}>
                    <div
                      className={
                        failedReason
                          ? "absolute inset-0 invisible pointer-events-none select-none overflow-hidden"
                          : "w-full h-full"
                      }
                      aria-hidden={Boolean(failedReason)}
                    >
                      <APIProvider apiKey={mapsApiKey}>
                        <Map
                          center={mapCenter}
                          zoom={value.lat !== null ? 16 : 12}
                          mapId="DEMO_MAP_ID"
                          colorScheme={isDark ? "DARK" : "LIGHT"}
                          gestureHandling="greedy"
                          disableDefaultUI={false}
                          onTilesLoaded={() => markTilesLoaded("picker")}
                          onClick={(ev) => {
                            const latLng = ev.detail?.latLng;
                            if (latLng && typeof latLng.lat === "number" && typeof latLng.lng === "number") {
                              void handlePinPick(latLng.lat, latLng.lng);
                            }
                          }}
                        >
                          {readyToken === "picker" && value.lat !== null && value.lng !== null && (
                            <AdvancedMarker
                              position={{ lat: value.lat, lng: value.lng }}
                              draggable
                              onDragEnd={(ev) => {
                                const latLng = ev.latLng;
                                if (latLng) {
                                  const lat = typeof latLng.lat === "function" ? latLng.lat() : Number(latLng.lat);
                                  const lng = typeof latLng.lng === "function" ? latLng.lng() : Number(latLng.lng);
                                  if (Number.isFinite(lat) && Number.isFinite(lng)) {
                                    void handlePinPick(lat, lng);
                                  }
                                }
                              }}
                            >
                              <div className="w-6 h-6 rounded-full bg-blue-600 border-2 border-white shadow-lg flex items-center justify-center">
                                <span className="w-2 h-2 rounded-full bg-white" />
                              </div>
                            </AdvancedMarker>
                          )}
                        </Map>
                      </APIProvider>
                    </div>
                  </MapErrorBoundary>
                )}
                {(!mapsApiKey || failedReason) && (
                  <div className="absolute inset-0 z-[5]">
                    {pickerFallback}
                  </div>
                )}
              </>
            );
          })()}
        </div>
        <p className="text-[11px] text-muted-foreground">
          Click anywhere on the map or drag the blue pin to adjust the exact issue spot.
        </p>
      </div>

      {/* Coordinate & Accuracy Telemetry + Explicit Confirm Button */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
        <div className="flex flex-wrap items-center gap-2 text-muted-foreground font-mono">
          {value.lat !== null && value.lng !== null ? (
            <>
              <span>
                {value.lat.toFixed(5)}, {value.lng.toFixed(5)}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-muted text-foreground uppercase text-[10px]">
                {value.locationSource}
              </span>
              {value.accuracyMeters !== undefined && (
                <span>±{value.accuracyMeters}m</span>
              )}
              {reverseBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />}
            </>
          ) : (
            <span className="text-amber-700 dark:text-amber-300 font-sans">
              No GPS or map pin set yet — detect GPS, search, or click the map.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setShowManualCoords((s) => {
                const next = !s;
                if (next && value.lat !== null && value.lng !== null) {
                  setManualLat(value.lat.toFixed(5));
                  setManualLng(value.lng.toFixed(5));
                }
                return next;
              });
            }}
            className="text-[11px] text-muted-foreground hover:text-foreground underline cursor-pointer"
          >
            {showManualCoords ? "Hide manual coords" : "Enter coordinates"}
          </button>

          <button
            type="button"
            disabled={!canConfirm}
            onClick={() =>
              onLocationChange({
                ...value,
                locationConfirmed: true,
              })
            }
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              value.locationConfirmed
                ? "bg-emerald-600 text-white border-emerald-600"
                : "bg-blue-600 text-white border-blue-600 hover:bg-blue-700"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{value.locationConfirmed ? "Location Confirmed" : "Confirm Location"}</span>
          </button>
        </div>
      </div>

      {showManualCoords && (
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border">
          <input
            type="text"
            value={manualLat}
            onChange={(e) => setManualLat(e.target.value)}
            placeholder="Latitude (e.g. 17.7285)"
            className="px-2.5 py-1.5 text-xs rounded-md border border-border bg-background text-foreground font-mono"
          />
          <input
            type="text"
            value={manualLng}
            onChange={(e) => setManualLng(e.target.value)}
            placeholder="Longitude (e.g. 83.3150)"
            className="px-2.5 py-1.5 text-xs rounded-md border border-border bg-background text-foreground font-mono"
          />
          <Button type="button" variant="outline" size="sm" onClick={applyManualCoordinates}>
            Apply Pin
          </Button>
        </div>
      )}
    </div>
  );
}
