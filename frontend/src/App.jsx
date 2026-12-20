import React, { useCallback, useEffect, useState } from "react";
import {
  Search,
  Bell,
  Snowflake,
  Home,
  Map as MapIcon,
  PawPrint,
  Truck,
  BarChart3,
  PackagePlus,
  HeartHandshake,
  LogIn,
  LogOut,
  Shield,
  ShieldCheck,
  Menu,
  X,
  Info,
} from "lucide-react";
import {
  apiFetch,
  getSignedInMember,
  isApiConfigured,
  signOutMember,
} from "./api";
import SnowAmbience from "./components/SnowAmbience";
import HomeFeed from "./components/HomeFeed";
import MapView from "./components/MapView";
import ActionHub from "./components/ActionHub";
import MyRelays from "./components/MyRelays";
import ImpactDashboard from "./components/ImpactDashboard";
import PostNeedWizard from "./components/PostNeedWizard";
import DonationWizard from "./components/DonationWizard";
import HeadingOutDrawer from "./components/HeadingOutDrawer";
import AuthModal from "./components/AuthModal";
import AdminVerification from "./components/AdminVerification";
import WhyKindTurtle from "./components/WhyKindTurtle";

const PRIVACY_TIERS = ["NONE", "ROUTE", "ALL"];

export default function App() {
  const [activeTab, setActiveTab] = useState("feed");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [snowEnabled, setSnowEnabled] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [notifyTier, setNotifyTier] = useState("ROUTE");

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [authOpen, setAuthOpen] = useState(false);

  const [needs, setNeeds] = useState([]);
  const [donations, setDonations] = useState([]);
  const [animals, setAnimals] = useState([]);
  const [relays, setRelays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [linkedNeed, setLinkedNeed] = useState(null);
  const [headingOutOpen, setHeadingOutOpen] = useState(false);
  const [selectedNeedForRelay, setSelectedNeedForRelay] = useState(null);

  const refreshUser = useCallback(async () => {
    const member = await getSignedInMember();
    setUser(member);
    if (member && isApiConfigured) {
      try {
        const prof = await apiFetch("/profile");
        setProfile(prof);
        if (prof?.notifyTier) setNotifyTier(prof.notifyTier);
      } catch {
        // Profile fetch is optional on initial load
      }
    } else {
      setProfile(null);
    }
  }, []);

  const loadData = useCallback(async () => {
    if (!isApiConfigured) {
      setError("VITE_API_BASE_URL is not configured in frontend/.env.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const [needsRes, donationsRes, animalsRes] = await Promise.all([
        apiFetch("/needs").catch(() => ({ items: [] })),
        apiFetch("/donations").catch(() => ({ items: [] })),
        apiFetch("/animals").catch(() => ({ items: [] })),
      ]);
      setNeeds(needsRes.items || needsRes.needs || []);
      setDonations(donationsRes.items || donationsRes.donations || []);
      setAnimals(animalsRes.items || animalsRes.animals || []);

      if (user) {
        const relaysRes = await apiFetch("/relays").catch(() => ({ items: [] }));
        setRelays(relaysRes.items || relaysRes.relays || []);
      } else {
        setRelays([]);
      }
    } catch (err) {
      setError(err?.message || "Failed to load live data from AWS.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePrivacyChange(tier) {
    setNotifyTier(tier);
    if (!user || !isApiConfigured) return;
    try {
      await apiFetch("/profile", {
        method: "PUT",
        body: JSON.stringify({ notifyTier: tier }),
      });
    } catch {
      // Keep UI responsive; profile sync will retry on next update
    }
  }

  async function handleSignOut() {
    await signOutMember();
    setUser(null);
    setRelays([]);
  }

  function requireAuthThen(fn) {
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const hasSubmittedVerification =
      Boolean(profile?.verified) ||
      ["PENDING", "VERIFIED"].includes((profile?.verificationStatus || "").toUpperCase());
    if (!hasSubmittedVerification) {
      setError("Please submit your verification request in Admin Verify before posting or joining relays.");
      setActiveTab("admin");
      return;
    }
    fn();
  }

  const navItems = [
    { id: "feed", label: "Home Feed", icon: Home },
    { id: "map", label: "Live Map", icon: MapIcon },
    { id: "action", label: "Pin Animal + AI", icon: PawPrint },
    { id: "relays", label: "My Relays", icon: Truck },
    { id: "impact", label: "Impact Dashboard", icon: BarChart3 },
    { id: "post-need", label: "Post Need", icon: PackagePlus },
    { id: "donate", label: "Offer Donation", icon: HeartHandshake },
    { id: "why", label: "Why KindTurtle", icon: Info },
    { id: "admin", label: "Admin Verify", icon: ShieldCheck },
  ];

  return (
    <div className="winter-canvas-bg min-h-screen text-cream-100">
      <SnowAmbience enabled={snowEnabled && activeTab === "feed"} />

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-hearth-950/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              className="rounded-xl border border-white/10 bg-white/5 p-2 text-cream-200/80 hover:border-amber-400/40 hover:text-cream-100"
              aria-label="Toggle navigation menu"
            >
              {sidebarOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("feed")}
              className="flex items-center gap-2.5 text-left"
            >
              <img
                src="/kindturtle-logo.jpg"
                alt="KindTurtle logo"
                className="h-9 w-9 rounded-full bg-white p-0.5 object-contain ring-1 ring-[#272729]"
              />
              <div>
                <span className="font-display text-lg font-bold tracking-tight text-cream-100">
                  KindTurtle
                </span>
                <span className="hidden text-[11px] text-cream-200/60 sm:block">
                  Let&apos;s bring happiness to someone&apos;s face
                </span>
              </div>
            </button>
          </div>

          <div className="relative flex-1 max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-cream-200/50" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (activeTab !== "feed") setActiveTab("feed");
              }}
              placeholder="Search kindturtle (needs, verified NGOs, donations)..."
              className="w-full rounded-full border border-[#272729] bg-[#1A282D]/60 py-2 pl-10 pr-8 text-xs text-cream-100 placeholder:text-cream-200/45 outline-none focus:border-[#14B8A6]/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-2 rounded-full p-0.5 text-cream-200/60 hover:text-cream-100"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSnowEnabled((s) => !s)}
              className={`rounded-xl border p-2 transition ${
                snowEnabled
                  ? "border-sky-400/30 bg-sky-500/10 text-sky-200"
                  : "border-white/10 bg-white/5 text-cream-200/60"
              }`}
              title="Toggle snow ambience"
              aria-label="Toggle snow ambience"
            >
              <Snowflake className="h-4 w-4" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative rounded-xl border border-white/10 bg-white/5 p-2 text-cream-200/80 hover:border-amber-400/30"
                title="Alerts & Privacy Tier"
                aria-label="Alerts & Privacy Tier"
              >
                <Bell className="h-4 w-4" />
                {relays.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-bold text-hearth-950">
                    {relays.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="frost-card absolute right-0 mt-2 w-64 rounded-2xl p-3 shadow-xl z-50 space-y-3">
                  <div>
                    <div className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-cream-100">
                      <Shield className="h-3.5 w-3.5 text-amber-300" />
                      Alert Privacy Tier
                    </div>
                    <div className="flex items-center gap-1 rounded-xl border border-[#272729] bg-[#0B1416] p-1 text-[11px]">
                      {PRIVACY_TIERS.map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => handlePrivacyChange(tier)}
                          className={`flex-1 rounded-lg py-1 font-mono font-medium transition ${
                            notifyTier === tier
                              ? "bg-amber-400/20 text-amber-200"
                              : "text-cream-200/60 hover:text-cream-100"
                          }`}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setBellOpen(false);
                      setActiveTab("relays");
                    }}
                    className="w-full rounded-xl bg-[#1A282D] py-2 text-xs font-medium text-cream-100 hover:bg-[#23353b]"
                  >
                    View My Relays ({relays.length})
                  </button>
                </div>
              )}
            </div>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-cream-100 hover:border-rose-400/40"
              >
                <LogOut className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden sm:inline">{user.email}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-semibold text-hearth-950 transition hover:bg-amber-300"
              >
                <LogIn className="h-3.5 w-3.5" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Hero Banner on Main Page */}
      {activeTab === "feed" && (
        <section className="mx-auto max-w-7xl px-4 pt-5">
          <div className="frost-card relative overflow-hidden rounded-3xl border border-white/10">
            <div className="grid items-center gap-6 lg:grid-cols-12">
              <div className="space-y-4 p-6 sm:p-8 lg:col-span-7">
                <h1 className="font-display text-2xl font-bold tracking-tight text-cream-100 sm:text-4xl">
                  Let&apos;s Bring Happiness to Someone&apos;s Face
                </h1>
                <p className="max-w-xl text-sm text-cream-200/80">
                  We deliver your donations to the right place • Privacy-First &amp; 100% Free
                  Volunteer Pickup &amp; Drop-Off
                </p>
                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      requireAuthThen(() => {
                        setLinkedNeed(null);
                        setActiveTab("donate");
                      })
                    }
                    className="inline-flex items-center gap-2 rounded-xl bg-[#FF5A1F] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#ff6d38]"
                  >
                    Offer Free Donation / Book Pickup →
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById("main-feed");
                      el?.scrollIntoView({ behavior: "smooth" });
                    }}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-cream-100 transition hover:border-amber-400/40"
                  >
                    Explore Active Needs
                  </button>
                </div>
                <p className="text-[11px] text-emerald-300/90">
                  ✓ Masked Donor Identity • Verified NGOs Only • Independent Recipient OTP
                </p>
              </div>
              <div className="relative h-56 w-full lg:col-span-5 lg:h-72">
                <img
                  src="/hero-shelter.jpg"
                  alt="Volunteer sheltering an elderly person and sleeping street dog from rain"
                  className="h-full w-full object-cover object-center"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-hearth-950/90 via-hearth-950/20 to-transparent lg:from-hearth-950/80" />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Collapsible Side Navigation Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="frost-card relative z-10 flex h-full w-64 flex-col border-r border-white/10 p-4">
            <div className="mb-4 flex items-center justify-between">
              <span className="font-display text-base font-bold text-cream-100">
                KindTurtle Menu
              </span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="rounded-lg p-1 text-cream-200/70 hover:bg-white/10"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setSidebarOpen(false);
                    }}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-medium transition ${
                      active
                        ? "bg-amber-400/20 text-amber-200"
                        : "text-cream-200/75 hover:bg-white/5 hover:text-cream-100"
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content + Right Sidebar */}
      <div id="main-feed" className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 py-5 lg:grid-cols-12">
        {/* Center Main Feed */}
        <main className={`min-w-0 ${activeTab === "feed" ? "lg:col-span-9" : "lg:col-span-12"}`}>
          {activeTab === "feed" && (
            <HomeFeed
              needs={needs}
              donations={donations}
              animals={animals}
              loading={loading}
              error={error}
              searchQuery={searchQuery}
              onRetry={loadData}
              onOfferDonation={(need) =>
                requireAuthThen(() => {
                  setLinkedNeed(need);
                  setActiveTab("donate");
                })
              }
              onClaimRelay={(need) =>
                requireAuthThen(() => {
                  setSelectedNeedForRelay(need);
                  setHeadingOutOpen(true);
                })
              }
            />
          )}

          {activeTab === "map" && (
            <div className="frost-card overflow-hidden rounded-2xl p-2">
              <MapView
                member={user}
                needs={needs}
                donations={donations}
                animals={animals}
                loading={loading}
                onRefresh={loadData}
                onOpenAuth={() => setAuthOpen(true)}
                onClaimSuccess={() => {
                  loadData();
                  setActiveTab("relays");
                }}
                onError={(msg) => setError(msg)}
              />
            </div>
          )}

          {activeTab === "action" && (
            <ActionHub
              member={user}
              onOpenAuth={() => setAuthOpen(true)}
              onCreated={loadData}
              onError={(msg) => setError(msg)}
            />
          )}

          {activeTab === "relays" && (
            <MyRelays
              member={user}
              relays={relays}
              onOpenAuth={() => setAuthOpen(true)}
              onConfirmed={loadData}
              onError={(msg) => setError(msg)}
            />
          )}

          {activeTab === "impact" && (
            <ImpactDashboard relays={relays} needs={needs} animals={animals} />
          )}

          {activeTab === "post-need" && (
            <PostNeedWizard
              user={user}
              onRequireAuth={() => setAuthOpen(true)}
              onSuccess={() => {
                loadData();
                setActiveTab("feed");
              }}
            />
          )}

          {activeTab === "donate" && (
            <DonationWizard
              user={user}
              linkedNeed={linkedNeed}
              onRequireAuth={() => setAuthOpen(true)}
              onSuccess={() => {
                setLinkedNeed(null);
                loadData();
                setActiveTab("feed");
              }}
            />
          )}

          {activeTab === "admin" && (
            <AdminVerification
              user={user}
              profile={profile}
              onRequireAuth={() => setAuthOpen(true)}
              onProfileUpdated={refreshUser}
            />
          )}

          {activeTab === "why" && (
            <WhyKindTurtle
              onOfferDonation={() =>
                requireAuthThen(() => {
                  setLinkedNeed(null);
                  setActiveTab("donate");
                })
              }
              onExploreFeed={() => setActiveTab("feed")}
            />
          )}
        </main>

        {/* Right Sidebar (Home Page Only) */}
        {activeTab === "feed" && (
          <aside className="space-y-4 lg:col-span-3">
            <div className="frost-card rounded-2xl p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-cream-200/80">
                  Why Donate Through KindTurtle
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab("why")}
                  className="text-[11px] font-medium text-[#14B8A6] hover:underline"
                >
                  More →
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] text-cream-200/85">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">✓</span> Super Convenient
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">♥</span> Feel Good Factor
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">★</span> Donations Valued
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">✓</span> Transparent Process
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">✦</span> Impact Rewards
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[#14B8A6]">♣</span> Save Environment
                </div>
              </div>
            </div>
            <div className="frost-card rounded-2xl p-4">
              <h2 className="font-display text-sm font-semibold text-cream-100">
                Quick Actions
              </h2>
              <div className="mt-3 space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    requireAuthThen(() => {
                      setLinkedNeed(null);
                      setActiveTab("donate");
                    })
                  }
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-3 py-2 text-xs font-semibold text-hearth-950 transition hover:bg-amber-300"
                >
                  <HeartHandshake className="h-4 w-4" />
                  Offer Free Donation
                </button>
                <button
                  type="button"
                  onClick={() => requireAuthThen(() => setActiveTab("post-need"))}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-semibold text-cream-100 transition hover:border-amber-400/40"
                >
                  <PackagePlus className="h-4 w-4 text-amber-300" />
                  Post Need
                </button>
              </div>
            </div>

            <div className="frost-card rounded-2xl p-4">
              <h2 className="font-display text-sm font-semibold text-cream-100">
                How Things Work
              </h2>
              <ol className="mt-3 space-y-2.5 text-xs">
                {[
                  {
                    step: "1",
                    title: "Admin Verification",
                    desc: "Donors, volunteers & NGOs get verified first.",
                  },
                  {
                    step: "2",
                    title: "Post Need or Offer",
                    desc: "Matched by category, age group & condition.",
                  },
                  {
                    step: "3",
                    title: "Route & Vicinity Match",
                    desc: "Volunteers claim pickups along their travel path.",
                  },
                  {
                    step: "4",
                    title: "Dual-OTP Handover",
                    desc: "Pickup OTP + NGO Delivery OTP confirm impact.",
                  },
                ].map((item) => (
                  <li key={item.step} className="flex items-start gap-2.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#1A282D] font-mono text-[11px] font-bold text-[#14B8A6]">
                      {item.step}
                    </span>
                    <div>
                      <div className="font-medium text-cream-100">{item.title}</div>
                      <div className="text-[11px] text-cream-200/65">{item.desc}</div>
                    </div>
                  </li>
                ))}
              </ol>
              <button
                type="button"
                onClick={() => setActiveTab("why")}
                className="mt-3 w-full rounded-xl border border-[#272729] bg-[#1A282D] py-2 text-xs font-medium text-[#14B8A6] transition hover:border-[#14B8A6]/40"
              >
                Why use KindTurtle? →
              </button>
            </div>

            <div className="frost-card rounded-2xl p-4">
              <h2 className="font-display text-sm font-semibold text-cream-100">
                Recent Needs
              </h2>
              {needs.length === 0 ? (
                <p className="mt-2 text-xs text-cream-200/60">
                  No verified requests yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {needs.slice(0, 5).map((n) => (
                    <li
                      key={n.needId || n.id}
                      className="rounded-xl border border-[#272729] bg-[#1A282D]/40 p-2.5 text-xs"
                    >
                      <div className="font-medium text-cream-100">
                        {n.item || n.title}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-cream-200/65">
                        <span>{n.orgName || "Verified Member"}</span>
                        <span className="font-mono text-[#14B8A6]">
                          {n.remainingQty ?? n.quantity ?? 0} open
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 border-t border-[#272729] pt-2.5 text-[11px] text-cream-200/70">
                NGO-confirmed delivered:{" "}
                <span className="font-mono font-semibold text-[#14B8A6]">
                  {relays
                    .filter((r) => ["DELIVERED", "DONE"].includes((r.status || "").toUpperCase()))
                    .reduce((sum, r) => sum + Number(r.deliveredQty || r.totalQty || 0), 0)}{" "}
                  items
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>

      {headingOutOpen && (
        <HeadingOutDrawer
          member={user}
          initialPrefill={
            selectedNeedForRelay
              ? {
                  destLng: String(selectedNeedForRelay.lng ?? "75.8200"),
                  destLat: String(selectedNeedForRelay.lat ?? "26.9300"),
                  category: selectedNeedForRelay.category || "",
                }
              : undefined
          }
          onOpenAuth={() => setAuthOpen(true)}
          onClose={() => setHeadingOutOpen(false)}
          onRouteMatched={() => {}}
          onError={() => {}}
          onClaimSuccess={() => {
            setHeadingOutOpen(false);
            loadData();
            setActiveTab("relays");
          }}
        />
      )}

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onAuthenticated={refreshUser}
      />
    </div>
  );
}
