import React, { useEffect, useState } from "react";
import {
  HeartHandshake,
  UploadCloud,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";
import { apiFetch, getCurrentLocationOnce, uploadFileToPresignedUrl } from "../api";
import {
  AGE_GROUPS,
  CATEGORIES,
  CONDITIONS,
  ITEM_PRESETS_BY_CATEGORY,
  LOCATION_PRESETS,
  RELIEF_CATEGORIES,
} from "../constants";

const SERVICE_MODES = [
  { id: "light_pickup", label: "Light Pickup (2-Wheeler)", desc: "Free volunteer doorstep pickup" },
  { id: "medium_heavy", label: "Medium / Heavy Pickup", desc: "Bulk blankets or cartons" },
  { id: "collection_drive", label: "Collection Drive", desc: "Community / college group drop" },
  { id: "self_drop", label: "Self-Drop at Verified NGO", desc: "Drop directly at NGO point" },
];

const STEPS = [
  "1. Service Mode",
  "2. Item & Attributes",
  "3. Location & Photo",
  "4. Verify & Confirm",
];

export default function DonationWizard({
  user,
  linkedNeed,
  onRequireAuth,
  onSuccess,
}) {
  const [step, setStep] = useState(0);
  const [serviceMode, setServiceMode] = useState("light_pickup");
  const [category, setCategory] = useState(linkedNeed?.category || CATEGORIES[0]);
  const [item, setItem] = useState(
    linkedNeed?.item || ITEM_PRESETS_BY_CATEGORY.winter_clothes?.[0] || "Wool Sweaters"
  );
  const [ageGroup, setAgeGroup] = useState(linkedNeed?.ageGroup || AGE_GROUPS[0]);
  const [condition, setCondition] = useState(linkedNeed?.condition || CONDITIONS[1]);
  const [quantity, setQuantity] = useState(5);
  const [lat, setLat] = useState(String(LOCATION_PRESETS[0].lat));
  const [lng, setLng] = useState(String(LOCATION_PRESETS[0].lng));
  const [file, setFile] = useState(null);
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
      let mediaKey = null;
      let uploadUrl = null;
      if (file) {
        const presign = await apiFetch("/uploads/presign", {
          method: "POST",
          body: JSON.stringify({
            entityType: "DONATION",
            contentType: file.type || "image/jpeg",
            fileName: file.name,
          }),
        });
        mediaKey = presign.photoKey || presign.key;
        uploadUrl = presign.uploadUrl;
      }

      await apiFetch("/donations", {
        method: "POST",
        body: JSON.stringify({
          needId: linkedNeed?.needId || linkedNeed?.id || undefined,
          serviceMode,
          title: `${Number(quantity)} × ${item.trim()}`,
          category,
          item: item.trim(),
          ageGroup,
          condition,
          qty: Number(quantity),
          quantity: Number(quantity),
          lat: Number(lat),
          lng: Number(lng),
          photoKey: mediaKey || "",
          mediaKey,
        }),
      });

      if (uploadUrl && file) {
        await uploadFileToPresignedUrl(uploadUrl, file);
      }

      setSuccessMsg("Donation listed! Volunteers along your route can now match and pick it up.");
      setFile(null);
      onSuccess?.();
    } catch (err) {
      setError(err?.message || "Failed to submit donation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="divide-y divide-[#272729]">
      <div className="flex items-center gap-2.5 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1A282D] text-[#14B8A6]">
          <HeartHandshake className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-cream-100">
            Offer a Free Donation
          </h2>
          <p className="text-xs text-cream-200/70">
            {linkedNeed
              ? `Linked to need: ${linkedNeed.item || linkedNeed.needId}`
              : "Guided 4-step donation & volunteer corridor matching"}
          </p>
        </div>
      </div>

      <div className="pt-4">

      {/* Arrow-Progress Stepper */}
      <div className="mb-5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {STEPS.map((label, idx) => (
          <button
            key={label}
            type="button"
            onClick={() => setStep(idx)}
            className={`rounded-xl px-2.5 py-2 text-left text-[11px] font-semibold transition ${
              step === idx
                ? "bg-amber-400 text-hearth-950"
                : idx < step
                  ? "bg-emerald-500/20 text-emerald-300"
                  : "bg-white/5 text-cream-200/60"
            }`}
          >
            {label}
          </button>
        ))}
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

      <form onSubmit={handleSubmit} className="space-y-4">
        {step === 0 && (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {SERVICE_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setServiceMode(m.id)}
                className={`rounded-xl border p-3.5 text-left transition ${
                  serviceMode === m.id
                    ? "border-amber-400 bg-amber-400/15 text-cream-100"
                    : "border-white/10 bg-white/5 text-cream-200/75 hover:border-white/25"
                }`}
              >
                <div className="text-sm font-semibold">{m.label}</div>
                <div className="mt-0.5 text-xs text-cream-200/65">{m.desc}</div>
              </button>
            ))}
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-cream-200/80">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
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
              <label className="mb-1 block text-xs text-cream-200/80">Item Type</label>
              <input
                type="text"
                required
                value={item}
                onChange={(e) => setItem(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-cream-200/80">Age / Size Group</label>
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
              <label className="mb-1 block text-xs text-cream-200/80">Condition</label>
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

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs text-cream-200/80">Quantity Available</label>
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
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs text-cream-200/80">Pickup Location</label>
                <button
                  type="button"
                  onClick={handleUseLocationOnce}
                  className="inline-flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  Use Current Location Once
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 font-mono text-xs text-cream-100 outline-none focus:border-amber-400/50"
                />
                <input
                  type="number"
                  step="any"
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 font-mono text-xs text-cream-100 outline-none focus:border-amber-400/50"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-cream-200/80">
                Item Photo (optional, uploaded directly to S3)
              </label>
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-hearth-950/50 p-3 text-xs text-cream-200/80 hover:border-amber-400/40">
                <UploadCloud className="h-4 w-4 text-amber-300" />
                <span>{file ? file.name : "Choose image (JPG / PNG)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                />
              </label>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 text-xs space-y-1.5">
            <div className="font-semibold text-cream-100">Confirm Donation Summary</div>
            <div>Mode: {SERVICE_MODES.find((m) => m.id === serviceMode)?.label}</div>
            <div>
              Item: {quantity} × {item} ({ageGroup}, {condition})
            </div>
            <div>
              Coordinates: {lat}, {lng}
            </div>
            <div>Photo: {file ? file.name : "None attached"}</div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-semibold text-cream-200 disabled:opacity-30"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>

          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-semibold text-hearth-950 hover:bg-amber-300"
            >
              Next
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-amber-400 px-5 py-2 text-xs font-semibold text-hearth-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {busy ? "Uploading & Publishing..." : "Confirm & Submit Donation"}
            </button>
          )}
        </div>
      </form>
      </div>
    </div>
  );
}
