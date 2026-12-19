import React, { useEffect, useState } from "react";
import {
  Camera,
  HeartHandshake,
  LogIn,
  PackagePlus,
  PawPrint,
  Sparkles,
  X,
} from "lucide-react";
import { apiFetch, uploadFileToPresignedUrl } from "../api.js";
import {
  ANIMAL_SPECIES,
  ENTITY_TYPES,
  ITEM_PRESETS_BY_CATEGORY,
  LOCATION_PRESETS,
  RELIEF_CATEGORIES,
} from "../constants.js";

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
  "w-full px-3 py-2 rounded-xl bg-hearth-950/90 border border-cream-100/12 focus:border-amberwarm-400/60 focus:outline-none text-xs text-cream-50 placeholder:text-cream-300/40 transition";

export default function ActionHub({ member, onOpenAuth, onCreated, onError }) {
  const [submitting, setSubmitting] = useState(null);

  const [needForm, setNeedForm] = useState({
    residentType: "orphanage",
    title: "Orphanage: Need 15 Wool Sweaters",
    category: "winter_clothes",
    itemType: "Wool Sweaters",
    totalQty: 15,
    lat: 26.9245,
    lng: 75.8095,
    notes: "Children aged 6-14 need warm sweaters & winter jackets",
  });

  const [donationForm, setDonationForm] = useState({
    title: "5 Winter Jackets & Hoodies",
    category: "winter_clothes",
    itemType: "Winter Jackets",
    qty: 5,
    lat: 26.915,
    lng: 75.792,
    notes: "Clean washed winter wear ready for pickup",
    file: null,
  });

  const [animalForm, setAnimalForm] = useState({
    species: "Dog",
    needs: ["blanket", "food"],
    lat: 26.9175,
    lng: 75.795,
    notes: "Shivering stray near gate needing warm blanket & food",
    file: null,
  });

  const [aiStatus, setAiStatus] = useState(null);
  const donationPreview = useFilePreview(donationForm.file);
  const animalPreview = useFilePreview(animalForm.file);

  const ensureAuth = () => {
    if (!member) {
      onError("Please sign in with VerifiedMember first to publish records.");
      onOpenAuth();
      return false;
    }
    return true;
  };

  const uploadPhoto = async (file, entityType) => {
    const presign = await apiFetch("/uploads/presign", {
      method: "POST",
      body: JSON.stringify({
        contentType: file.type || "image/jpeg",
        entityType,
      }),
    });
    await uploadFileToPresignedUrl(presign.uploadUrl, file);
    return presign.photoKey;
  };

  const applyPreset = (setter, presetLabel) => {
    const found = LOCATION_PRESETS.find((p) => p.label === presetLabel);
    if (found) {
      setter((prev) => ({ ...prev, lat: found.lat, lng: found.lng }));
    }
  };

  const toggleAnimalNeed = (tag) => {
    setAnimalForm((prev) => ({
      ...prev,
      needs: prev.needs.includes(tag)
        ? prev.needs.filter((t) => t !== tag)
        : [...prev.needs, tag],
    }));
  };

  const handleCreateNeed = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    setSubmitting("need");
    try {
      const created = await apiFetch("/needs", {
        method: "POST",
        body: JSON.stringify({
          ...needForm,
          totalQty: Number(needForm.totalQty),
          lat: Number(needForm.lat),
          lng: Number(needForm.lng),
        }),
      });
      onCreated(`Need ${created.needId} published (${created.remainingQty} remaining).`);
    } catch (err) {
      onError(err.message);
    } finally {
      setSubmitting(null);
    }
  };

  const handleCreateDonation = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    setSubmitting("donation");
    try {
      let photoKey = "";
      if (donationForm.file) {
        photoKey = await uploadPhoto(donationForm.file, "DONATION");
      }
      const created = await apiFetch("/donations", {
        method: "POST",
        body: JSON.stringify({
          title: donationForm.title,
          category: donationForm.category,
          qty: Number(donationForm.qty),
          lat: Number(donationForm.lat),
          lng: Number(donationForm.lng),
          notes: donationForm.notes,
          photoKey,
        }),
      });
      onCreated(
        `Surplus offer ${created.offerId} (${created.availableQty} units) posted${
          photoKey ? " — Rekognition + Bedrock verification triggered." : "."
        }`
      );
    } catch (err) {
      onError(err.message);
    } finally {
      setSubmitting(null);
    }
  };

  const handleCreateAnimal = async (e) => {
    e.preventDefault();
    if (!ensureAuth()) return;
    if (!animalForm.file) {
      onError("Please attach a photo proof for automated Rekognition + Bedrock verification.");
      return;
    }
    setSubmitting("animal");
    setAiStatus("Uploading photo directly to S3...");
    try {
      const photoKey = await uploadPhoto(animalForm.file, "ANIMAL");
      setAiStatus("Creating rescue pin & awaiting Rekognition + Bedrock...");
      const created = await apiFetch("/animals", {
        method: "POST",
        body: JSON.stringify({
          species: animalForm.species,
          needs: animalForm.needs,
          photoKey,
          lat: Number(animalForm.lat),
          lng: Number(animalForm.lng),
          notes: animalForm.notes,
        }),
      });
      setAiStatus(
        `Pin ${created.pinId} created (${created.status}). AI pipeline running via S3 trigger.`
      );
      onCreated(`Street ${animalForm.species} pin ${created.pinId} submitted for AI triage.`);
    } catch (err) {
      setAiStatus(null);
      onError(err.message);
    } finally {
      setSubmitting(null);
    }
  };

  const needItemPresets =
    ITEM_PRESETS_BY_CATEGORY[needForm.category] || ITEM_PRESETS_BY_CATEGORY.winter_clothes;
  const donationItemPresets =
    ITEM_PRESETS_BY_CATEGORY[donationForm.category] || ITEM_PRESETS_BY_CATEGORY.winter_clothes;

  return (
    <div className="space-y-4 animate-fade-up">
      <div className="frost-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-cream-50">Unified Action Hub</h2>
          <p className="text-xs text-cream-300/75 mt-0.5">
            One account, zero role lock-in: raise shelter needs, share surplus inventory, or pin
            street animals needing warmth.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {!member && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 text-hearth-950 text-xs font-bold shadow-hearth flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In to Publish
            </button>
          )}
          {aiStatus && (
            <span className="text-xs px-3 py-1.5 rounded-full bg-amberwarm-400/15 text-amberwarm-300 border border-amberwarm-400/30 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> {aiStatus}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Raise a Need */}
        <form
          onSubmit={handleCreateNeed}
          className="frost-card rounded-3xl p-5 space-y-4 flex flex-col justify-between border-t-2 border-t-glacier-300/70"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-glacier-400/15 border border-glacier-300/30 flex items-center justify-center">
                <HeartHandshake className="w-4 h-4 text-glacier-200" />
              </div>
              <div>
                <div className="font-display text-lg font-semibold text-cream-50 leading-none">
                  Raise a Need
                </div>
                <div className="text-[10px] uppercase tracking-wider text-glacier-300/80 mt-0.5">
                  Shelter &bull; School &bull; Home
                </div>
              </div>
            </div>

            <label className="block text-[11px] text-cream-300/75">
              Resident / Institution Type
              <select
                value={needForm.residentType}
                onChange={(e) => setNeedForm({ ...needForm, residentType: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              >
                {ENTITY_TYPES.filter((t) => t.id !== "individual").map((t) => (
                  <option key={t.id} value={t.id} className="bg-hearth-900">
                    {t.label}
                  </option>
                ))}
                <option value="individual" className="bg-hearth-900">
                  Individual / Family in Need
                </option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={needForm.category}
                onChange={(e) => setNeedForm({ ...needForm, category: e.target.value })}
                className={INPUT_CLASS}
              >
                {RELIEF_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id} className="bg-hearth-900">
                    {c.id}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                required
                value={needForm.totalQty}
                onChange={(e) => setNeedForm({ ...needForm, totalQty: e.target.value })}
                placeholder="Qty"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {needItemPresets.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() =>
                    setNeedForm((prev) => ({
                      ...prev,
                      itemType: item,
                      title: `${
                        ENTITY_TYPES.find((t) => t.id === prev.residentType)?.label.split(" /")[0] ||
                        "Shelter"
                      }: Need ${prev.totalQty} ${item}`,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-medium border transition ${
                    needForm.itemType === item
                      ? "bg-glacier-400/20 border-glacier-300/60 text-glacier-200"
                      : "bg-hearth-950/70 border-cream-100/10 text-cream-300/70 hover:text-cream-100"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <input
              type="text"
              required
              value={needForm.title}
              onChange={(e) => setNeedForm({ ...needForm, title: e.target.value })}
              placeholder="Title (e.g. Orphanage: Need 15 Wool Sweaters)"
              className={INPUT_CLASS}
            />

            <select
              onChange={(e) => applyPreset(setNeedForm, e.target.value)}
              defaultValue=""
              className={`${INPUT_CLASS} text-cream-200`}
            >
              <option value="" disabled className="bg-hearth-900">
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label} className="bg-hearth-900">
                  {p.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={needForm.lat}
                onChange={(e) => setNeedForm({ ...needForm, lat: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="number"
                step="any"
                value={needForm.lng}
                onChange={(e) => setNeedForm({ ...needForm, lng: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <textarea
              rows={2}
              value={needForm.notes}
              onChange={(e) => setNeedForm({ ...needForm, notes: e.target.value })}
              placeholder="Residents / School / Shelter details"
              className={INPUT_CLASS}
            />
          </div>
          <button
            type="submit"
            disabled={submitting === "need"}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-glacier-300 to-glacier-400 hover:opacity-95 disabled:opacity-50 text-hearth-950 text-xs font-bold shadow-glacier transition"
          >
            {submitting === "need" ? "Publishing Need..." : "Publish Relief Need"}
          </button>
        </form>

        {/* Card 2: Offer Surplus Goods */}
        <form
          onSubmit={handleCreateDonation}
          className="frost-card rounded-3xl p-5 space-y-4 flex flex-col justify-between border-t-2 border-t-pine-400/75"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-pine-500/15 border border-pine-400/30 flex items-center justify-center">
                <PackagePlus className="w-4 h-4 text-pine-300" />
              </div>
              <div>
                <div className="font-display text-lg font-semibold text-cream-50 leading-none">
                  Offer Surplus
                </div>
                <div className="text-[10px] uppercase tracking-wider text-pine-300/80 mt-0.5">
                  Multi-Donor Pool
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={donationForm.category}
                onChange={(e) => setDonationForm({ ...donationForm, category: e.target.value })}
                className={INPUT_CLASS}
              >
                {RELIEF_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id} className="bg-hearth-900">
                    {c.id}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                required
                value={donationForm.qty}
                onChange={(e) => setDonationForm({ ...donationForm, qty: e.target.value })}
                placeholder="Qty"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {donationItemPresets.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() =>
                    setDonationForm((prev) => ({
                      ...prev,
                      itemType: item,
                      title: `${prev.qty} ${item}`,
                    }))
                  }
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-medium border transition ${
                    donationForm.itemType === item
                      ? "bg-pine-500/20 border-pine-400/60 text-pine-300"
                      : "bg-hearth-950/70 border-cream-100/10 text-cream-300/70 hover:text-cream-100"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={donationForm.title}
              onChange={(e) => setDonationForm({ ...donationForm, title: e.target.value })}
              placeholder="Offer summary (e.g. 10 Wool Sweaters)"
              className={INPUT_CLASS}
            />

            <select
              onChange={(e) => applyPreset(setDonationForm, e.target.value)}
              defaultValue=""
              className={`${INPUT_CLASS} text-cream-200`}
            >
              <option value="" disabled className="bg-hearth-900">
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label} className="bg-hearth-900">
                  {p.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={donationForm.lat}
                onChange={(e) => setDonationForm({ ...donationForm, lat: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="number"
                step="any"
                value={donationForm.lng}
                onChange={(e) => setDonationForm({ ...donationForm, lng: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            {donationPreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-pine-400/35">
                <img
                  src={donationPreview}
                  alt="Donation preview"
                  className="w-full h-24 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setDonationForm({ ...donationForm, file: null })}
                  className="absolute top-2 right-2 p-1 rounded-full bg-hearth-950/80 text-cream-100 hover:bg-rose-500 transition"
                  aria-label="Remove photo"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-hearth-950/70 border border-dashed border-pine-400/35 text-xs text-cream-200 cursor-pointer hover:border-pine-400/70 transition">
                <Camera className="w-4 h-4 text-pine-300 shrink-0" />
                <span className="truncate">Optional photo (S3 &rarr; Rekognition)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    setDonationForm({ ...donationForm, file: e.target.files?.[0] || null })
                  }
                />
              </label>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting === "donation"}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-pine-400 to-pine-500 hover:opacity-95 disabled:opacity-50 text-hearth-950 text-xs font-bold transition"
          >
            {submitting === "donation" ? "Publishing Offer..." : "Offer Surplus Inventory"}
          </button>
        </form>

        {/* Card 3: Pin a Street Animal */}
        <form
          onSubmit={handleCreateAnimal}
          className="frost-card rounded-3xl p-5 space-y-4 flex flex-col justify-between border-t-2 border-t-amberwarm-400/80"
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-amberwarm-400/15 border border-amberwarm-400/35 flex items-center justify-center">
                <PawPrint className="w-4 h-4 text-amberwarm-300" />
              </div>
              <div>
                <div className="font-display text-lg font-semibold text-cream-50 leading-none">
                  Pin Street Animal
                </div>
                <div className="text-[10px] uppercase tracking-wider text-amberwarm-300/85 mt-0.5">
                  AI Triage &bull; S3 Proof
                </div>
              </div>
            </div>

            <label className="block text-[11px] text-cream-300/75">
              Animal Species
              <select
                value={animalForm.species}
                onChange={(e) => setAnimalForm({ ...animalForm, species: e.target.value })}
                className={`${INPUT_CLASS} mt-1`}
              >
                {ANIMAL_SPECIES.map((sp) => (
                  <option key={sp} value={sp} className="bg-hearth-900">
                    {sp}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-1.5">
              {["blanket", "food", "foster", "vet_care"].map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => toggleAnimalNeed(tag)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-medium border transition capitalize ${
                    animalForm.needs.includes(tag)
                      ? "bg-amberwarm-400/20 border-amberwarm-400/60 text-amberwarm-300"
                      : "bg-hearth-950/70 border-cream-100/10 text-cream-300/70"
                  }`}
                >
                  {tag.replace("_", " ")}
                </button>
              ))}
            </div>

            <select
              onChange={(e) => applyPreset(setAnimalForm, e.target.value)}
              defaultValue=""
              className={`${INPUT_CLASS} text-cream-200`}
            >
              <option value="" disabled className="bg-hearth-900">
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label} className="bg-hearth-900">
                  {p.label}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                value={animalForm.lat}
                onChange={(e) => setAnimalForm({ ...animalForm, lat: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
              <input
                type="number"
                step="any"
                value={animalForm.lng}
                onChange={(e) => setAnimalForm({ ...animalForm, lng: e.target.value })}
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>

            <textarea
              rows={2}
              value={animalForm.notes}
              onChange={(e) => setAnimalForm({ ...animalForm, notes: e.target.value })}
              placeholder="Location cue & cold condition"
              className={INPUT_CLASS}
            />

            {animalPreview ? (
              <div className="relative rounded-2xl overflow-hidden border border-amberwarm-400/45">
                <img
                  src={animalPreview}
                  alt="Animal rescue preview"
                  className="w-full h-24 object-cover"
                />
                <button
                  type="button"
                  onClick={() => setAnimalForm({ ...animalForm, file: null })}
                  className="absolute top-2 right-2 p-1 rounded-full bg-hearth-950/80 text-cream-100 hover:bg-rose-500 transition"
                  aria-label="Remove photo"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-hearth-950/70 border border-dashed border-amberwarm-400/45 text-xs text-amberwarm-300 cursor-pointer hover:border-amberwarm-400/80 transition">
                <Camera className="w-4 h-4 text-amberwarm-300 shrink-0" />
                <span className="truncate">Upload photo proof (Required for AI)</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) =>
                    setAnimalForm({ ...animalForm, file: e.target.files?.[0] || null })
                  }
                />
              </label>
            )}
          </div>
          <button
            type="submit"
            disabled={submitting === "animal"}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 hover:opacity-95 disabled:opacity-50 text-hearth-950 text-xs font-bold shadow-hearth transition"
          >
            {submitting === "animal" ? "Uploading & Verifying..." : "Pin Street Animal + AI Triage"}
          </button>
        </form>
      </div>
    </div>
  );
}
