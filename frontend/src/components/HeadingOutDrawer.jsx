import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  LocateFixed,
  LogIn,
  Navigation,
  PackageCheck,
  PawPrint,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch, getCurrentLocationOnce } from "../api.js";
import { RELIEF_CATEGORIES } from "../constants.js";

const STOP_COLORS = [
  "bg-glacier-300 text-hearth-950",
  "bg-amberwarm-400 text-hearth-950",
  "bg-pine-400 text-hearth-950",
  "bg-cream-200 text-hearth-950",
];

export default function HeadingOutDrawer({
  member,
  initialPrefill,
  onOpenAuth,
  onClose,
  onRouteMatched,
  onClaimSuccess,
  onError,
}) {
  const [originLng, setOriginLng] = useState("75.7800");
  const [originLat, setOriginLat] = useState("26.9100");
  const [destLng, setDestLng] = useState(initialPrefill?.destLng || "75.8200");
  const [destLat, setDestLat] = useState(initialPrefill?.destLat || "26.9300");
  const [maxDetourKm, setMaxDetourKm] = useState(2.0);
  const [category, setCategory] = useState(initialPrefill?.category || "");
  const [searching, setSearching] = useState(false);
  const [claimingId, setClaimingId] = useState(null);
  const [drawerError, setDrawerError] = useState(null);
  const [result, setResult] = useState(null);

  useEffect(() => {
    getCurrentLocationOnce()
      .then((pos) => {
        setOriginLat(pos.lat.toFixed(4));
        setOriginLng(pos.lng.toFixed(4));
      })
      .catch(() => {});
  }, []);

  const handleUseCurrentOnce = async () => {
    setDrawerError(null);
    try {
      const pos = await getCurrentLocationOnce();
      setOriginLat(pos.lat.toFixed(4));
      setOriginLng(pos.lng.toFixed(4));
    } catch (err) {
      setDrawerError(err.message);
    }
  };

  const handleRouteMatch = async (e) => {
    e.preventDefault();
    setDrawerError(null);
    setSearching(true);
    try {
      const data = await apiFetch("/optimizer/route-match", {
        method: "POST",
        body: JSON.stringify({
          origin: [parseFloat(originLng), parseFloat(originLat)],
          destination: [parseFloat(destLng), parseFloat(destLat)],
          maxDetourKm: parseFloat(maxDetourKm),
          category,
        }),
      });
      setResult(data);
      onRouteMatched?.(data);
    } catch (err) {
      const msg =
        err.status === 401
          ? "Session required for this API route. Sign in with VerifiedMember first."
          : err.message;
      setDrawerError(msg);
      onError?.(msg);
    } finally {
      setSearching(false);
    }
  };

  const handleClaimBundle = async (bundle) => {
    setDrawerError(null);
    if (!member) {
      setDrawerError("Please sign in with VerifiedMember to claim and lock this bundle atomically.");
      onOpenAuth?.();
      return;
    }
    setClaimingId(bundle.needId);
    try {
      const claimed = await apiFetch("/relays/claim", {
        method: "POST",
        body: JSON.stringify({
          needId: bundle.needId,
          detourKm: bundle.detourKm,
          stops: bundle.stops.map((s) => ({ offerId: s.offerId, qty: s.qty })),
        }),
      });
      onClaimSuccess?.(claimed);
    } catch (err) {
      const msg =
        err.status === 401
          ? "Your login session expired or is missing. Sign in again to claim."
          : err.message;
      setDrawerError(msg);
      onError?.(msg);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-hearth-950/75 backdrop-blur-sm z-40 flex justify-end">
      <div className="w-full max-w-lg bg-hearth-900/95 border-l border-cream-100/12 h-full overflow-y-auto p-6 space-y-5 shadow-2xl animate-slide-in-right">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.16em] text-amberwarm-300 mb-1">
              Single-Shot Corridor Match
            </div>
            <h2 className="font-display text-2xl font-semibold text-cream-50 flex items-center gap-2">
              <Navigation className="w-5 h-5 text-amberwarm-300" /> I&apos;m Heading Out
            </h2>
            <p className="text-xs text-cream-300/75 mt-1">
              One-shot Amazon Location Service route check. Zero background tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-hearth-850 border border-cream-100/10 text-cream-300 hover:text-cream-50 transition"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {drawerError && (
          <div className="p-3.5 rounded-2xl bg-rose-950/70 border border-rose-400/35 text-xs text-rose-100 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{drawerError}</span>
            </div>
            {!member && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-2.5 py-1 rounded-lg bg-amberwarm-400 text-hearth-950 font-bold shrink-0 flex items-center gap-1"
              >
                <LogIn className="w-3 h-3" /> Sign In
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={handleRouteMatch}
          className="space-y-3.5 bg-hearth-950/85 p-4 rounded-2xl border border-cream-100/10"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-cream-300/80">
              Origin (lng, lat)
            </span>
            <button
              type="button"
              onClick={handleUseCurrentOnce}
              className="text-[11px] text-amberwarm-300 hover:underline flex items-center gap-1 font-medium"
            >
              <LocateFixed className="w-3 h-3" /> Use Current Once
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={originLng}
              onChange={(e) => setOriginLng(e.target.value)}
              placeholder="Origin Lng"
              className="px-3 py-2 rounded-xl bg-hearth-900 border border-cream-100/10 focus:border-amberwarm-400/60 focus:outline-none text-xs font-mono text-cream-50"
            />
            <input
              type="number"
              step="any"
              value={originLat}
              onChange={(e) => setOriginLat(e.target.value)}
              placeholder="Origin Lat"
              className="px-3 py-2 rounded-xl bg-hearth-900 border border-cream-100/10 focus:border-amberwarm-400/60 focus:outline-none text-xs font-mono text-cream-50"
            />
          </div>

          <span className="block text-[11px] font-semibold uppercase tracking-wider text-cream-300/80 pt-1">
            Destination (lng, lat)
          </span>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={destLng}
              onChange={(e) => setDestLng(e.target.value)}
              placeholder="Dest Lng"
              className="px-3 py-2 rounded-xl bg-hearth-900 border border-cream-100/10 focus:border-amberwarm-400/60 focus:outline-none text-xs font-mono text-cream-50"
            />
            <input
              type="number"
              step="any"
              value={destLat}
              onChange={(e) => setDestLat(e.target.value)}
              placeholder="Dest Lat"
              className="px-3 py-2 rounded-xl bg-hearth-900 border border-cream-100/10 focus:border-amberwarm-400/60 focus:outline-none text-xs font-mono text-cream-50"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] text-cream-300/75 block mb-1.5">
                Max Detour: <strong className="text-amberwarm-300 font-mono">{maxDetourKm} km</strong>
              </label>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.5"
                value={maxDetourKm}
                onChange={(e) => setMaxDetourKm(e.target.value)}
                className="w-full accent-amberwarm-400 cursor-pointer"
              />
            </div>
            <div>
              <label className="text-[11px] text-cream-300/75 block mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-hearth-900 border border-cream-100/10 focus:border-amberwarm-400/60 focus:outline-none text-xs text-cream-50"
              >
                <option value="" className="bg-hearth-900">
                  All Categories
                </option>
                {RELIEF_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id} className="bg-hearth-900">
                    {cat.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={searching}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 hover:from-amberwarm-300 hover:to-amberwarm-400 disabled:opacity-50 text-hearth-950 text-xs font-bold shadow-hearth transition flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {searching ? "Solving Multi-Donor Bundles..." : "Find Optimal Bundles Along Route"}
          </button>
        </form>

        {result && (
          <div className="space-y-4 animate-fade-up">
            <div className="text-xs text-cream-200 bg-hearth-850/90 border border-cream-100/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between">
              <span>
                Route:{" "}
                <strong className="font-mono text-cream-50">{result.route?.distanceKm} km</strong>{" "}
                ({result.route?.durationMinutes} min)
              </span>
              <span className="text-glacier-200 font-mono text-[11px]">{result.route?.provider}</span>
            </div>

            <div className="space-y-3">
              <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-cream-300/70">
                Optimized Pickup Bundles ({result.bundles?.length || 0})
              </h3>
              {(result.bundles || []).length === 0 ? (
                <p className="text-xs text-cream-300/70 p-4 rounded-2xl border border-dashed border-cream-100/15 text-center">
                  No matching bundles within {maxDetourKm} km detour. Widen the detour slider or
                  select &ldquo;All Categories&rdquo;.
                </p>
              ) : (
                result.bundles.map((bundle) => {
                  const denom = Math.max(1, Number(bundle.neededQty || bundle.totalFulfilled || 1));
                  const isExact = bundle.exactMatch ?? bundle.totalFulfilled === bundle.neededQty;
                  return (
                    <div
                      key={bundle.needId}
                      className="p-4 rounded-2xl bg-hearth-950/90 border border-cream-100/12 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-cream-50">{bundle.title}</div>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="text-xs text-pine-300 font-mono">
                              {bundle.stops.map((s) => s.qty).join(" + ")} = {bundle.totalFulfilled}/
                              {bundle.neededQty}
                            </span>
                            {isExact && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-pine-500/15 text-pine-300 border border-pine-400/30">
                                <CheckCircle2 className="w-3 h-3" /> Exact Match
                              </span>
                            )}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-amberwarm-400/15 border border-amberwarm-400/30 text-amberwarm-300 text-xs font-mono font-bold">
                          {bundle.score}
                        </span>
                      </div>

                      {/* Proportional Split-Fulfillment Bar */}
                      <div className="flex h-6 rounded-xl overflow-hidden gap-0.5 bg-hearth-900 p-0.5 border border-cream-100/[0.08]">
                        {bundle.stops.map((stop, idx) => (
                          <div
                            key={`bar-${stop.offerId}`}
                            style={{ width: `${Math.max(14, (Number(stop.qty) / denom) * 100)}%` }}
                            className={`rounded-lg flex items-center justify-center text-[10px] font-mono font-bold transition-all ${
                              STOP_COLORS[idx % STOP_COLORS.length]
                            }`}
                            title={`Stop ${idx + 1}: ${stop.qty} units from ${stop.title || stop.offerId}`}
                          >
                            +{stop.qty}
                          </div>
                        ))}
                      </div>

                      <div className="space-y-1.5">
                        {bundle.stops.map((stop, idx) => (
                          <div
                            key={stop.offerId}
                            className="text-xs text-cream-200 flex items-center justify-between bg-hearth-900/90 border border-cream-100/[0.06] px-3 py-1.5 rounded-xl"
                          >
                            <span className="truncate pr-2">
                              <strong className="text-amberwarm-300">Stop {idx + 1}:</strong>{" "}
                              {stop.qty} units &bull; {stop.title || stop.offerId}
                            </span>
                            <span className="text-cream-300/60 font-mono text-[11px] shrink-0">
                              +{stop.detourKm} km
                            </span>
                          </div>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={claimingId === bundle.needId}
                        onClick={() => handleClaimBundle(bundle)}
                        className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pine-400 to-pine-500 hover:from-pine-300 hover:to-pine-400 disabled:opacity-50 text-hearth-950 text-xs font-bold transition flex items-center justify-center gap-1.5"
                      >
                        <PackageCheck className="w-4 h-4" />
                        {claimingId === bundle.needId
                          ? "Locking Inventory Atomically..."
                          : member
                          ? `Claim & Lock Bundle (+${bundle.detourKm} km)`
                          : `Sign In to Claim Bundle (+${bundle.detourKm} km)`}
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            {(result.corridorAnimals || []).length > 0 && (
              <div className="space-y-2 pt-1">
                <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-amberwarm-300 flex items-center gap-1.5">
                  <PawPrint className="w-3.5 h-3.5" /> Street Animals Along Route (
                  {result.corridorAnimals.length})
                </h3>
                {result.corridorAnimals.map((animal) => (
                  <div
                    key={animal.pinId}
                    className="p-3 rounded-2xl bg-amberwarm-400/10 border border-amberwarm-400/25 text-xs text-cream-100"
                  >
                    <div className="font-semibold flex items-center justify-between">
                      <span>{animal.species || "Dog"}</span>
                      <span className="font-mono text-[11px] text-amberwarm-300">
                        Urgency {animal.urgencyScore ?? "AI"}/10 &bull; +{animal.detourKm} km
                      </span>
                    </div>
                    <div className="text-cream-200/80 mt-1">
                      {animal.aiSummary || animal.notes}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
