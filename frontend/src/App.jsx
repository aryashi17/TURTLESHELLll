import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Compass,
  Eye,
  EyeOff,
  Flame,
  HeartHandshake,
  LogIn,
  LogOut,
  MapPin,
  PackageCheck,
  PawPrint,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Sparkles,
  X,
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
import SnowAmbience from "./components/SnowAmbience.jsx";
import { ENTITY_LABEL_MAP, ENTITY_TYPES } from "./constants.js";

const PRIVACY_TIERS = [
  { id: "NONE", label: "Quiet", fullLabel: "Browse Only", desc: "Zero notifications" },
  { id: "ROUTE", label: "Along Route", fullLabel: "Along My Route", desc: "Commute & vicinity only" },
  { id: "ALL", label: "All Urgent", fullLabel: "All Urgent Alerts", desc: "Cold-wave & rescue alerts" },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("map");
  const [snowOn, setSnowOn] = useState(true);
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
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState("signin");
  const [authSubmitting, setAuthSubmitting] = useState(false);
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

  // Auto-dismiss success toasts cleanly
  useEffect(() => {
    if (!banner || banner.type === "error") return;
    const timer = window.setTimeout(() => setBanner(null), 5500);
    return () => window.clearTimeout(timer);
  }, [banner]);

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

  // Live warmth ledger computed strictly from backend data
  const ledger = useMemo(() => {
    const unitsRemaining = needs.reduce((sum, n) => sum + Math.max(0, Number(n.remainingQty || 0)), 0);
    const surplusReady = donations.reduce(
      (sum, d) => sum + Math.max(0, Number(d.availableQty || 0)),
      0
    );
    const activeAnimals = animals.filter((a) => a.status !== "RESCUED" && a.status !== "REJECTED").length;
    const completedRelays = relays.filter((r) => r.state === "DONE").length;
    const activeRelays = relays.filter((r) => r.state !== "DONE").length;
    return { unitsRemaining, surplusReady, activeAnimals, completedRelays, activeRelays };
  }, [needs, donations, animals, relays]);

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
          text: `Privacy mode set to ${PRIVACY_TIERS.find((t) => t.id === newTier)?.fullLabel}.`,
        });
      } catch (err) {
        setBanner({ type: "error", text: err.message });
      }
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setAuthSubmitting(true);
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
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleSignOut = async () => {
    await signOutMember();
    setMember(null);
    setRelays([]);
    setBanner({ type: "success", text: "Signed out safely." });
  };

  return (
    <div className="min-h-screen winter-canvas-bg text-cream-100 flex flex-col relative overflow-x-clip">
      <SnowAmbience enabled={snowOn} />

      {/* Top Glass Header */}
      <header className="sticky top-0 z-30 border-b border-cream-100/[0.08] bg-hearth-950/75 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          {/* Brand Crest */}
          <button
            type="button"
            onClick={() => setActiveTab("map")}
            className="flex items-center gap-3.5 text-left group"
          >
            <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-amberwarm-400 via-amberwarm-500 to-glacier-400 p-[1px] shadow-hearth transition group-hover:scale-105">
              <div className="h-full w-full rounded-[15px] bg-hearth-950/90 flex items-center justify-center">
                <Flame className="w-5 h-5 text-amberwarm-300" />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-display text-2xl leading-none font-semibold tracking-tight text-cream-50">
                  TurtleShell
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-pine-500/12 text-pine-300 border border-pine-400/25">
                  <ShieldCheck className="w-3 h-3" /> Zero-Tracking
                </span>
              </div>
              <p className="text-[11px] text-cream-300/80 tracking-wide mt-0.5">
                Warmth routed together &bull; 5 + 10 + 5 split fulfillment
              </p>
            </div>
          </button>

          {/* Right Controls: Snow Toggle, 3-Tier Privacy, Auth */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSnowOn((s) => !s)}
              title={snowOn ? "Pause winter snow ambience" : "Enable winter snow ambience"}
              className={`h-9 w-9 rounded-xl border flex items-center justify-center transition ${
                snowOn
                  ? "bg-glacier-400/15 border-glacier-300/35 text-glacier-200"
                  : "bg-hearth-900/70 border-cream-100/10 text-cream-300/60 hover:text-cream-100"
              }`}
            >
              <Snowflake className={`w-4 h-4 ${snowOn ? "animate-spin" : ""}`} style={snowOn ? { animationDuration: "18s" } : undefined} />
            </button>

            <div className="flex items-center gap-0.5 bg-hearth-900/85 border border-cream-100/10 rounded-xl p-1">
              <Bell className="w-3.5 h-3.5 text-amberwarm-300/80 ml-2 mr-1 hidden sm:block" />
              {PRIVACY_TIERS.map((tier) => (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => handleTierChange(tier.id)}
                  title={`${tier.fullLabel} — ${tier.desc}`}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                    profile.notifyTier === tier.id
                      ? "bg-amberwarm-400 text-hearth-950 shadow-sm"
                      : "text-cream-300/75 hover:text-cream-50"
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>

            {member ? (
              <div className="flex items-center gap-2.5 bg-hearth-900/90 border border-cream-100/12 rounded-xl pl-3 pr-1.5 py-1">
                <div className="text-right">
                  <div className="text-xs font-semibold text-cream-50 leading-tight">{member.email}</div>
                  <div className="text-[10px] text-amberwarm-300/90">
                    {ENTITY_LABEL_MAP[profile.entityType] || "Unified Member"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="p-1.5 rounded-lg text-cream-300/70 hover:text-cream-50 hover:bg-hearth-800 transition"
                  title="Sign out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("signin")}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 hover:from-amberwarm-300 hover:to-amberwarm-400 text-hearth-950 text-xs font-bold shadow-hearth transition"
              >
                <LogIn className="w-3.5 h-3.5" />
                {isCognitoConfigured ? "Sign In" : "Configure Cognito"}
              </button>
            )}
          </div>
        </div>

        {/* Navigation Ribbon */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-2 border-t border-cream-100/[0.06]">
          <nav className="flex items-center gap-1">
            {[
              { id: "map", label: "Live Relief Map", icon: Compass, accent: "glacier" },
              { id: "hub", label: "Action Hub", icon: PlusCircle, accent: "pine" },
              {
                id: "relays",
                label: "My Relays",
                icon: PackageCheck,
                accent: "amber",
                badge: relays.length,
              },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const activeStyles =
                tab.accent === "glacier"
                  ? "border-glacier-300 text-glacier-200"
                  : tab.accent === "pine"
                  ? "border-pine-400 text-pine-300"
                  : "border-amberwarm-400 text-amberwarm-300";
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 sm:px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition ${
                    isActive
                      ? activeStyles
                      : "border-transparent text-cream-300/70 hover:text-cream-100"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {typeof tab.badge === "number" && tab.badge > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amberwarm-400/20 text-amberwarm-300 border border-amberwarm-400/30">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2 text-[11px] text-cream-300/70">
            <span className="w-1.5 h-1.5 rounded-full bg-pine-400 animate-pulse" />
            <span>AWS Serverless Live Grid &bull; Jaipur &amp; Beyond</span>
          </div>
        </div>
      </header>

      {/* Env Warning Strip */}
      {!isApiConfigured && (
        <div className="relative z-10 bg-amberwarm-500/12 border-b border-amberwarm-400/30 px-4 py-2 text-xs text-amberwarm-300 text-center">
          Add <code className="font-mono">VITE_API_BASE_URL</code>,{" "}
          <code className="font-mono">VITE_COGNITO_USER_POOL_ID</code>, and{" "}
          <code className="font-mono">VITE_COGNITO_CLIENT_ID</code> to{" "}
          <code className="font-mono">frontend/.env</code> to connect live AWS resources.
        </div>
      )}

      {/* Main Content Container */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Editorial Warmth Ledger Hero Strip */}
        <section className="frost-card rounded-3xl p-5 sm:p-6 animate-fade-up">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
            <div className="space-y-1.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-amberwarm-300">
                <Sparkles className="w-3.5 h-3.5" /> Winter Relief Command &bull; 2026
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-cream-50 leading-[1.1]">
                Cozy coordination for cold nights,{" "}
                <span className="italic text-amberwarm-300">verified atomically.</span>
              </h1>
              <p className="text-xs sm:text-sm text-cream-300/80 max-w-xl">
                Turn everyday commutes into multi-donor relief runs. No single donor needs 20
                garments—TurtleShell pairs <span className="font-mono text-cream-100">5 + 10 + 5</span>{" "}
                with zero background GPS tracking and DynamoDB transaction locks.
              </p>
            </div>

            {/* Live Ledger Tiles */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
              <div className="rounded-2xl bg-hearth-950/75 border border-glacier-300/20 px-3.5 py-2.5 min-w-[116px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-glacier-300/80 flex items-center gap-1">
                  <HeartHandshake className="w-3 h-3" /> Still Needed
                </div>
                <div className="font-display text-2xl font-semibold text-cream-50 mt-0.5 tabular-nums">
                  {ledger.unitsRemaining}
                </div>
                <div className="text-[10px] text-cream-300/60">units across {needs.length} pins</div>
              </div>

              <div className="rounded-2xl bg-hearth-950/75 border border-pine-400/20 px-3.5 py-2.5 min-w-[116px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-pine-300/80 flex items-center gap-1">
                  <PackageCheck className="w-3 h-3" /> Surplus Ready
                </div>
                <div className="font-display text-2xl font-semibold text-cream-50 mt-0.5 tabular-nums">
                  {ledger.surplusReady}
                </div>
                <div className="text-[10px] text-cream-300/60">{donations.length} donor offers</div>
              </div>

              <div className="rounded-2xl bg-hearth-950/75 border border-amberwarm-400/20 px-3.5 py-2.5 min-w-[116px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-amberwarm-300/90 flex items-center gap-1">
                  <PawPrint className="w-3 h-3" /> Street Animals
                </div>
                <div className="font-display text-2xl font-semibold text-cream-50 mt-0.5 tabular-nums">
                  {ledger.activeAnimals}
                </div>
                <div className="text-[10px] text-cream-300/60">needing warm rescue</div>
              </div>

              <div className="rounded-2xl bg-hearth-950/75 border border-cream-100/12 px-3.5 py-2.5 min-w-[116px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-cream-300/80 flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3 text-pine-400" /> Handovers
                </div>
                <div className="font-display text-2xl font-semibold text-cream-50 mt-0.5 tabular-nums">
                  {member ? ledger.completedRelays : "—"}
                </div>
                <div className="text-[10px] text-cream-300/60">
                  {member ? `${ledger.activeRelays} active relays` : "sign in to view"}
                </div>
              </div>
            </div>
          </div>
          <div className="hairline-gold mt-5 opacity-45" />
        </section>

        {/* Active Tab View */}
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

      {/* Footer */}
      <footer className="relative z-10 border-t border-cream-100/[0.06] py-4 px-4 sm:px-6 text-center text-[11px] text-cream-300/55">
        TurtleShell &bull; Built for Winter Hacks 2026 &bull; DynamoDB Single-Table &amp; Atomic
        Transactions &bull; Zero Background GPS Tracking
      </footer>

      {/* Floating Toast Notification */}
      {banner && (
        <div
          className={`fixed bottom-5 right-5 z-50 max-w-md w-[calc(100%-2.5rem)] rounded-2xl border px-4 py-3 shadow-2xl backdrop-blur-xl flex items-start gap-3 animate-toast-in ${
            banner.type === "error"
              ? "bg-rose-950/90 border-rose-400/40 text-rose-100"
              : "bg-hearth-900/95 border-amberwarm-400/40 text-cream-50"
          }`}
          role="status"
        >
          {banner.type === "error" ? (
            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-pine-400 shrink-0 mt-0.5" />
          )}
          <div className="text-xs leading-relaxed flex-1">{banner.text}</div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="p-1 rounded-lg text-cream-300/70 hover:text-cream-50 hover:bg-white/10 transition"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Cognito Unified Member Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 bg-hearth-950/80 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-up">
          <div className="frost-card rounded-3xl max-w-md w-full p-6 sm:p-7 shadow-2xl border-cream-100/15">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-xl bg-amberwarm-400/15 border border-amberwarm-400/30 flex items-center justify-center">
                  <HeartHandshake className="w-5 h-5 text-amberwarm-300" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-semibold text-cream-50">
                    {authMode === "signin"
                      ? "Welcome Back"
                      : authMode === "signup"
                      ? "Join TurtleShell"
                      : "Verify Your Email"}
                  </h2>
                  <p className="text-[11px] text-cream-300/70">Unified Cognito VerifiedMember</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="p-1.5 rounded-xl bg-hearth-850 text-cream-300/80 hover:text-cream-50 transition"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-cream-300/80 leading-relaxed mb-5">
              One unified account lets Old Age Homes, Orphanages, Govt Schools, NGOs, and individual
              volunteers raise needs, donate surplus, claim bundles, or rescue street animals.
            </p>

            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <input
                type="email"
                required
                placeholder="Email address"
                value={authForm.email}
                onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-hearth-950/90 border border-cream-100/12 focus:border-amberwarm-400/60 focus:outline-none text-sm text-cream-50 placeholder:text-cream-300/40 transition"
              />
              {authMode !== "confirm" && (
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    placeholder="Password (min 8 chars, upper + lower + number)"
                    value={authForm.password}
                    onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                    className="w-full pl-3.5 pr-10 py-2.5 rounded-xl bg-hearth-950/90 border border-cream-100/12 focus:border-amberwarm-400/60 focus:outline-none text-sm text-cream-50 placeholder:text-cream-300/40 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-cream-300/60 hover:text-cream-100"
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              )}
              {authMode === "signup" && (
                <>
                  <input
                    type="text"
                    placeholder="Display Name / Institution Name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-hearth-950/90 border border-cream-100/12 focus:border-amberwarm-400/60 focus:outline-none text-sm text-cream-50 placeholder:text-cream-300/40 transition"
                  />
                  <select
                    value={authForm.entityType}
                    onChange={(e) => setAuthForm({ ...authForm, entityType: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-hearth-950/90 border border-cream-100/12 focus:border-amberwarm-400/60 focus:outline-none text-sm text-cream-50 transition"
                  >
                    {ENTITY_TYPES.map((t) => (
                      <option key={t.id} value={t.id} className="bg-hearth-900">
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
                  className="w-full px-3.5 py-2.5 rounded-xl bg-hearth-950/90 border border-amberwarm-400/40 focus:border-amberwarm-400 focus:outline-none text-sm font-mono tracking-[0.25em] text-center text-cream-50 placeholder:tracking-normal placeholder:font-sans placeholder:text-cream-300/40 transition"
                />
              )}
              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-amberwarm-400 to-amberwarm-500 hover:from-amberwarm-300 hover:to-amberwarm-400 disabled:opacity-60 text-hearth-950 text-sm font-bold shadow-hearth transition mt-1"
              >
                {authSubmitting
                  ? "Working..."
                  : authMode === "signin"
                  ? "Sign In"
                  : authMode === "signup"
                  ? "Create Unified Account"
                  : "Verify & Sign In"}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-cream-100/[0.08] text-xs text-cream-300/75 flex items-center justify-between">
              {authMode === "signin" ? (
                <button
                  type="button"
                  onClick={() => setAuthMode("signup")}
                  className="text-amberwarm-300 hover:underline font-medium"
                >
                  New here? Register
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setAuthMode("signin")}
                  className="text-amberwarm-300 hover:underline font-medium"
                >
                  Already registered? Sign in
                </button>
              )}
              <span className="flex items-center gap-1 text-cream-300/50">
                <MapPin className="w-3 h-3" /> Cognito JWT
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
