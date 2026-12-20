import React, { useState } from "react";
import { X, ShieldCheck, KeyRound, Mail, User, AlertTriangle } from "lucide-react";
import {
  confirmMemberSignUp,
  isCognitoConfigured,
  signInMember,
  signUpMember,
} from "../api";
import { ENTITY_TYPES } from "../constants";

export default function AuthModal({ open, onClose, onAuthenticated }) {
  const [mode, setMode] = useState("signin"); // signin | signup | confirm
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [entityType, setEntityType] = useState("individual");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  if (!open) return null;

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setNotice("");
    if (!isCognitoConfigured) {
      setError("Cognito is not configured in frontend/.env.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "signin") {
        const res = await signInMember(email.trim(), password);
        if (res?.nextStep?.signInStep === "CONFIRM_SIGN_UP") {
          setNotice("Please verify your email with the 6-digit code sent to you.");
          setMode("confirm");
          return;
        }
        onAuthenticated?.();
        onClose();
      } else if (mode === "signup") {
        const res = await signUpMember({
          email: email.trim(),
          password,
          name: name.trim(),
          entityType,
        });
        if (res?.isSignUpComplete) {
          setNotice("Account created. You can sign in now.");
          setMode("signin");
        } else {
          setNotice("Verification code sent to your email.");
          setMode("confirm");
        }
      } else if (mode === "confirm") {
        await confirmMemberSignUp(email.trim(), code.trim());
        setNotice("Email verified! Sign in with your password.");
        setMode("signin");
      }
    } catch (err) {
      if (err?.name === "UserAlreadyAuthenticatedException") {
        onAuthenticated?.();
        onClose();
        return;
      }
      setError(err?.message || "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="frost-card relative w-full max-w-md rounded-2xl p-6 text-cream-100">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-cream-200/70 hover:bg-white/10 hover:text-cream-100"
          aria-label="Close authentication modal"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex items-center gap-2.5">
          <img
            src="/kindturtle-logo.jpg"
            alt="KindTurtle logo"
            className="h-10 w-10 rounded-full bg-white p-0.5 object-contain ring-1 ring-[#272729]"
          />
          <div>
            <h2 className="font-display text-lg font-semibold">
              {mode === "signin"
                ? "Sign in to KindTurtle"
                : mode === "signup"
                  ? "Join KindTurtle"
                  : "Verify Your Email"}
            </h2>
            <p className="text-xs text-cream-200/70">
              Amazon Cognito authentication for all relief actions
            </p>
          </div>
        </div>

        <div className="mb-4 flex gap-1.5 rounded-xl bg-white/5 p-1 text-xs">
          {[
            { id: "signin", label: "Sign In" },
            { id: "signup", label: "Sign Up" },
            { id: "confirm", label: "Verify Code" },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMode(tab.id);
                setError("");
                setNotice("");
              }}
              className={`flex-1 rounded-lg py-1.5 font-medium transition ${
                mode === tab.id
                  ? "bg-amber-400/20 text-amber-200"
                  : "text-cream-200/70 hover:text-cream-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-2.5 text-xs text-rose-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="mb-3 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-200">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs text-cream-200/80">Email</label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cream-200/40" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="member@example.org"
                className="w-full rounded-xl border border-white/10 bg-hearth-950/70 py-2 pl-9 pr-3 text-sm text-cream-100 outline-none focus:border-amber-400/50"
              />
            </div>
          </div>

          {mode === "signup" && (
            <>
              <div>
                <label className="mb-1 block text-xs text-cream-200/80">Full Name / Org Name</label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cream-200/40" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Asha Care Home"
                    className="w-full rounded-xl border border-white/10 bg-hearth-950/70 py-2 pl-9 pr-3 text-sm text-cream-100 outline-none focus:border-amber-400/50"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs text-cream-200/80">
                  Your Role / Category
                </label>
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
            </>
          )}

          {mode !== "confirm" ? (
            <div>
              <label className="mb-1 block text-xs text-cream-200/80">Password</label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-cream-200/40" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/10 bg-hearth-950/70 py-2 pl-9 pr-3 text-sm text-cream-100 outline-none focus:border-amber-400/50"
                />
              </div>
              {mode === "signup" && (
                <ul className="mt-2 grid grid-cols-2 gap-1 text-[11px]">
                  {[
                    { ok: password.length >= 8, label: "8+ characters" },
                    { ok: /[A-Z]/.test(password), label: "Uppercase letter" },
                    { ok: /[a-z]/.test(password), label: "Lowercase letter" },
                    { ok: /[0-9]/.test(password), label: "Number" },
                    { ok: /[^A-Za-z0-9]/.test(password), label: "Symbol (!@#$)" },
                  ].map((rule) => (
                    <li
                      key={rule.label}
                      className={rule.ok ? "text-emerald-300" : "text-cream-200/50"}
                    >
                      {rule.ok ? "✓" : "○"} {rule.label}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div>
              <label className="mb-1 block text-xs text-cream-200/80">
                6-digit Email Verification Code
              </label>
              <input
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-white/10 bg-hearth-950/70 px-3 py-2 font-mono text-sm tracking-widest text-cream-100 outline-none focus:border-amber-400/50"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-2 w-full rounded-xl bg-amber-400 py-2.5 text-sm font-semibold text-hearth-950 transition hover:bg-amber-300 disabled:opacity-50"
          >
            {busy
              ? "Please wait..."
              : mode === "signin"
                ? "Sign In"
                : mode === "signup"
                  ? "Create Account"
                  : "Confirm Verification"}
          </button>
        </form>
      </div>
    </div>
  );
}
