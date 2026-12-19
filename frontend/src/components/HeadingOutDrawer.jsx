import React, { useState } from "react";
import {
  AlertCircle,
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
      onRouteMatched(data);
    } catch (err) {
      const msg =
        err.status === 401
          ? "Session required for this API route. Sign in with VerifiedMember first."
          : err.message;
      setDrawerError(msg);
      onError(msg);
    } finally {
      setSearching(false);
    }
  };

  const handleClaimBundle = async (bundle) => {
    setDrawerError(null);
    if (!member) {
      setDrawerError("Please sign in with VerifiedMember to claim and lock this bundle atomically.");
      onOpenAuth();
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
      onClaimSuccess(claimed);
    } catch (err) {
      const msg =
        err.status === 401
          ? "Your login session expired or is missing. Sign in again to claim."
          : err.message;
      setDrawerError(msg);
      onError(msg);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 flex justify-end">
      <div className="w-full max-w-lg bg-slate-900 border-l border-slate-800 h-full overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Navigation className="w-5 h-5 text-sky-400" /> I&apos;m Heading Out
            </h2>
            <p className="text-xs text-slate-400">
              Single-shot Amazon Location Service route check. Zero background tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {drawerError && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start justify-between gap-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{drawerError}</span>
            </div>
            {!member && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-2.5 py-1 rounded-lg bg-sky-500 text-white font-semibold shrink-0 flex items-center gap-1"
              >
                <LogIn className="w-3 h-3" /> Sign In
              </button>
            )}
          </div>
        )}

        <form onSubmit={handleRouteMatch} className="space-y-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300">Origin (lng, lat)</span>
            <button
              type="button"
              onClick={handleUseCurrentOnce}
              className="text-[11px] text-sky-400 hover:underline flex items-center gap-1"
            >
              <LocateFixed className="w-3 h-3" /> Use Current Location Once
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={originLng}
              onChange={(e) => setOriginLng(e.target.value)}
              placeholder="Origin Lng"
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
            <input
              type="number"
              step="any"
              value={originLat}
              onChange={(e) => setOriginLat(e.target.value)}
              placeholder="Origin Lat"
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>

          <span className="block text-xs font-semibold text-slate-300 pt-1">
            Destination (lng, lat)
          </span>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              value={destLng}
              onChange={(e) => setDestLng(e.target.value)}
              placeholder="Dest Lng"
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
            <input
              type="number"
              step="any"
              value={destLat}
              onChange={(e) => setDestLat(e.target.value)}
              placeholder="Dest Lat"
              className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">
                Max Detour Buffer: <strong className="text-white">{maxDetourKm} km</strong>
              </label>
              <input
                type="range"
                min="0.5"
                max="5"
                step="0.5"
                value={maxDetourKm}
                onChange={(e) => setMaxDetourKm(e.target.value)}
                className="w-full accent-sky-500"
              />
            </div>
            <div>
              <label className="text-[11px] text-slate-400 block mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
              >
                <option value="">All Categories</option>
                {RELIEF_CATEGORIES.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={searching}
            className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-white text-xs font-semibold transition flex items-center justify-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            {searching ? "Calculating Route & 5+10+5 Bundles..." : "Find Multi-Donor Bundles Along Route"}
          </button>
        </form>

        {result && (
          <div className="space-y-4">
            <div className="text-xs text-slate-300 bg-slate-800/60 border border-slate-700 rounded-xl p-3 flex justify-between">
              <span>
                Route: {result.route?.distanceKm} km ({result.route?.durationMinutes} min)
              </span>
              <span className="text-sky-300 font-mono">{result.route?.provider}</span>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Optimized Pickup Bundles ({result.bundles?.length || 0})
              </h3>
              {(result.bundles || []).length === 0 ? (
                <p className="text-xs text-slate-400">
                  No matching bundles within {maxDetourKm} km detour. Try widening detour buffer or
                  selecting &ldquo;All Categories&rdquo;.
                </p>
              ) : (
                result.bundles.map((bundle) => (
                  <div
                    key={bundle.needId}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-white">{bundle.title}</div>
                        <div className="text-xs text-emerald-300">
                          Fulfills {bundle.totalFulfilled} / {bundle.neededQty} units (
                          {bundle.stops.map((s) => s.qty).join(" + ")})
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-lg bg-sky-500/20 text-sky-300 text-xs font-bold">
                        Score {bundle.score}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {bundle.stops.map((stop, idx) => (
                        <div
                          key={stop.offerId}
                          className="text-xs text-slate-300 flex items-center justify-between bg-slate-900 px-2.5 py-1.5 rounded-lg"
                        >
                          <span>
                            Stop {idx + 1}: <strong>{stop.qty} units</strong> (
                            {stop.title || stop.offerId})
                          </span>
                          <span className="text-slate-400">+{stop.detourKm} km</span>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={claimingId === bundle.needId}
                      onClick={() => handleClaimBundle(bundle)}
                      className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-bold transition flex items-center justify-center gap-1.5"
                    >
                      <PackageCheck className="w-4 h-4" />
                      {claimingId === bundle.needId
                        ? "Locking Inventory Atomically..."
                        : member
                        ? `Claim Bundle (+${bundle.detourKm} km detour)`
                        : `Sign In to Claim Bundle (+${bundle.detourKm} km detour)`}
                    </button>
                  </div>
                ))
              )}
            </div>

            {(result.corridorAnimals || []).length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <PawPrint className="w-3.5 h-3.5" /> Street Animals Along Corridor (
                  {result.corridorAnimals.length})
                </h3>
                {result.corridorAnimals.map((animal) => (
                  <div
                    key={animal.pinId}
                    className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-100"
                  >
                    <div className="font-semibold">
                      {animal.species || "Dog"} • Urgency {animal.urgencyScore ?? "AI Pending"}/10
                      • +{animal.detourKm} km
                    </div>
                    <div className="text-amber-200/80 mt-0.5">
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
