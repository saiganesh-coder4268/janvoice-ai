"use client";

import { APIProvider, Map, AdvancedMarker, Pin } from "@vis.gl/react-google-maps";
import { useState } from "react";
import { useLiveComplaints } from "@/lib/hooks/useLiveComplaints";

export function GISMap() {
  const { complaints } = useLiveComplaints();
  const [zoom, setZoom] = useState(13);
  const [center, setCenter] = useState({ lat: 17.6868, lng: 83.2185 });
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  if (!apiKey) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 text-sm text-muted-foreground">
        Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY to enable interactive map view.
      </div>
    );
  }

  return (
    <div className="w-full h-full relative">
      <APIProvider apiKey={apiKey}>
        <Map
          zoom={zoom}
          center={center}
          onCameraChanged={(ev) => {
            setZoom(ev.detail.zoom);
            setCenter(ev.detail.center);
          }}
          mapId="DEMO_MAP_ID"
          colorScheme="DARK"
          disableDefaultUI={true}
        >
          {complaints.map((c, idx) => {
            const lat = Number(c.location?.lat);
            const lng = Number(c.location?.lng);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
              return null;
            }
            const score = Number(c.priorityScore) || 0;
            return (
              <AdvancedMarker key={c.id || `gis-${idx}`} position={{ lat, lng }}>
                <Pin
                  background={
                    c.status === "resolved"
                      ? "#00FF40"
                      : score >= 70
                        ? "#ef4444"
                        : score >= 45
                          ? "#f97316"
                          : "#a855f7"
                  }
                  borderColor="#0B1118"
                  glyphColor="#fff"
                />
              </AdvancedMarker>
            );
          })}
        </Map>
      </APIProvider>
    </div>
  );
}
