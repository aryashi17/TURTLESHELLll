import React, { useState } from "react";
import { CheckCircle2, KeyRound, LogIn, MapPin, PackageCheck, RefreshCw } from "lucide-react";
import { apiFetch } from "../api.js";

export default function MyRelays({ member, relays, onOpenAuth, onRefresh, onConfirmed, onError }) {
  const [otpInputs, setOtpInputs] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);

  const handleConfirm = async (relayId) => {
    const otp = (otpInputs[relayId] || "").trim();
    if (!otp) {
      onError("Enter the 4-digit handover OTP shown by the shelter/volunteer.");
      return;
    }
    setConfirmingId(relayId);
    try {
      const res = await apiFetch(`/relays/${relayId}/confirm`, {
        method: "POST",
        body: JSON.stringify({ otp }),
      });
      onConfirmed(`Relay ${res.relayId} handover confirmed (${res.state}).`);
    } catch (err) {
      onError(err.message);
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-white">My Relays &amp; 4-Digit OTP Handover</h2>
          <p className="text-xs text-slate-400">
            Atomic multi-donor pickup bundles locked via DynamoDB TransactWriteItems.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!member && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-xs font-semibold text-white"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 hover:text-white"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {!member ? (
        <div className="bg-slate-900 border border-dashed border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400 space-y-3">
          <p>Sign in with your Cognito VerifiedMember account to view and confirm claimed relays.</p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-semibold"
          >
            <LogIn className="w-4 h-4" /> Sign In Now
          </button>
        </div>
      ) : relays.length === 0 ? (
        <div className="bg-slate-900 border border-dashed border-slate-800 rounded-2xl p-10 text-center text-xs text-slate-400">
          No claimed relays yet. Open <strong>Live Relief Map &rarr; I&apos;m Heading Out</strong> to
          claim a multi-donor split-fulfillment bundle.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {relays.map((relay) => (
            <div
              key={relay.relayId}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-white">
                    {relay.needTitle || relay.needId}
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {relay.relayId} • {relay.totalQty} units • +{relay.detourKm || 0} km detour
                  </div>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                    relay.state === "DONE"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-300"
                  }`}
                >
                  {relay.state}
                </span>
              </div>

              <div className="space-y-1.5">
                {(relay.stops || []).map((stop, idx) => (
                  <div
                    key={`${relay.relayId}-${stop.offerId}`}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs"
                  >
                    <span className="flex items-center gap-2 text-slate-200">
                      <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                      Stop {idx + 1}: {stop.title || stop.offerId}
                    </span>
                    <span className="font-bold text-emerald-300">{stop.qty} units</span>
                  </div>
                ))}
              </div>

              {relay.state === "DONE" ? (
                <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-3 py-2">
                  <CheckCircle2 className="w-4 h-4" />
                  Handover confirmed at {relay.confirmedAt}
                </div>
              ) : (
                <div className="space-y-2 pt-1 border-t border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400 flex items-center gap-1">
                      <KeyRound className="w-3.5 h-3.5 text-amber-400" /> Handover OTP:
                    </span>
                    <span className="font-mono font-bold tracking-widest text-amber-300 bg-amber-500/10 px-2.5 py-0.5 rounded-lg">
                      {relay.handoverOtp}
                    </span>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={4}
                      placeholder="Enter 4-digit OTP"
                      value={otpInputs[relay.relayId] || ""}
                      onChange={(e) =>
                        setOtpInputs({ ...otpInputs, [relay.relayId]: e.target.value })
                      }
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white font-mono tracking-widest"
                    />
                    <button
                      type="button"
                      disabled={confirmingId === relay.relayId}
                      onClick={() => handleConfirm(relay.relayId)}
                      className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition flex items-center gap-1.5"
                    >
                      <PackageCheck className="w-4 h-4" />
                      {confirmingId === relay.relayId ? "Verifying..." : "Confirm Handover"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
