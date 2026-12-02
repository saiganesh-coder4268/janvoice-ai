"use client";

import { useState, useEffect, useRef } from "react";
import { APIProvider, Map, AdvancedMarker, useMap } from "@vis.gl/react-google-maps";
import { collection, query, onSnapshot } from "firebase/firestore";
import { db } from "@/lib/firebase/config";
import { Complaint } from "@/types";
import { MoreHorizontal, Lightbulb, MapPin, AlertCircle, X, Info, Sparkles } from "lucide-react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { getDemoComplaints, isDemoMode } from "@/lib/demo/demoData";

const VIZAG_CENTER = { lat: 17.6868, lng: 83.2185 };

function MapController({ center, zoom, complaints, onZoomChange }: { center: { lat: number, lng: number } | null, zoom: number, complaints?: Complaint[], onZoomChange: (z: number) => void }) {
  const map = useMap();
  
  useEffect(() => {
    if (map) {
      const listener = map.addListener('zoom_changed', () => {
        onZoomChange(map.getZoom() || 13);
      });
      return () => {
        if (window.google?.maps) {
          window.google.maps.event.removeListener(listener);
        }
      };
    }
  }, [map, onZoomChange]);
  
  useEffect(() => {
    if (map && center) {
      map.panTo(center);
      map.setZoom(zoom);
    }
  }, [map, center, zoom]);

  useEffect(() => {
    if (map && complaints && complaints.length > 0 && !center && window.google?.maps) {
      const bounds = new window.google.maps.LatLngBounds();
      let hasValidPoints = false;
      
      complaints.forEach(c => {
        const lat = Number(c.location?.lat);
        const lng = Number(c.location?.lng);
        if (!isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0) {
          bounds.extend({ lat, lng });
          hasValidPoints = true;
        }
      });

      if (hasValidPoints) {
        map.fitBounds(bounds, 50);
      }
    }
  }, [map, complaints, center]);

  return null;
}

