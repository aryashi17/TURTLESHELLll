import React, { useEffect, useState } from "react";
import { PackagePlus, MapPin, AlertTriangle, CheckCircle2 } from "lucide-react";
import { apiFetch, getCurrentLocationOnce } from "../api";
import {
  AGE_GROUPS,
  CATEGORIES,
  CONDITIONS,
  ITEM_PRESETS_BY_CATEGORY,
  LOCATION_PRESETS,
  RELIEF_CATEGORIES,
} from "../constants";

export default function PostNeedWizard({ user, onRequireAuth, onSuccess }) {
  const [category, setCategory] = useState(CATEGORIES[0] || "winter_clothes");
  const [item, setItem] = useState(ITEM_PRESETS_BY_CATEGORY.winter_clothes?.[0] || "Wool Sweaters");
  const [quantity, setQuantity] = useState(10);
  const [ageGroup, setAgeGroup] = useState(AGE_GROUPS[0]);
  const [condition, setCondition] = useState(CONDITIONS[1]);
  const [urgency, setUrgency] = useState("HIGH");
  const [orgName, setOrgName] = useState(user?.name || "");
  const [lat, setLat] = useState(String(LOCATION_PRESETS[0].lat));
  const [lng, setLng] = useState(String(LOCATION_PRESETS[0].lng));
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    getCurrentLocationOnce()
      .then((pos) => {
        setLat(pos.lat.toFixed(5));
        setLng(pos.lng.toFixed(5));
      })
      .catch(() => {});
  }, []);

  function handleCategoryChange(nextCat) {
    setCategory(nextCat);
    const presets = ITEM_PRESETS_BY_CATEGORY[nextCat] || [];
    if (presets.length > 0) setItem(presets[0]);
  }

  async function handleUseLocationOnce() {
    setError("");
    try {
      const pos = await getCurrentLocationOnce();
      setLat(pos.lat.toFixed(5));
      setLng(pos.lng.toFixed(5));
    } catch (err) {
      setError(err?.message || "Could not read location.");
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth?.();
      return;
    }
    setError("");
    setSuccessMsg("");
    setBusy(true);
    try {
      await apiFetch("/needs", {
        method: "POST",
        body: JSON.stringify({
          category,
          title: item.trim(),
          item: item.trim(),
          totalQty: Number(quantity),
          quantity: Number(quantity),
          ageGroup,
          condition,
          urgency,
          orgName: orgName.trim() || user.email,
          lat: Number(lat),
          lng: Number(lng),
          notes: notes.trim(),
        }),
      });
      setSuccessMsg("Need posted to live DynamoDB feed.");
      setNotes("");
      onSuccess?.();
    } catch (err) {
      setError(err?.message || "Failed to post need.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-[#272729]">
      <div className="flex items-center gap-2.5 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1A282D] text-amber-300">
          <PackagePlus className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-cream-100">
            Post a Winter Relief Need
          </h2>
          <p className="text-xs text-cream-200/70">
            Creates a verified need in DynamoDB for donors &amp; corridor commuters
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="grid gap-4 pt-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Category</label>
          <select
            value={category}
            onChange={(e) => handleCategoryChange(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          >
            {RELIEF_CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Item</label>
          <input
            type="text"
            required
            value={item}
            onChange={(e) => setItem(e.target.value)}
            list="need-item-presets"
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          />
          <datalist id="need-item-presets">
            {(ITEM_PRESETS_BY_CATEGORY[category] || []).map((preset) => (
              <option key={preset} value={preset} />
            ))}
          </datalist>
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Quantity Needed</label>
          <input
            type="number"
            min={1}
            max={500}
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Age Group</label>
          <select
            value={ageGroup}
            onChange={(e) => setAgeGroup(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          >
            {AGE_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Acceptable Condition</label>
          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          >
            {CONDITIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Urgency</label>
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value)}
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          >
            <option value="HIGH">HIGH (Cold Wave)</option>
            <option value="NORMAL">NORMAL</option>
          </select>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-cream-200/80">
            Recipient / Organization Name
          </label>
          <input
            type="text"
            value={orgName}
            onChange={(e) => setOrgName(e.target.value)}
            placeholder="e.g. Seva Old Age Home"
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          />
        </div>

        <div className="sm:col-span-2">
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs text-cream-200/80">Location Preset or Coordinates</label>
            <button
              type="button"
              onClick={handleUseLocationOnce}
              className="inline-flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200"
            >
              <MapPin className="h-3.5 w-3.5" />
              Use Current Location Once
            </button>
          </div>
          <select
            onChange={(e) => {
              const preset = LOCATION_PRESETS[Number(e.target.value)];
              if (preset) {
                setLat(String(preset.lat));
                setLng(String(preset.lng));
              }
            }}
            className="mb-2 w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          >
            {LOCATION_PRESETS.map((p, idx) => (
              <option key={p.label} value={idx}>
                {p.label}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              step="any"
              required
              value={lat}
              onChange={(e) => setLat(e.target.value)}
              placeholder="Latitude"
              className="rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 font-mono text-xs text-cream-100 outline-none focus:border-amber-400/50"
            />
            <input
              type="number"
              step="any"
              required
              value={lng}
              onChange={(e) => setLng(e.target.value)}
              placeholder="Longitude"
              className="rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 font-mono text-xs text-cream-100 outline-none focus:border-amber-400/50"
            />
          </div>
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs text-cream-200/80">Notes (optional)</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Drop-off hours, gate instructions, or sizing details"
            className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
          />
        </div>

        <div className="sm:col-span-2">
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-hearth-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            {busy ? "Posting Need..." : "Publish Need"}
          </button>
        </div>
      </form>
    </div>
  );
}
