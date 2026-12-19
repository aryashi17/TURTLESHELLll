import React, { useCallback, useEffect, useState } from "react";
import {
  Bell,
  Compass,
  HeartHandshake,
  LogIn,
  LogOut,
  MapPin,
  PackageCheck,
  PlusCircle,
  ShieldCheck,
  Snowflake,
} from "lucide-react";
import {
  apiFetch,
  confirmMemberSignUp,
  getSignedInMember,
  isApiConfigured,
  isCognitoConfigured,
  signInMember,
  signOutMember,
  signUpMember,
} from "./api.js";
import ActionHub from "./components/ActionHub.jsx";
import MapView from "./components/MapView.jsx";
import MyRelays from "./components/MyRelays.jsx";
import { ENTITY_LABEL_MAP, ENTITY_TYPES } from "./constants.js";

const PRIVACY_TIERS = [
  { id: "NONE", label: "Browse Only", desc: "Zero notifications" },
  { id: "ROUTE", label: "Along My Route", desc: "Commute & vicinity only" },
  { id: "ALL", label: "All Urgent Alerts", desc: "Cold-wave & rescue alerts" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("map");
  const [member, setMember] = useState(null);
  const [profile, setProfile] = useState({
    entityType: "individual",
    notifyTier: "ROUTE",
    name: "VerifiedMember",
  });
  const [needs, setNeeds] = useState([]);
  const [donations, setDonations] = useState([]);
  const [animals, setAnimals] = useState([]);
  const [relays, setRelays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState("signin");
  const [authForm, setAuthForm] = useState({
    email: "",
    password: "",
    name: "",
    entityType: "individual",
    code: "",
  });

  const openAuthModal = useCallback((mode = "signin") => {
    setAuthMode(mode);
    setShowAuthModal(true);
  }, []);

  const refreshData = useCallback(async () => {
    if (!isApiConfigured) return;
    setLoading(true);
    try {
      const [needsRes, donRes, animRes] = await Promise.all([
        apiFetch("/needs"),
        apiFetch("/donations"),
        apiFetch("/animals"),
      ]);
      setNeeds(needsRes.needs || []);
      setDonations(donRes.donations || []);
      setAnimals(animRes.animals || []);

      if (member) {
        try {
          const [relRes, profRes] = await Promise.all([
            apiFetch("/relays"),
            apiFetch("/profile"),
          ]);
          setRelays(relRes.relays || []);
          if (profRes?.notifyTier) {
            setProfile((prev) => ({ ...prev, ...profRes }));
          }
        } catch {
          // Protected routes require valid Cognito JWT
        }
      }
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  }, [member]);

  useEffect(() => {
    getSignedInMember().then((m) => setMember(m));
  }, []);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  const handleTierChange = async (newTier) => {
    setProfile((prev) => ({ ...prev, notifyTier: newTier }));
    if (member && isApiConfigured) {
      try {
        await apiFetch("/profile", {
          method: "PUT",
          body: JSON.stringify({ ...profile, notifyTier: newTier }),
        });
        setBanner({
          type: "success",
          text: `Privacy mode set to ${PRIVACY_TIERS.find((t) => t.id === newTier)?.label}.`,
        });
      } catch (err) {
        setBanner({ type: "error", text: err.message });
      }
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    try {
      if (authMode === "signin") {
        await signInMember(authForm.email, authForm.password);
        const signed = await getSignedInMember();
        setMember(signed);
        setShowAuthModal(false);
        setBanner({ type: "success", text: "Signed in as Unified VerifiedMember." });
      } else if (authMode === "signup") {
        await signUpMember(authForm);
        setAuthMode("confirm");
        setBanner({
          type: "success",
          text: "Verification code sent to your email. Enter it below.",
        });
      } else if (authMode === "confirm") {
        await confirmMemberSignUp(authForm.email, authForm.code);
        await signInMember(authForm.email, authForm.password);
        const signed = await getSignedInMember();
        setMember(signed);
        setShowAuthModal(false);
        setBanner({ type: "success", text: "Account verified and signed in!" });
      }
    } catch (err) {
      setBanner({ type: "error", text: err.message });
    }
  };

  const handleSignOut = async () => {
    await signOutMember();
    setMember(null);
    setRelays([]);
    setBanner({ type: "success", text: "Signed out." });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-800/80 bg-slate-900/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-sky-500 to-amber-500 flex items-center justify-center shadow-lg shadow-sky-500/20">
              <Snowflake className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-lg tracking-tight text-white">TurtleShell</h1>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" /> Zero-Tracking
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Multi-donor split fulfillment & street animal winter rescue
              </p>
            </div>
          </div>

          {/* 3-Tier Opt-In Privacy Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-950 border border-slate-800 rounded-xl p-1">
              <Bell className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1" />
              {PRIVACY_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => handleTierChange(tier.id)}
                  title={tier.desc}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                    profile.notifyTier === tier.id
                      ? "bg-sky-500 text-white shadow"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>

            {member ? (
              <div className="flex items-center gap-2 bg-slate-800/70 border border-slate-700 rounded-xl px-3 py-1.5">
                <div className="text-right">
                  <div className="text-xs font-semibold text-white">{member.email}</div>
                  <div className="text-[10px] text-sky-300">
                    {ENTITY_LABEL_MAP[profile.entityType] || "Unified Member"} • All Actions Enabled
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-700"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-xs font-semibold transition"
              >
                <LogIn className="w-4 h-4" />
                {isCognitoConfigured ? "Sign In (VerifiedMember)" : "Cognito Not Configured"}
              </button>
            )}
          </div>
        </div>

        {/* 3-Tab Shell Navigation */}
        <div className="max-w-7xl mx-auto px-4 flex gap-2 border-t border-slate-800/60">
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
              activeTab === "map"
                ? "border-sky-400 text-sky-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <Compass className="w-4 h-4" /> Live Relief Map
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("hub")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
              activeTab === "hub"
                ? "border-emerald-400 text-emerald-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <PlusCircle className="w-4 h-4" /> Post / Action Hub
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("relays")}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition ${
              activeTab === "relays"
                ? "border-amber-400 text-amber-300"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <PackageCheck className="w-4 h-4" /> My Relays ({relays.length})
          </button>
        </div>
      </header>

      {/* Status / Env Banner */}
      {!isApiConfigured && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-200 text-center">
          Configure <code className="font-mono">VITE_API_BASE_URL</code>,{" "}
          <code className="font-mono">VITE_COGNITO_USER_POOL_ID</code>, and{" "}
          <code className="font-mono">VITE_COGNITO_CLIENT_ID</code> in{" "}
          <code className="font-mono">frontend/.env</code> after running <code className="font-mono">sam deploy</code>.
        </div>
      )}
      {banner && (
        <div
          className={`px-4 py-2 text-xs font-medium flex items-center justify-between ${
            banner.type === "error"
              ? "bg-rose-500/15 text-rose-200 border-b border-rose-500/30"
              : "bg-emerald-500/15 text-emerald-200 border-b border-emerald-500/30"
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-5">
        {activeTab === "map" && (
          <MapView
            member={member}
            needs={needs}
            donations={donations}
            animals={animals}
            loading={loading}
            onRefresh={refreshData}
            onOpenAuth={() => openAuthModal("signin")}
            onClaimSuccess={(claimedRelay) => {
              setBanner({
                type: "success",
                text: `Atomic lock confirmed! Relay ${claimedRelay.relayId} OTP: ${claimedRelay.handoverOtp}`,
              });
              refreshData();
              setActiveTab("relays");
            }}
            onError={(msg) => setBanner({ type: "error", text: msg })}
          />
        )}
        {activeTab === "hub" && (
          <ActionHub
            member={member}
            onOpenAuth={() => openAuthModal("signin")}
            onCreated={(msg) => {
              setBanner({ type: "success", text: msg });
              refreshData();
              setActiveTab("map");
            }}
            onError={(msg) => setBanner({ type: "error", text: msg })}
          />
        )}
        {activeTab === "relays" && (
          <MyRelays
            member={member}
            relays={relays}
            onOpenAuth={() => openAuthModal("signin")}
            onRefresh={refreshData}
            onConfirmed={(msg) => {
              setBanner({ type: "success", text: msg });
              refreshData();
            }}
            onError={(msg) => setBanner({ type: "error", text: msg })}
          />
        )}
      </main>

      {/* Cognito Unified Member Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <HeartHandshake className="w-5 h-5 text-sky-400" />
                <h2 className="text-lg font-bold text-white">
                  {authMode === "signin"
                    ? "Sign In"
                    : authMode === "signup"
                    ? "Join as VerifiedMember"
                    : "Confirm Email Code"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="text-slate-400 hover:text-white text-sm"
              >
                Close
              </button>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              One unified account lets Old Age Homes, Orphanages, Govt Schools, NGOs, and individual
              volunteers raise needs, donate surplus, claim bundles, or pin street animals with zero
              role lock-in.
            </p>
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              />
              {authMode !== "confirm" && (
                <input
                  type="password"
                  required
                  placeholder="Password (min 8 chars, upper + lower + number)"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              )}
              {authMode === "signup" && (
                <>
                  <input
                    type="text"
                    placeholder="Display Name / Institution Name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  />
                  <select
                    value={authForm.entityType}
                    onChange={(e) => setAuthForm({ ...authForm, entityType: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                  >
                    {ENTITY_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
              {authMode === "confirm" && (
                <input
                  type="text"
                  required
                  placeholder="6-digit email verification code"
                  value={authForm.code}
                  onChange={(e) => setAuthForm({ ...authForm, code: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              )}
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-white text-sm font-semibold transition"
              >
                {authMode === "signin"
                  ? "Sign In"
                  : authMode === "signup"
                  ? "Create Unified Account"
                  : "Verify & Sign In"}
              </button>
            </form>
            <div className="mt-4 text-xs text-slate-400 flex justify-between">
              {authMode === "signin" ? (
                <button
                  type="button"
                  onClick={() => setAuthMode("signup")}
                  className="text-sky-400 hover:underline"
                >
                  New to TurtleShell? Register
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthMode("signin")}
                  className="text-sky-400 hover:underline"
                >
                  Already registered? Sign in
                </button>
              )}
              <span className="flex items-center gap-1 text-slate-500">
                <MapPin className="w-3 h-3" /> Cognito JWT Auth
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
