import React, { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  Flame,
  LocateFixed,
  Navigation,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { getCurrentLocationOnce } from "../api.js";
import { ENTITY_LABEL_MAP } from "../constants.js";
import HeadingOutDrawer from "./HeadingOutDrawer.jsx";

const CITY_PRESETS = {
  "302001 · Jaipur": { lat: 26.919, lng: 75.8 },
  "110001 · New Delhi": { lat: 28.6139, lng: 77.209 },
  "560001 · Bengaluru": { lat: 12.9716, lng: 77.5946 },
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

function createPinIcon(pinKind, urgencyScore) {
  const isUrgent = Number(urgencyScore || 0) >= 8;
  const kindClass =
    pinKind === "NEED"
      ? "ts-pin-need"
      : pinKind === "DONATION"
      ? "ts-pin-donation"
      : "ts-pin-animal";
  const glyph = pinKind === "NEED" ? "N" : pinKind === "DONATION" ? "S" : "P";
  return L.divIcon({
    className: "bg-transparent border-0",
    html: `<div class="ts-pin ${kindClass} ${isUrgent ? "ts-pin-urgent" : ""}"><span class="ts-pin-inner">${glyph}</span></div>`,
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -24],
  });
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
  const [selectedCity, setSelectedCity] = useState("302001 · Jaipur");
  const [centerCoords, setCenterCoords] = useState(CITY_PRESETS["302001 · Jaipur"]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerPrefill, setDrawerPrefill] = useState(null);
  const [routeResult, setRouteResult] = useState(null);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [selectedPinId, setSelectedPinId] = useState(null);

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
      subdomains: "abc",
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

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
      L.polyline(latLngs, {
        color: "#eab063",
        weight: 8,
        opacity: 0.16,
      }).addTo(group);
      const line = L.polyline(latLngs, {
        color: "#eab063",
        weight: 3.5,
        dashArray: "7 6",
        opacity: 0.95,
      }).addTo(group);
      map.fitBounds(line.getBounds(), { padding: [44, 44] });
    } else {
      map.setView([centerCoords.lat, centerCoords.lng], 13);
    }

    visiblePins.forEach((pin) => {
      const marker = L.marker([Number(pin.lat), Number(pin.lng)], {
        icon: createPinIcon(pin.pinKind, pin.urgencyScore),
      });

      const detail =
        pin.pinKind === "NEED"
          ? `<div style="min-width:190px;font-size:12px;line-height:1.45">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:#7dd3fc;font-weight:700;margin-bottom:3px">Shelter Need</div>
              <div style="font-weight:700;color:#fcfaf6;margin-bottom:4px">${pin.title || "Relief Need"}</div>
              <div style="color:#cdb89a">${ENTITY_LABEL_MAP[pin.residentType] || pin.residentType || "Shelter"}</div>
              <div style="margin-top:6px;color:#f4ede2">Remaining: <strong style="color:#7dd3fc">${pin.remainingQty}/${pin.totalQty}</strong> &bull; Urgency ${pin.urgencyScore || 7}/10</div>
            </div>`
          : pin.pinKind === "DONATION"
          ? `<div style="min-width:190px;font-size:12px;line-height:1.45">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:#6ee7b7;font-weight:700;margin-bottom:3px">Surplus Donation</div>
              <div style="font-weight:700;color:#fcfaf6;margin-bottom:4px">${pin.title || "Surplus Offer"}</div>
              <div style="color:#cdb89a">${pin.category}</div>
              <div style="margin-top:6px;color:#f4ede2">Available: <strong style="color:#6ee7b7">${pin.availableQty} units</strong> &bull; AI ${pin.aiVerified ? "Verified" : "Pending"}</div>
            </div>`
          : `<div style="min-width:190px;font-size:12px;line-height:1.45">
              <div style="font-size:10px;text-transform:uppercase;letter-spacing:.1em;color:#f3c78a;font-weight:700;margin-bottom:3px">Animal Rescue</div>
              <div style="font-weight:700;color:#fcfaf6;margin-bottom:4px">${pin.species || "Street Animal"}</div>
              <div style="color:#e6d8c3">${pin.aiSummary || pin.notes || "Needs warmth"}</div>
              <div style="margin-top:6px;color:#f3c78a;font-weight:600">Urgency: ${pin.urgencyScore ?? "Pending AI"}/10</div>
            </div>`;

      marker.bindPopup(detail);
      marker.on("click", () => setSelectedPinId(pin.id));
      marker.addTo(group);
      markersByIdRef.current[pin.id] = marker;
    });
  }, [visiblePins, centerCoords, routeResult]);

  const handleFocusPin = (pin) => {
    setSelectedPinId(pin.id);
    const map = mapInstanceRef.current;
    const marker = markersByIdRef.current[pin.id];
    if (map && Number.isFinite(Number(pin.lat)) && Number.isFinite(Number(pin.lng))) {
      map.flyTo([Number(pin.lat), Number(pin.lng)], 15, { duration: 0.7 });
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
    <div className="space-y-4 animate-fade-up">
      {/* Controls Bar */}
      <div className="frost-card rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2 bg-hearth-950/90 border border-cream-100/12 rounded-xl px-3 py-2">
            <Search className="w-3.5 h-3.5 text-amberwarm-300/80" />
            <select
              value={selectedCity}
              onChange={(e) => handleCitySelect(e.target.value)}
              className="bg-transparent text-xs font-medium text-cream-100 focus:outline-none cursor-pointer"
            >
              {Object.keys(CITY_PRESETS).map((city) => (
                <option key={city} value={city} className="bg-hearth-900">
                  {city}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleNearMeOnce}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
              discoveryMode === "near"
                ? "bg-glacier-400/15 border-glacier-300/45 text-glacier-200"
                : "bg-hearth-950/90 border-cream-100/12 text-cream-200/85 hover:border-cream-100/25"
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
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-amberwarm-400 via-amberwarm-500 to-pine-400 text-hearth-950 shadow-hearth hover:opacity-95 active:scale-[0.99] transition"
          >
            <Navigation className="w-3.5 h-3.5" /> I&apos;m Heading Out
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "ALL", label: "All", dot: "bg-cream-200" },
            { id: "NEED", label: "Needs", dot: "bg-glacier-300" },
            { id: "DONATION", label: "Surplus", dot: "bg-pine-400" },
            { id: "ANIMAL", label: "Animals", dot: "bg-amberwarm-400" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition ${
                typeFilter === f.id
                  ? "bg-hearth-800 border-amberwarm-400/40 text-cream-50"
                  : "bg-hearth-950/70 border-cream-100/10 text-cream-300/70 hover:text-cream-100"
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${f.dot}`} />
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 rounded-xl bg-hearth-950/85 border border-cream-100/12 text-cream-300/80 hover:text-amberwarm-300 hover:border-amberwarm-400/35 transition"
            title="Refresh live DynamoDB pins"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Map + Live Feed Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Map Column */}
        <div className="lg:col-span-8 frost-card rounded-3xl overflow-hidden flex flex-col">
          <div ref={mapContainerRef} className="w-full h-[500px] z-10" />
          <div className="px-4 py-3 bg-hearth-950/90 border-t border-cream-100/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-cream-300/75">
            <div className="flex items-center gap-3">
              <span>
                Mode:{" "}
                <strong className="text-amberwarm-300 tracking-wide">
                  {discoveryMode.toUpperCase()}
                </strong>
              </span>
              <span className="text-cream-300/30">&bull;</span>
              <span>
                <strong className="text-cream-50">{visiblePins.length}</strong> live pins
              </span>
              {routeResult?.route?.distanceKm != null && (
                <>
                  <span className="text-cream-300/30">&bull;</span>
                  <span className="text-pine-300 font-medium">
                    Corridor {routeResult.route.distanceKm} km ({routeResult.route.durationMinutes} min)
                  </span>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-glacier-300" /> N = Need
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-pine-400" /> S = Surplus
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amberwarm-400" /> P = Animal
              </span>
            </div>
          </div>
        </div>

        {/* Live Relief Cards Feed */}
        <div className="lg:col-span-4 frost-card rounded-3xl p-4 flex flex-col max-h-[545px]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-cream-100/[0.08]">
            <div>
              <h2 className="font-display text-lg font-semibold text-cream-50 leading-none">
                Live Relief Ledger
              </h2>
              <p className="text-[11px] text-cream-300/65 mt-1">
                Tap a card to fly to its location
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-hearth-950 border border-cream-100/12 text-[11px] font-mono text-amberwarm-300">
              {visiblePins.length}
            </span>
          </div>

          <div className="space-y-2.5 overflow-y-auto pr-1 flex-1">
            {visiblePins.length === 0 ? (
              <div className="text-xs text-cream-300/70 py-12 px-4 text-center border border-dashed border-cream-100/15 rounded-2xl">
                No relief pins loaded yet. Publish one in <strong>Action Hub</strong> or seed demo
                records with <code className="font-mono text-amberwarm-300">scripts/seed_demo.py</code>.
              </div>
            ) : (
              visiblePins.map((pin) => {
                const isSelected = selectedPinId === pin.id;
                const total = Math.max(1, Number(pin.totalQty || 0));
                const remaining = Math.max(0, Number(pin.remainingQty || 0));
                const pctFilled = Math.min(100, Math.round(((total - remaining) / total) * 100));
                const isUrgent = Number(pin.urgencyScore || 0) >= 8;

                return (
                  <div
                    key={pin.id}
                    onClick={() => handleFocusPin(pin)}
                    className={`p-3.5 rounded-2xl bg-hearth-950/80 border cursor-pointer frost-card-hover space-y-2 ${
                      isSelected
                        ? "border-amberwarm-400/60 shadow-hearth"
                        : "border-cream-100/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                            pin.pinKind === "NEED"
                              ? "bg-glacier-400/12 text-glacier-200 border-glacier-300/30"
                              : pin.pinKind === "DONATION"
                              ? "bg-pine-500/12 text-pine-300 border-pine-400/30"
                              : "bg-amberwarm-400/12 text-amberwarm-300 border-amberwarm-400/30"
                          }`}
                        >
                          {pin.pinKind}
                        </span>
                        {pin.residentType && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-hearth-850 text-cream-300/80 border border-cream-100/[0.06]">
                            {ENTITY_LABEL_MAP[pin.residentType] || pin.residentType}
                          </span>
                        )}
                      </div>
                      {pin.urgencyScore != null && (
                        <span
                          className={`text-[10px] font-semibold flex items-center gap-1 px-2 py-0.5 rounded-full ${
                            isUrgent
                              ? "bg-rose-500/15 text-rose-200 border border-rose-400/30"
                              : "text-cream-300/75"
                          }`}
                        >
                          <Flame className="w-3 h-3" /> {pin.urgencyScore}/10
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-semibold text-cream-50 leading-snug">
                      {pin.title ||
                        (pin.pinKind === "ANIMAL"
                          ? `${pin.species || "Street Animal"} Rescue`
                          : `${pin.availableQty} ${pin.category}`)}
                    </div>

                    {pin.pinKind === "NEED" && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] text-cream-300/75">
                          <span>
                            Remaining:{" "}
                            <strong className="text-glacier-200 font-mono">
                              {pin.remainingQty}/{pin.totalQty}
                            </strong>
                          </span>
                          <span className="font-mono text-[10px] uppercase text-cream-300/60">
                            {pin.status}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-hearth-850 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-glacier-300 to-pine-400 transition-all duration-500"
                            style={{ width: `${pctFilled}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {pin.pinKind === "DONATION" && (
                      <div className="text-xs text-cream-300/75 flex items-center justify-between">
                        <span>
                          Available:{" "}
                          <strong className="text-pine-300 font-mono">{pin.availableQty}</strong>{" "}
                          &bull; {pin.category}
                        </span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-pine-500/12 text-pine-300 flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" />
                          {pin.aiVerified ? "AI Verified" : "Pending"}
                        </span>
                      </div>
                    )}

                    {pin.pinKind === "ANIMAL" && (
                      <p className="text-xs text-cream-200/80 leading-relaxed line-clamp-2">
                        {pin.aiSummary || pin.notes || "Awaiting Rekognition + Bedrock triage"}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-cream-100/[0.06]">
                      <span className="text-[10px] text-cream-300/50 font-mono">
                        #{pin.geohash || "—"}
                      </span>
                      {pin.pinKind === "NEED" && Number(pin.remainingQty) > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleMatchNeed(pin);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amberwarm-400/15 hover:bg-amberwarm-400 hover:text-hearth-950 border border-amberwarm-400/35 text-amberwarm-300 text-[11px] font-bold transition"
                        >
                          Match Route
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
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
