import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { LocateFixed, Navigation, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { getCurrentLocationOnce } from "../api.js";
import { ENTITY_LABEL_MAP } from "../constants.js";
import HeadingOutDrawer from "./HeadingOutDrawer.jsx";

const CITY_PRESETS = {
  "302001 (Jaipur)": { lat: 26.919, lng: 75.8 },
  "110001 (New Delhi)": { lat: 28.6139, lng: 77.209 },
  "560001 (Bengaluru)": { lat: 12.9716, lng: 77.5946 },
};

function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

export default function MapView({
  member,
  needs,
  donations,
  animals,
  loading,
  onRefresh,
  onOpenAuth,
  onClaimSuccess,
  onError,
}) {
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const layerGroupRef = useRef(null);
  const markersByIdRef = useRef({});

  const [discoveryMode, setDiscoveryMode] = useState("city"); // city | near | route
  const [selectedCity, setSelectedCity] = useState("302001 (Jaipur)");
  const [centerCoords, setCenterCoords] = useState(CITY_PRESETS["302001 (Jaipur)"]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPrefill, setDrawerPrefill] = useState(null);
  const [routeResult, setRouteResult] = useState(null);
  const [typeFilter, setTypeFilter] = useState("ALL");

  const visiblePins = useMemo(() => {
    const all = [
      ...needs.map((n) => ({ ...n, pinKind: "NEED", id: n.needId })),
      ...donations.map((d) => ({ ...d, pinKind: "DONATION", id: d.offerId })),
      ...animals.map((a) => ({ ...a, pinKind: "ANIMAL", id: a.pinId })),
    ].filter((item) => Number.isFinite(Number(item.lat)) && Number.isFinite(Number(item.lng)));

    return all.filter((item) => {
      if (typeFilter !== "ALL" && item.pinKind !== typeFilter) return false;
      if (discoveryMode === "near") {
        return (
          haversineKm(centerCoords.lat, centerCoords.lng, Number(item.lat), Number(item.lng)) <=
          5.0
        );
      }
      return true;
    });
  }, [needs, donations, animals, typeFilter, discoveryMode, centerCoords]);

  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current, {
      center: [centerCoords.lat, centerCoords.lng],
      zoom: 13,
      zoomControl: true,
    });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersByIdRef.current = {};

    if (routeResult?.route?.geometry?.length >= 2) {
      const latLngs = routeResult.route.geometry.map(([lng, lat]) => [lat, lng]);
      const line = L.polyline(latLngs, {
        color: "#38bdf8",
        weight: 4,
        dashArray: "8 6",
        opacity: 0.9,
      }).addTo(group);
      map.fitBounds(line.getBounds(), { padding: [36, 36] });
    } else {
      map.setView([centerCoords.lat, centerCoords.lng], 13);
    }

    visiblePins.forEach((pin) => {
      const color =
        pin.pinKind === "NEED"
          ? "#3b82f6" // Blue = Shelter Need
          : pin.pinKind === "DONATION"
          ? "#10b981" // Green = Surplus Donation
          : "#f59e0b"; // Amber = Street Animal Rescue

      const marker = L.circleMarker([Number(pin.lat), Number(pin.lng)], {
        radius: pin.pinKind === "NEED" ? 10 : 8,
        color: "#ffffff",
        weight: 2,
        fillColor: color,
        fillOpacity: 0.92,
      });

      const detail =
        pin.pinKind === "NEED"
          ? `<strong>${pin.title || "Relief Need"}</strong><br/>Type: ${
              ENTITY_LABEL_MAP[pin.residentType] || pin.residentType || "Shelter"
            }<br/>Remaining: ${pin.remainingQty}/${pin.totalQty}<br/>Urgency: ${
              pin.urgencyScore || 7
            }/10`
          : pin.pinKind === "DONATION"
          ? `<strong>${pin.title || "Surplus Offer"}</strong><br/>Category: ${
              pin.category
            }<br/>Available: ${pin.availableQty} units<br/>AI Verified: ${
              pin.aiVerified ? "Yes" : "Pending"
            }`
          : `<strong>${pin.species || "Street Animal"} Rescue</strong><br/>${
              pin.aiSummary || pin.notes || "Needs warmth"
            }<br/>Urgency: ${pin.urgencyScore ?? "Pending AI"}`;

      marker.bindPopup(detail);
      marker.addTo(group);
      markersByIdRef.current[pin.id] = marker;
    });
  }, [visiblePins, centerCoords, routeResult]);

  const handleFocusPin = (pin) => {
    const map = mapInstanceRef.current;
    const marker = markersByIdRef.current[pin.id];
    if (map && Number.isFinite(Number(pin.lat)) && Number.isFinite(Number(pin.lng))) {
      map.setView([Number(pin.lat), Number(pin.lng)], 15, { animate: true });
      if (marker) {
        marker.openPopup();
      }
    }
  };

  const handleMatchNeed = (pin) => {
    setDrawerPrefill({
      destLng: Number(pin.lng).toFixed(4),
      destLat: Number(pin.lat).toFixed(4),
      category: pin.category || "winter_clothes",
    });
    setDiscoveryMode("route");
    setDrawerOpen(true);
  };

  const handleCitySelect = (label) => {
    setSelectedCity(label);
    setDiscoveryMode("city");
    setRouteResult(null);
    setCenterCoords(CITY_PRESETS[label]);
  };

  const handleNearMeOnce = async () => {
    try {
      const pos = await getCurrentLocationOnce();
      setDiscoveryMode("near");
      setRouteResult(null);
      setCenterCoords(pos);
    } catch (err) {
      onError(err.message);
    }
  };

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-950 border border-slate-800 rounded-xl px-2.5 py-1.5">
            <Search className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="bg-transparent text-xs text-slate-200 focus:outline-none"
            >
              {Object.keys(CITY_PRESETS).map((city) => (
                <option key={city} value={city} className="bg-slate-900">
                  {city}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNearMeOnce}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition ${
              discoveryMode === "near"
                ? "bg-sky-500/20 border-sky-400 text-sky-200"
                : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5" /> Near Me (5 km)
          </button>

          <button
            type="button"
            onClick={() => {
              setDrawerPrefill(null);
              setDiscoveryMode("route");
              setDrawerOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-sky-500 to-emerald-500 text-white shadow-md shadow-sky-500/20 hover:opacity-95 transition"
          >
            <Navigation className="w-3.5 h-3.5" /> I&apos;m Heading Out (Zero-Tracking)
          </button>
        </div>

        <div className="flex items-center gap-2">
          {[
            { id: "ALL", label: "All Pins", dot: "bg-slate-300" },
            { id: "NEED", label: "Needs", dot: "bg-blue-500" },
            { id: "DONATION", label: "Surplus", dot: "bg-emerald-500" },
            { id: "ANIMAL", label: "Animals", dot: "bg-amber-500" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border transition ${
                typeFilter === f.id
                  ? "bg-slate-800 border-slate-600 text-white"
                  : "bg-slate-950 border-slate-800 text-slate-400"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${f.dot}`} />
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 rounded-xl bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
            title="Refresh live DynamoDB pins"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Map + Live Feed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden relative">
          <div ref={mapContainerRef} className="w-full h-[460px] z-10" />
          <div className="px-4 py-2.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between text-[11px] text-slate-400">
            <span>
              Discovery: <strong className="text-slate-200">{discoveryMode.toUpperCase()}</strong> •{" "}
              {visiblePins.length} pins rendered
            </span>
            <span>Click any card or pin to inspect • Geohash GSI1 powered</span>
          </div>
        </div>

        {/* Live Cards */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 space-y-3 max-h-[505px] overflow-y-auto">
          <h2 className="text-sm font-semibold text-white flex items-center justify-between">
            <span>Active Relief Pins</span>
            <span className="text-xs text-slate-400">{visiblePins.length} total</span>
          </h2>

          {visiblePins.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center border border-dashed border-slate-800 rounded-xl">
              No relief pins loaded yet. Post one in Action Hub or run{" "}
              <code className="font-mono">scripts/seed_demo.py</code>.
            </div>
          ) : (
            visiblePins.map((pin) => (
              <div
                key={pin.id}
                onClick={() => handleFocusPin(pin)}
                className="p-3 rounded-xl bg-slate-950 border border-slate-800/90 hover:border-sky-500/50 cursor-pointer transition space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        pin.pinKind === "NEED"
                          ? "bg-blue-500/20 text-blue-300"
                          : pin.pinKind === "DONATION"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "bg-amber-500/20 text-amber-300"
                      }`}
                    >
                      {pin.pinKind}
                    </span>
                    {pin.residentType && (
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                        {ENTITY_LABEL_MAP[pin.residentType] || pin.residentType}
                      </span>
                    )}
                  </div>
                  {pin.urgencyScore && (
                    <span className="text-[11px] font-semibold text-rose-300 flex items-center gap-1">
                      <ShieldAlert className="w-3 h-3" /> Urgency {pin.urgencyScore}/10
                    </span>
                  )}
                </div>

                <div className="text-sm font-semibold text-white">
                  {pin.title ||
                    (pin.pinKind === "ANIMAL"
                      ? `${pin.species || "Street Animal"} Rescue Pin`
                      : `${pin.availableQty} ${pin.category}`)}
                </div>

                {pin.pinKind === "NEED" && (
                  <div className="text-xs text-slate-400">
                    Remaining:{" "}
                    <strong className="text-blue-300">
                      {pin.remainingQty} / {pin.totalQty}
                    </strong>{" "}
                    ({pin.status}) • {pin.category}
                  </div>
                )}

                {pin.pinKind === "DONATION" && (
                  <div className="text-xs text-slate-400">
                    Available: <strong className="text-emerald-300">{pin.availableQty}</strong> •{" "}
                    {pin.category} • AI: {pin.aiVerified ? "Verified" : "Pending"}
                  </div>
                )}

                {pin.pinKind === "ANIMAL" && (
                  <div className="text-xs text-slate-300">
                    {pin.aiSummary || pin.notes || "Awaiting Rekognition + Bedrock triage"}
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[10px] text-slate-500 font-mono">
                    geohash: {pin.geohash || "—"} • ({Number(pin.lat).toFixed(4)},{" "}
                    {Number(pin.lng).toFixed(4)})
                  </span>
                  {pin.pinKind === "NEED" && Number(pin.remainingQty) > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleMatchNeed(pin);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-[11px] font-semibold transition"
                    >
                      Match &amp; Claim Route
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {drawerOpen && (
        <HeadingOutDrawer
          member={member}
          initialPrefill={drawerPrefill}
          onOpenAuth={onOpenAuth}
          onClose={() => setDrawerOpen(false)}
          onRouteMatched={(res) => setRouteResult(res)}
          onClaimSuccess={(claimed) => {
            setDrawerOpen(false);
            onClaimSuccess(claimed);
          }}
          onError={onError}
        />
      )}
    </div>
  );
}
