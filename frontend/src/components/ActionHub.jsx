import React, { useState } from "react";
import {
  Camera,
  HeartHandshake,
  LogIn,
  PackagePlus,
  PawPrint,
  Sparkles,
} from "lucide-react";
import { apiFetch, uploadFileToPresignedUrl } from "../api.js";
import {
  ANIMAL_SPECIES,
  ENTITY_TYPES,
  ITEM_PRESETS_BY_CATEGORY,
  LOCATION_PRESETS,
  RELIEF_CATEGORIES,
} from "../constants.js";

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
    <div className="space-y-4">
      <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">Unified Action Hub</h2>
          <p className="text-xs text-slate-400">
            Zero role lock-in: Old Age Homes, Orphanages, Govt Schools, NGOs, and commuters can all
            raise needs, donate surplus, or rescue street animals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!member && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In to Publish
            </button>
          )}
          {aiStatus && (
            <span className="text-xs px-3 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/30 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" /> {aiStatus}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Raise a Need */}
        <form
          onSubmit={handleCreateNeed}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-blue-300 font-bold text-sm">
              <HeartHandshake className="w-4 h-4" /> Raise a Need
            </div>

            <label className="block text-[11px] text-slate-400">
              Resident / Institution Type
              <select
                value={needForm.residentType}
                onChange={(e) => setNeedForm({ ...needForm, residentType: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {ENTITY_TYPES.filter((t) => t.id !== "individual").map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
                <option value="individual">Individual / Family in Need</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={needForm.category}
                onChange={(e) => setNeedForm({ ...needForm, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {RELIEF_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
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
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="flex flex-wrap gap-1">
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
                  className={`px-2 py-0.5 rounded-lg text-[10px] border transition ${
                    needForm.itemType === item
                      ? "bg-blue-500/20 border-blue-400 text-blue-200"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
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
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />

            <select
              onChange={(e) => applyPreset(setNeedForm, e.target.value)}
              defaultValue=""
              className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
            >
              <option value="" disabled>
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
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
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <input
                type="number"
                step="any"
                value={needForm.lng}
                onChange={(e) => setNeedForm({ ...needForm, lng: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <textarea
              rows={2}
              value={needForm.notes}
              onChange={(e) => setNeedForm({ ...needForm, notes: e.target.value })}
              placeholder="Residents / School / Shelter details"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>
          <button
            type="submit"
            disabled={submitting === "need"}
            className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-400 text-white text-xs font-bold transition"
          >
            {submitting === "need" ? "Publishing Need..." : "Publish Relief Need"}
          </button>
        </form>

        {/* Card 2: Offer Surplus Goods */}
        <form
          onSubmit={handleCreateDonation}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
              <PackagePlus className="w-4 h-4" /> Offer Surplus Goods
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={donationForm.category}
                onChange={(e) => setDonationForm({ ...donationForm, category: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {RELIEF_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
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
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <div className="flex flex-wrap gap-1">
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
                  className={`px-2 py-0.5 rounded-lg text-[10px] border transition ${
                    donationForm.itemType === item
                      ? "bg-emerald-500/20 border-emerald-400 text-emerald-200"
                      : "bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200"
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
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />

            <select
              onChange={(e) => applyPreset(setDonationForm, e.target.value)}
              defaultValue=""
              className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
            >
              <option value="" disabled>
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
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
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <input
                type="number"
                step="any"
                value={donationForm.lng}
                onChange={(e) => setDonationForm({ ...donationForm, lng: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-dashed border-slate-700 text-xs text-slate-300 cursor-pointer">
              <Camera className="w-4 h-4 text-emerald-400" />
              <span>
                {donationForm.file ? donationForm.file.name : "Optional photo (S3 -> Rekognition)"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) =>
                  setDonationForm({ ...donationForm, file: e.target.files?.[0] || null })
                }
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting === "donation"}
            className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition"
          >
            {submitting === "donation" ? "Publishing Offer..." : "Offer Surplus Inventory"}
          </button>
        </form>

        {/* Card 3: Pin a Street Animal */}
        <form
          onSubmit={handleCreateAnimal}
          className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 flex flex-col justify-between"
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
              <PawPrint className="w-4 h-4" /> Pin a Street Animal
            </div>

            <label className="block text-[11px] text-slate-400">
              Animal Species
              <select
                value={animalForm.species}
                onChange={(e) => setAnimalForm({ ...animalForm, species: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              >
                {ANIMAL_SPECIES.map((sp) => (
                  <option key={sp} value={sp}>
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
                  className={`px-2 py-0.5 rounded-lg text-[10px] border transition ${
                    animalForm.needs.includes(tag)
                      ? "bg-amber-500/20 border-amber-400 text-amber-200"
                      : "bg-slate-950 border-slate-800 text-slate-400"
                  }`}
                >
                  {tag.replace("_", " ")}
                </button>
              ))}
            </div>

            <select
              onChange={(e) => applyPreset(setAnimalForm, e.target.value)}
              defaultValue=""
              className="w-full px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300"
            >
              <option value="" disabled>
                Quick Location Preset (optional)
              </option>
              {LOCATION_PRESETS.map((p) => (
                <option key={p.label} value={p.label}>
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
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <input
                type="number"
                step="any"
                value={animalForm.lng}
                onChange={(e) => setAnimalForm({ ...animalForm, lng: e.target.value })}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
            </div>

            <textarea
              rows={2}
              value={animalForm.notes}
              onChange={(e) => setAnimalForm({ ...animalForm, notes: e.target.value })}
              placeholder="Location cue & cold condition"
              className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />

            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-950 border border-dashed border-amber-500/50 text-xs text-amber-200 cursor-pointer">
              <Camera className="w-4 h-4 text-amber-400" />
              <span>
                {animalForm.file
                  ? animalForm.file.name
                  : "Upload photo proof (Required for AI)"}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) =>
                  setAnimalForm({ ...animalForm, file: e.target.files?.[0] || null })
                }
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={submitting === "animal"}
            className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition"
          >
            {submitting === "animal" ? "Uploading & Verifying..." : "Pin Street Animal + AI Triage"}
          </button>
        </form>
      </div>
    </div>
  );
}
