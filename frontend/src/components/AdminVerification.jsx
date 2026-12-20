import React, { useState } from "react";
import { ShieldCheck, CheckCircle2, XCircle, Clock, AlertTriangle } from "lucide-react";
import { apiFetch } from "../api";
import { ENTITY_TYPES } from "../constants";

export default function AdminVerification({
  user,
  profile,
  onRequireAuth,
  onProfileUpdated,
}) {
  const [orgName, setOrgName] = useState(profile?.orgName || user?.name || "");
  const [entityType, setEntityType] = useState(profile?.entityType || "individual");
  const [idReference, setIdReference] = useState(profile?.idReference || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function handleRequestVerification(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth?.();
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({
          orgName: orgName.trim(),
          entityType,
          idReference: idReference.trim(),
          verificationStatus: "PENDING",
          verificationRequestedAt: new Date().toISOString(),
        }),
      });
      setNotice("Verification request submitted to Admin Portal.");
      onProfileUpdated?.();
    } catch (err) {
      setError(err?.message || "Failed to submit verification request.");
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminDecision(decision) {
    if (!user) {
      onRequireAuth?.();
      return;
    }
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({
          verificationStatus: decision,
          verified: decision === "VERIFIED",
          reviewedAt: new Date().toISOString(),
        }),
      });
      setNotice(`Status updated to ${decision}.`);
      onProfileUpdated?.();
    } catch (err) {
      setError(err?.message || "Failed to update verification status.");
    } finally {
      setBusy(false);
    }
  }

  const status = profile?.verificationStatus || (profile?.verified ? "VERIFIED" : "UNVERIFIED");
  const isAdmin = Boolean(
    profile?.isAdmin ||
      profile?.role === "admin" ||
      profile?.entityType === "admin" ||
      (user?.email || "").toLowerCase().includes("admin")
  );

  return (
    <div className="divide-y divide-[#272729]">
      <div className="pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-400/15 text-amber-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-cream-100">
                Admin &amp; Member Verification Portal
              </h2>
              <p className="text-xs text-cream-200/70">
                Donors, Volunteers, NGOs, Shelters, Schools &amp; Colleges must be verified
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              status === "VERIFIED"
                ? "bg-emerald-500/20 text-emerald-300"
                : status === "PENDING"
                  ? "bg-amber-400/20 text-amber-200"
                  : "bg-white/10 text-cream-200/70"
            }`}
          >
            {status === "VERIFIED" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            {status}
          </span>
        </div>

        {error && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="mt-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        <form onSubmit={handleRequestVerification} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-cream-200/80">
              Your Name / Organization Name
            </label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => setOrgName(e.target.value)}
              placeholder="e.g. Ashray Winter Shelter"
              className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs text-cream-200/80">Role / Category</label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
            >
              {ENTITY_TYPES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs text-cream-200/80">
              ID / Registration Reference (Govt ID, NGO Darpan, College ID, etc.)
            </label>
            <input
              type="text"
              required
              value={idReference}
              onChange={(e) => setIdReference(e.target.value)}
              placeholder="Enter ID or registration number"
              className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 text-sm text-cream-100 outline-none focus:border-amber-400/50"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-hearth-950 transition hover:bg-amber-300 disabled:opacity-50"
            >
              {busy ? "Submitting..." : "Submit Verification Request"}
            </button>
          </div>
        </form>
      </div>

      {/* Admin Review Queue */}
      <div className="pt-5">
        <h3 className="font-display text-base font-semibold text-cream-100">
          Admin Verification Queue
        </h3>
        <p className="mt-1 text-xs text-cream-200/70">
          Review pending member requests. Only verified members &amp; volunteers can claim or
          fulfil relays.
        </p>

        {!user || !isAdmin ? (
          <p className="mt-3 text-xs text-cream-200/60">
            Admin sign-in required to review and approve verification requests.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3 text-xs">
            <div>
              <div className="font-medium text-cream-100">
                {profile?.orgName || user.email}
              </div>
              <div className="text-cream-200/65">
                {profile?.entityType || "individual"} • Ref: {profile?.idReference || "Not provided"}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAdminDecision("VERIFIED")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 font-semibold text-emerald-300 hover:bg-emerald-500/30 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Approve
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAdminDecision("REJECTED")}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/20 px-3 py-1.5 font-semibold text-rose-300 hover:bg-rose-500/30 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
