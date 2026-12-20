import React, { useEffect, useState } from "react";
import { Camera, MapPin, PawPrint, Sparkles, X } from "lucide-react";
import { apiFetch, getCurrentLocationOnce, uploadFileToPresignedUrl } from "../api.js";
import { ANIMAL_SPECIES, LOCATION_PRESETS } from "../constants.js";

function useFilePreview(file) {
  const [previewUrl, setPreviewUrl] = useState(null);
  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return previewUrl;
}

const INPUT_CLASS =
  "w-full px-3 py-2 rounded-xl bg-hearth-950/90 border border-[#272729] focus:border-amber-400/60 focus:outline-none text-xs text-cream-50 placeholder:text-cream-300/40 transition";

const ANIMAL_NEEDS = [
  { id: "blanket", label: "Blanket" },
  { id: "food", label: "Food" },
  { id: "foster", label: "Foster" },
  { id: "vet_care", label: "Vet Care" },
];

export default function ActionHub({ member, onOpenAuth, onCreated, onError }) {
  const [submitting, setSubmitting] = useState(false);
  const [aiStatus, setAiStatus] = useState(null);
  const [animalForm, setAnimalForm] = useState({
    species: ANIMAL_SPECIES[0] || "Dog",
    needs: ["blanket", "food"],
    lat: LOCATION_PRESETS[0].lat,
    lng: LOCATION_PRESETS[0].lng,
    notes: "",
    file: null,
  });

  const animalPreview = useFilePreview(animalForm.file);

  useEffect(() => {
    getCurrentLocationOnce()
      .then((pos) => {
        setAnimalForm((prev) => ({
          ...prev,
          lat: Number(pos.lat.toFixed(5)),
          lng: Number(pos.lng.toFixed(5)),
        }));
      })
      .catch(() => {});
  }, []);

  const ensureAuth = () => {
    if (!member) {
      onError?.("Please sign in first to pin a street animal.");
      onOpenAuth?.();
      return false;
    }
    return true;
  };

  const toggleAnimalNeed = (tag) => {
    setAnimalForm((prev) => ({
      ...prev,
      needs: prev.needs.includes(tag)
        ? prev.needs.filter((t) => t !== tag)
        : [...prev.needs, tag],
    }));
  };

  const handleUseLocationOnce = async () => {
    try {
      const pos = await getCurrentLocationOnce();
      setAnimalForm((prev) => ({
        ...prev,
        lat: Number(pos.lat.toFixed(5)),
        lng: Number(pos.lng.toFixed(5)),
      }));
    } catch (err) {
      onError?.(err?.message || "Could not read current location.");
    }
  };

  const handleCreateAnimal = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    if (!animalForm.file) {
      onError?.("Please attach a photo proof for automated Rekognition + Bedrock verification.");
      return;
    }
    setSubmitting(true);
    setAiStatus("Requesting S3 presigned upload URL...");
    try {
      const presign = await apiFetch("/uploads/presign", {
        method: "POST",
        body: JSON.stringify({
          contentType: animalForm.file.type || "image/jpeg",
          entityType: "ANIMAL",
        }),
      });
      setAiStatus("Creating rescue pin in DynamoDB...");
      const created = await apiFetch("/animals", {
        method: "POST",
        body: JSON.stringify({
          species: animalForm.species,
          needs: animalForm.needs,
          photoKey: presign.photoKey || presign.key,
          lat: Number(animalForm.lat),
          lng: Number(animalForm.lng),
          notes: animalForm.notes.trim(),
        }),
      });
      setAiStatus("Uploading photo to S3 for Rekognition + Bedrock triage...");
      await uploadFileToPresignedUrl(presign.uploadUrl, animalForm.file);
      setAiStatus(
        `Pin ${created.pinId || created.animalId || ""} created (${created.status || "PENDING_AI"}). AI pipeline running via S3 trigger.`
      );
      setAnimalForm((prev) => ({ ...prev, notes: "", file: null }));
      onCreated?.(`Street ${animalForm.species} pin submitted for AI triage.`);
    } catch (err) {
      setAiStatus(null);
      onError?.(err?.message || "Failed to pin street animal.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="divide-y divide-[#272729]">
      <div className="flex items-center gap-2.5 pb-4">
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#1A282D] text-sky-300">
          <PawPrint className="h-4 w-4" />
        </div>
        <div>
          <h2 className="font-display text-lg font-semibold text-cream-100">
            Pin Street Animal + AI Triage
          </h2>
          <p className="text-xs text-cream-200/70">
            S3 presigned upload → Rekognition &amp; Bedrock winter rescue triage
          </p>
        </div>
      </div>

      <div className="space-y-4 pt-4">

      {aiStatus && (
        <div className="flex items-center gap-2 rounded-xl border border-[#14B8A6]/40 bg-[#14B8A6]/10 p-3 text-xs text-[#14B8A6]">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>{aiStatus}</span>
        </div>
      )}

      <form onSubmit={handleCreateAnimal} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-cream-200/80">Species</label>
            <select
              value={animalForm.species}
              onChange={(e) => setAnimalForm((p) => ({ ...p, species: e.target.value }))}
              className={INPUT_CLASS}
            >
              {ANIMAL_SPECIES.map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs text-cream-200/80">Location Preset</label>
            <select
              onChange={(e) => {
                const found = LOCATION_PRESETS.find((p) => p.label === e.target.value);
                if (found) {
                  setAnimalForm((p) => ({ ...p, lat: found.lat, lng: found.lng }));
                }
              }}
              className={INPUT_CLASS}
            >
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs text-cream-200/80">Immediate Needs</label>
          <div className="flex flex-wrap gap-2">
            {ANIMAL_NEEDS.map((tag) => {
              const active = animalForm.needs.includes(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => toggleAnimalNeed(tag.id)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-[#14B8A6] text-hearth-950 font-semibold"
                      : "border border-[#272729] bg-[#1A282D] text-cream-200/80"
                  }`}
                >
                  {tag.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs text-cream-200/80">Coordinates (Lat / Lng)</label>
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
              value={animalForm.lat}
              onChange={(e) => setAnimalForm((p) => ({ ...p, lat: e.target.value }))}
              className={INPUT_CLASS}
            />
            <input
              type="number"
              step="any"
              required
              value={animalForm.lng}
              onChange={(e) => setAnimalForm((p) => ({ ...p, lng: e.target.value }))}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">Rescue Notes</label>
          <textarea
            rows={2}
            value={animalForm.notes}
            onChange={(e) => setAnimalForm((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Landmark, collar/injury details, or safe spot"
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs text-cream-200/80">
            Photo Proof (required for Rekognition + Bedrock triage)
          </label>
          {animalPreview ? (
            <div className="relative overflow-hidden rounded-xl border border-[#272729]">
              <img src={animalPreview} alt="Animal preview" className="h-44 w-full object-cover" />
              <button
                type="button"
                onClick={() => setAnimalForm((p) => ({ ...p, file: null }))}
                className="absolute right-2 top-2 rounded-lg bg-black/70 p-1.5 text-cream-100 hover:bg-black"
                aria-label="Remove photo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#272729] bg-hearth-950/60 p-4 text-xs text-cream-200/80 hover:border-amber-400/50">
              <Camera className="h-4 w-4 text-amber-300" />
              <span>Upload Street Animal Photo (JPG / PNG)</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) =>
                  setAnimalForm((p) => ({ ...p, file: e.target.files?.[0] || null }))
                }
              />
            </label>
          )}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-[#FF4500] py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Submitting Rescue Pin..." : "Pin Street Animal for AI Triage"}
        </button>
      </form>
      </div>
    </div>
  );
}
