import React, { useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  LogIn,
  MapPin,
  PackageCheck,
  RefreshCw,
} from "lucide-react";
import { apiFetch } from "../api.js";

function OtpPinPad({ value, onChange, disabled }) {
  const inputRefs = useRef([]);
  const digits = [0, 1, 2, 3].map((i) => value[i] || "");

  const updateAt = (idx, char) => {
    const clean = char.replace(/\D/g, "");
    const next = [...digits];
    if (!clean) {
      next[idx] = "";
      onChange(next.join(""));
      return;
    }
    next[idx] = clean.slice(-1);
    onChange(next.join(""));
    if (idx < 3) inputRefs.current[idx + 1]?.focus();
  };

  const handleKeyDown = (idx, e) => {
    if (e.key === "Backspace" && !digits[idx] && idx > 0) {
      inputRefs.current[idx - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 4);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    const focusIdx = Math.min(3, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  };

  return (
    <div className="flex items-center gap-2" onPaste={handlePaste}>
      {[0, 1, 2, 3].map((idx) => (
        <input
          key={idx}
          ref={(el) => (inputRefs.current[idx] = el)}
          type="text"
          inputMode="numeric"
          maxLength={1}
          disabled={disabled}
          value={digits[idx]}
          onChange={(e) => updateAt(idx, e.target.value)}
          onKeyDown={(e) => handleKeyDown(idx, e)}
          aria-label={`OTP digit ${idx + 1}`}
          className="w-11 h-11 rounded-xl bg-hearth-950 border border-cream-100/15 focus:border-amberwarm-400 focus:ring-2 focus:ring-amberwarm-400/20 focus:outline-none text-center font-mono text-base font-bold text-cream-50 transition"
        />
      ))}
    </div>
  );
}

export default function MyRelays({ member, relays, onOpenAuth, onRefresh, onConfirmed, onError }) {
  const [otpInputs, setOtpInputs] = useState({});
  const [confirmingId, setConfirmingId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const handleCopyOtp = (relayId, otp) => {
    navigator.clipboard?.writeText(String(otp)).catch(() => {});
    setCopiedId(relayId);
    window.setTimeout(() => setCopiedId(null), 1600);
  };

  const handleConfirm = async (relayId) => {
    const otp = (otpInputs[relayId] || "").trim();
    if (otp.length !== 4 || !/^\d{4}$/.test(otp)) {
      onError("Enter all 4 digits of the handover OTP shown by the shelter/volunteer.");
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
    <div className="space-y-4 animate-fade-up">
      <div className="frost-card rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-cream-50">
            My Relays &amp; 4-Digit OTP Handover
          </h2>
          <p className="text-xs text-cream-300/75 mt-0.5">
            Atomic multi-donor pickup bundles locked via DynamoDB TransactWriteItems.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!member && (
            <button
              type="button"
              onClick={onOpenAuth}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 text-xs font-bold text-hearth-950 shadow-hearth"
            >
              <LogIn className="w-3.5 h-3.5" /> Sign In
            </button>
          )}
          <button
            type="button"
            onClick={onRefresh}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-hearth-950/90 border border-cream-100/12 text-xs text-cream-200 hover:border-amberwarm-400/40 hover:text-amberwarm-300 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {!member ? (
        <div className="frost-card rounded-3xl p-12 text-center text-xs text-cream-300/75 space-y-4 border-dashed">
          <p className="text-sm text-cream-200">
            Sign in with your Cognito VerifiedMember account to view and confirm claimed relays.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 text-hearth-950 font-bold shadow-hearth"
          >
            <LogIn className="w-4 h-4" /> Sign In Now
          </button>
        </div>
      ) : relays.length === 0 ? (
        <div className="frost-card rounded-3xl p-12 text-center text-sm text-cream-300/75 border-dashed">
          No claimed relays yet. Open{" "}
          <strong className="text-amberwarm-300">Live Relief Map &rarr; I&apos;m Heading Out</strong>{" "}
          to lock your first multi-donor bundle.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {relays.map((relay) => {
            const isDone = relay.state === "DONE";
            return (
              <div
                key={relay.relayId}
                className={`frost-card rounded-3xl p-5 space-y-4 relative overflow-hidden ${
                  isDone ? "border-pine-400/35" : "border-amberwarm-400/25"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-lg font-semibold text-cream-50">
                      {relay.needTitle || relay.needId}
                    </div>
                    <div className="text-[11px] text-cream-300/65 font-mono mt-0.5">
                      {relay.relayId} &bull; {relay.totalQty} units &bull; +{relay.detourKm || 0} km
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase border ${
                      isDone
                        ? "bg-pine-500/15 text-pine-300 border-pine-400/35 animate-stamp-in"
                        : "bg-amberwarm-400/15 text-amberwarm-300 border-amberwarm-400/35"
                    }`}
                  >
                    {isDone ? "DELIVERED" : relay.state}
                  </span>
                </div>

                {/* Numbered Pickup Stop Timeline */}
                <div className="space-y-2 relative pl-4 before:absolute before:left-[5px] before:top-2 before:bottom-2 before:w-px before:bg-cream-100/15">
                  {(relay.stops || []).map((stop, idx) => (
                    <div
                      key={`${relay.relayId}-${stop.offerId}`}
                      className="relative flex items-center justify-between px-3 py-2 rounded-xl bg-hearth-950/85 border border-cream-100/[0.07] text-xs"
                    >
                      <span className="absolute -left-[15px] top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-pine-400 border-2 border-hearth-900" />
                      <span className="flex items-center gap-2 text-cream-100 truncate pr-2">
                        <MapPin className="w-3.5 h-3.5 text-pine-300 shrink-0" />
                        <span className="truncate">
                          <strong className="text-cream-300/80">#{idx + 1}</strong>{" "}
                          {stop.title || stop.offerId}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-pine-300 shrink-0">
                        {stop.qty} u
                      </span>
                    </div>
                  ))}
                </div>

                {isDone ? (
                  <div className="flex items-center gap-2.5 text-xs text-pine-300 bg-pine-500/10 border border-pine-400/30 rounded-2xl px-3.5 py-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      Handover verified at <span className="font-mono">{relay.confirmedAt}</span>
                    </span>
                  </div>
                ) : (
                  <div className="space-y-3 pt-3 border-t border-cream-100/[0.08]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-cream-300/75 flex items-center gap-1.5">
                        <KeyRound className="w-3.5 h-3.5 text-amberwarm-300" /> Handover Code
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyOtp(relay.relayId, relay.handoverOtp)}
                        className="inline-flex items-center gap-1.5 font-mono font-bold tracking-[0.2em] text-amberwarm-300 bg-amberwarm-400/12 border border-amberwarm-400/30 hover:bg-amberwarm-400/20 px-2.5 py-1 rounded-lg transition"
                        title="Click to copy OTP"
                      >
                        {relay.handoverOtp}
                        {copiedId === relay.relayId ? (
                          <Check className="w-3 h-3 text-pine-300" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                      <OtpPinPad
                        value={otpInputs[relay.relayId] || ""}
                        disabled={confirmingId === relay.relayId}
                        onChange={(val) =>
                          setOtpInputs((prev) => ({ ...prev, [relay.relayId]: val }))
                        }
                      />
                      <button
                        type="button"
                        disabled={confirmingId === relay.relayId}
                        onClick={() => handleConfirm(relay.relayId)}
                        className="flex-1 min-w-[140px] h-11 px-4 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 hover:from-amberwarm-300 hover:to-amberwarm-400 disabled:opacity-50 text-hearth-950 text-xs font-bold shadow-hearth transition flex items-center justify-center gap-1.5"
                      >
                        <PackageCheck className="w-4 h-4" />
                        {confirmingId === relay.relayId ? "Verifying..." : "Confirm Drop-off"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