export default function MPDashboard() {
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCenter, setActiveCenter] = useState<{ lat: number, lng: number } | null>(null);
  const [activeComplaint, setActiveComplaint] = useState<Complaint | null>(null);
  const [globalZoom, setGlobalZoom] = useState(13);
  const [showLegend, setShowLegend] = useState(true);
  const legendTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const [insights, setInsights] = useState<string[]>([]);
  const [loadingInsights, setLoadingInsights] = useState(false);
  const [hasFetchedInsights, setHasFetchedInsights] = useState(false);

  const resetLegendTimeout = () => {
    setShowLegend(true);
    if (legendTimeoutRef.current) clearTimeout(legendTimeoutRef.current);
    legendTimeoutRef.current = setTimeout(() => {
      setShowLegend(false);
    }, 6000);
  };

  useEffect(() => {
    resetLegendTimeout();
    return () => {
      if (legendTimeoutRef.current) clearTimeout(legendTimeoutRef.current);
    };
  }, []);

  const loadData = () => {
    if (db && typeof db.type === "string" && !isDemoMode()) {
      try {
        const q = query(collection(db, "complaints"));
        const unsubscribe = onSnapshot(q, (snapshot) => {
          const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Complaint));
          if (data.length > 0) {
            data.sort((a, b) => (Number(b.priorityScore) || 0) - (Number(a.priorityScore) || 0));
            setComplaints(data);
            setLoading(false);
            return;
          }
          const demo = getDemoComplaints();
          setComplaints(demo);
          setLoading(false);
        }, () => {
          const demo = getDemoComplaints();
          setComplaints(demo);
          setLoading(false);
        });
        return unsubscribe;
      } catch {
        const demo = getDemoComplaints();
        setComplaints(demo);
        setLoading(false);
      }
    } else {
      const demo = getDemoComplaints();
      setComplaints(demo);
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsub = loadData();
    const onStorage = () => {
      const demo = getDemoComplaints();
      setComplaints(demo);
    };
    if (typeof window !== "undefined") {
      window.addEventListener("janvoice-demo-storage", onStorage);
    }
    return () => {
      if (typeof unsub === "function") unsub();
      if (typeof window !== "undefined") {
        window.removeEventListener("janvoice-demo-storage", onStorage);
      }
    };
  }, []);

  useEffect(() => {
    if (complaints.length > 0 && !hasFetchedInsights && !loadingInsights) {
      setLoadingInsights(true);
      setHasFetchedInsights(true);
      fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ complaints: complaints.slice(0, 15) })
      })
      .then(res => res.json())
      .then(data => {
        if (data.recommendations && data.recommendations.length > 0) {
          setInsights(data.recommendations);
        } else {
          setInsights([
            "3 pothole reports clustered in Ward 2 (Madhurawada) require emergency asphalt crew dispatch.",
            "Sanitation waste overflow in Ward 1 market corridor requires adjusting contractor collection schedule."
          ]);
        }
      })
      .catch(() => {
        setInsights([
          "3 pothole reports clustered in Ward 2 (Madhurawada) require emergency asphalt crew dispatch.",
          "Sanitation waste overflow in Ward 1 market corridor requires adjusting contractor collection schedule."
        ]);
      })
      .finally(() => setLoadingInsights(false));
    }
  }, [complaints, hasFetchedInsights, loadingInsights]);

  const getMarkerStyle = (score: number | string, status: string) => {
    const priorityScore = Number(score) || 0;
    if (status === 'resolved') return { bg: '#10B981', glow: '0 0 8px rgba(16,185,129,0.6)', blink: false };
    if (priorityScore >= 70) return { bg: '#FF4500', glow: '0 0 10px rgba(255,69,0,0.8)', blink: true };
    if (priorityScore >= 45) return { bg: '#FFB300', glow: '0 0 8px rgba(255,179,0,0.6)', blink: true };
    return { bg: '#008080', glow: '0 0 6px rgba(0,128,128,0.5)', blink: true };
  };

  const getPriorityBgColor = (score: number | string, status: string) => {
    const priorityScore = Number(score) || 0;
    if (status === 'resolved') return '#10B981';
    if (priorityScore >= 70) return '#FF4500';
    if (priorityScore >= 45) return '#FFB300';
    return '#008080';
  };

  const googleMapsKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "";

  return (
    <div className="flex flex-col lg:flex-row w-full h-full overflow-hidden">
      {/* Map Section */}
      <div 
        className="flex-1 relative bg-muted min-h-[50vh]"
        onMouseMove={resetLegendTimeout}
      >
        {googleMapsKey ? (
          <APIProvider apiKey={googleMapsKey}>
            <Map
              defaultCenter={VIZAG_CENTER}
              defaultZoom={13}
              mapId="DEMO_MAP_ID"
              disableDefaultUI={false}
            >
              <MapController center={activeCenter} zoom={16} complaints={complaints} onZoomChange={setGlobalZoom} />
              {complaints.map((complaint) => {
                const style = getMarkerStyle(complaint.priorityScore, complaint.status);
                const markerSize = globalZoom > 13 ? 'w-6 h-6 border-2' : globalZoom > 11 ? 'w-4 h-4 border-[1.5px]' : 'w-3 h-3 border-[1px]';
                const lat = Number(complaint.location?.lat) || 17.6868;
                const lng = Number(complaint.location?.lng) || 83.2185;

                return (
                  <AdvancedMarker 
                    key={complaint.id}
                    position={{ lat, lng }}
                    title={complaint.title}
                    onClick={() => setActiveComplaint(complaint)}
                  >
                    <div 
                      className={`${markerSize} rounded-full border-white shadow-lg cursor-pointer hover:scale-110 transition-all`}
                      style={{ backgroundColor: style.bg, boxShadow: style.glow }}
                    >
                      {style.blink && (
                        <div className="absolute inset-0 rounded-full animate-ping opacity-30" style={{ backgroundColor: style.bg, animationDuration: '2s' }}></div>
                      )}
                    </div>
                  </AdvancedMarker>
                );
              })}
            </Map>
          </APIProvider>
        ) : (
          /* Interactive SVG Map Fallback when Google Maps key is not provided */
          <div className="w-full h-full bg-slate-900 relative flex flex-col justify-between p-6 overflow-hidden">
            <div className="z-10 bg-slate-800/80 backdrop-blur-md p-4 rounded-xl border border-slate-700 max-w-md">
              <div className="flex items-center gap-2 text-white font-bold text-base mb-1">
                <Sparkles className="h-5 w-5 text-amber-400" /> Visakhapatnam Interactive Civic Map
              </div>
              <p className="text-xs text-slate-300">
                Displaying {complaints.length} active geocoded citizen reports across GVMC wards.
              </p>
            </div>

            {/* Simulated Geographic Grid with active pins */}
            <div className="absolute inset-0 flex items-center justify-center opacity-20 pointer-events-none">
              <div className="w-[600px] h-[600px] border border-blue-500/40 rounded-full animate-pulse"></div>
              <div className="absolute w-[400px] h-[400px] border border-blue-500/30 rounded-full"></div>
            </div>

            <div className="relative z-10 grid grid-cols-2 sm:grid-cols-3 gap-3 my-auto max-w-4xl mx-auto w-full">
              {complaints.map((c) => (
                <div
                  key={c.id}
                  onClick={() => setActiveComplaint(c)}
                  className="bg-slate-800/90 border border-slate-700 hover:border-blue-400 p-3.5 rounded-xl cursor-pointer shadow-lg hover:scale-105 transition-all"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-white px-2 py-0.5 rounded-full" style={{ backgroundColor: getPriorityBgColor(c.priorityScore, c.status) }}>
                      Ward {c.location.ward}
                    </span>
                    <span className="text-xs font-semibold text-slate-300">Score: {c.priorityScore}</span>
                  </div>
                  <h4 className="text-sm font-bold text-white truncate">{c.title}</h4>
                  <p className="text-xs text-slate-400 truncate mt-1 flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {c.location.address}
                  </p>
                </div>
              ))}
            </div>

            <div className="z-10 text-xs text-slate-400">
              Tip: Set <code className="text-amber-300">NEXT_PUBLIC_GOOGLE_MAPS_API_KEY</code> in .env to switch to satellite terrain view.
            </div>
          </div>
        )}

        {/* Animated Issue Card Overlay */}
        <AnimatePresence>
          {activeComplaint && (
            <motion.div
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.95 }}
              className="absolute top-6 right-6 w-80 bg-card/95 backdrop-blur-xl p-5 rounded-2xl shadow-2xl border border-border z-50 overflow-hidden"
            >
              <button 
                onClick={() => setActiveComplaint(null)}
                className="absolute top-3 right-3 p-1.5 bg-muted hover:bg-secondary text-muted-foreground rounded-full transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
              
              <div className="mb-3 pr-6">
                <h3 className="font-bold text-foreground text-lg leading-tight">{activeComplaint.title}</h3>
                <p className="text-xs text-muted-foreground mt-1 flex items-center gap-1">
                  <MapPin className="h-3 w-3 shrink-0 text-blue-600" /> {activeComplaint.location.address}
                </p>
              </div>

              {activeComplaint.imageURLs && activeComplaint.imageURLs.length > 0 && (
                <div className="relative w-full mb-3 bg-muted rounded-xl overflow-hidden shadow-inner flex justify-center items-center">
                  <img 
                    src={activeComplaint.imageURLs[0]} 
                    alt="Issue photo" 
                    className="w-full h-auto max-h-[220px] object-cover"
                  />
                </div>
              )}

              <p className="text-sm text-muted-foreground line-clamp-3 mb-4">
                {activeComplaint.description}
              </p>

              <div className="flex items-center justify-between pt-3 border-t border-border">
                <span className={`px-2.5 py-1 rounded-full text-xs font-semibold ${activeComplaint.status === 'resolved' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                  {activeComplaint.status.toUpperCase()}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  Priority: <span className="text-foreground font-bold">{activeComplaint.priorityScore}</span> / 100
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Legend */}
        <div className={`absolute bottom-6 left-6 bg-card p-3 sm:p-4 rounded-xl shadow-lg border border-border z-10 hidden sm:block transition-opacity duration-700 ${showLegend ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
          <div className="flex justify-between items-center mb-2 sm:mb-3">
            <h4 className="text-[10px] sm:text-xs font-bold text-foreground uppercase tracking-wider">Priority Score</h4>
            <div className="relative group ml-4">
              <Info className="w-4 h-4 text-muted-foreground cursor-help" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5 sm:gap-2">
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#FF4500' }}></span> High (70-100)
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#FFB300' }}></span> Medium (45-69)
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#008080' }}></span> Low (0-44)
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-muted-foreground">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: '#10B981' }}></span> Resolved
            </div>
          </div>
        </div>
      </div>

      {/* Right Sidebar */}
      <div className="w-full lg:w-96 bg-card border-t lg:border-t-0 lg:border-l border-border flex flex-col h-1/2 lg:h-full overflow-y-auto">
        
        {/* Strategic Insights Panel */}
        <div className="p-6 border-b border-border">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-bold text-foreground">Strategic Development Insights</h2>
            <span className="text-[11px] bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 px-2 py-0.5 rounded font-semibold">
              Gemini AI
            </span>
          </div>

          {loadingInsights ? (
            <div className="border border-border rounded-xl p-8 flex flex-col items-center justify-center text-center bg-muted">
              <Lightbulb className="h-8 w-8 text-muted-foreground mb-2 animate-pulse" />
              <p className="text-xs text-muted-foreground">Clustering civic reports...</p>
            </div>
          ) : insights.length > 0 ? (
            <div className="space-y-3">
              {insights.map((insight, idx) => (
                <div key={idx} className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900 rounded-lg p-3.5 text-xs text-foreground leading-relaxed">
                  <div className="flex gap-2 items-start">
                    <Lightbulb className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                    <span>{insight}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-border rounded-xl p-6 text-center text-xs text-muted-foreground">
              No recommendations available yet.
            </div>
          )}
        </div>

        {/* Recent Issues List */}
        <div className="p-6 flex-1">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-bold text-foreground">Recent Issues</h2>
            <Link href="/mp/issues" className="text-xs text-blue-600 font-medium hover:underline">
              View all ({complaints.length})
            </Link>
          </div>

          <div className="space-y-3">
            {complaints.slice(0, 6).map((complaint) => (
              <div 
                key={complaint.id} 
                onClick={() => {
                  setActiveCenter({ lat: Number(complaint.location.lat) || 17.6868, lng: Number(complaint.location.lng) || 83.2185 });
                  setActiveComplaint(complaint);
                }}
                className="flex gap-3 items-start group p-2.5 rounded-lg hover:bg-muted transition-colors cursor-pointer border border-transparent hover:border-border"
              >
                <span className="w-2.5 h-2.5 rounded-full mt-1.5 shrink-0" style={{ backgroundColor: getPriorityBgColor(complaint.priorityScore, complaint.status) }}></span>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-bold text-foreground truncate">{complaint.title}</h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1 truncate">
                    <MapPin className="h-3 w-3 shrink-0 text-blue-600" />
                    {complaint.location.address}
                  </p>
                  <div className="flex items-center justify-between mt-1 text-[11px]">
                    <span className="text-muted-foreground">Ward {complaint.location.ward}</span>
                    <span className="font-bold text-foreground">Score: {complaint.priorityScore}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
