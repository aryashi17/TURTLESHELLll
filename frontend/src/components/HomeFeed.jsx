import React, { useMemo, useState } from "react";
import {
  ArrowBigUp,
  ArrowBigDown,
  ShieldCheck,
  Package,
  PawPrint,
  HeartHandshake,
  Navigation,
  RefreshCw,
  AlertTriangle,
  Share2,
  Flag,
} from "lucide-react";

export default function HomeFeed({
  needs,
  donations,
  animals,
  loading,
  error,
  searchQuery,
  onRetry,
  onOfferDonation,
  onClaimRelay,
}) {
  const [filterType, setFilterType] = useState("all"); // all | needs | offers | animals
  const [votes, setVotes] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("kindturtle_votes") || "{}");
    } catch {
      return {};
    }
  });
  const [copiedId, setCopiedId] = useState(null);
  const [reportedIds, setReportedIds] = useState({});

  const posts = useMemo(() => {
    const needPosts = (needs || []).map((n) => {
      const rawAuthor = n.orgName || n.createdByName || "Verified Member";
      const author = rawAuthor.replace(/^(u\/|n\/)/i, "");
      return {
        id: `need:${n.needId || n.id}`,
        kind: "need",
        title: n.item || n.title || "Winter Relief Need",
        subtitle: author,
        category: n.category || "winter_clothes",
        ageGroup: n.ageGroup || "All Ages",
        condition: n.condition || "Clean / Intact",
        urgency: n.urgency || (Number(n.remainingQty) > 10 ? "HIGH" : "NORMAL"),
        verified: Boolean(n.verified ?? n.ngoVerified ?? true),
        qtyText: `${n.remainingQty ?? n.quantity ?? 0} / ${n.quantity ?? n.remainingQty ?? 0} open`,
        createdAt: n.createdAt || "",
        raw: n,
      };
    });

    const donationPosts = (donations || []).map((d) => {
      const rawAuthor = d.donorName || d.createdByName || "KindNeighbor";
      const author = rawAuthor.replace(/^(u\/|n\/)/i, "");
      return {
        id: `donation:${d.offerId || d.donationId || d.id}`,
        kind: "donation",
        title: d.title || d.item || "Surplus Winter Donation",
        subtitle: author,
        category: d.category || "winter_clothes",
        ageGroup: d.ageGroup || "All Ages",
        condition: d.condition || "Gently Used",
        urgency: "OFFER",
        verified: Boolean(d.verified ?? true),
        qtyText: `${d.availableQty ?? d.qty ?? d.quantity ?? 0} available`,
        photoUrl: d.photoUrl || d.imageUrl || d.mediaUrl || "",
        createdAt: d.createdAt || "",
        raw: d,
      };
    });

    const animalPosts = (animals || []).map((a) => {
      const rawAuthor = a.reportedByName || "Community Spotter";
      const author = rawAuthor.replace(/^(u\/|n\/)/i, "");
      return {
        id: `animal:${a.animalId || a.pinId || a.id}`,
        kind: "animal",
        title: `${a.species || "Street Animal"} — ${a.condition || "Needs Winter Shelter"}`,
        subtitle: author,
        category: "Street Animal",
        ageGroup: "Rescue",
        condition: a.triageStatus || a.aiSeverity || a.status || "AI Triage",
        urgency: a.urgency || "HIGH",
        verified: Boolean(a.verified || a.rekognitionVerified),
        qtyText: a.notes || "Pinned for winter rescue & warm bedding",
        photoUrl: a.photoUrl || a.imageUrl || a.mediaUrl || "",
        createdAt: a.createdAt || "",
        raw: a,
      };
    });

    const combined =
      filterType === "needs"
        ? needPosts
        : filterType === "offers"
          ? donationPosts
          : filterType === "animals"
            ? animalPosts
            : [...needPosts, ...donationPosts, ...animalPosts];

    const q = (searchQuery || "").trim().toLowerCase();
    const filtered = q
      ? combined.filter((p) =>
          [p.title, p.subtitle, p.category, p.ageGroup, p.condition, p.qtyText]
            .join(" ")
            .toLowerCase()
            .includes(q)
        )
      : combined;

    return filtered.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  }, [needs, donations, animals, filterType, searchQuery]);

  function handleVote(postId, dir) {
    setVotes((prev) => {
      const current = prev[postId] || 0;
      const next = { ...prev, [postId]: current === dir ? 0 : dir };
      try {
        localStorage.setItem("kindturtle_votes", JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }

  function handleShare(post) {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`${post.title} — ${post.subtitle} (${post.qtyText})`).catch(() => {});
    }
    setCopiedId(post.id);
    setTimeout(() => setCopiedId((id) => (id === post.id ? null : id)), 1800);
  }

  function handleReport(postId) {
    setReportedIds((prev) => ({ ...prev, [postId]: true }));
  }

  return (
    <div className="space-y-3">
      {/* Compact Feed Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#272729] pb-3">
        <div className="flex items-center gap-1.5 text-xs">
          {[
            { id: "all", label: "For You" },
            { id: "needs", label: `Needs (${needs?.length || 0})` },
            { id: "offers", label: `Offers (${donations?.length || 0})` },
            { id: "animals", label: `Street Animals (${animals?.length || 0})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterType(tab.id)}
              className={`rounded-full px-3.5 py-1.5 font-medium transition ${
                filterType === tab.id
                  ? "bg-[#1A282D] text-cream-100"
                  : "text-cream-200/70 hover:bg-[#1A282D]/60 hover:text-cream-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onRetry}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#1A282D] px-3 py-1.5 text-xs text-cream-200/80 hover:text-cream-100 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg bg-rose-400/20 px-3 py-1 font-semibold hover:bg-rose-400/30"
          >
            Retry
          </button>
        </div>
      )}

      {!loading && !error && posts.length === 0 && (
        <div className="border-b border-[#272729] py-10 text-center">
          <p className="font-display text-base text-cream-100">No verified requests yet</p>
          <p className="mt-1 text-xs text-cream-200/65">
            Post a need or pin a street animal to start a verified relay.
          </p>
        </div>
      )}

      {/* Flat Hairline-Separated Feed List */}
      <div className="divide-y divide-[#272729]">
        {posts.map((post) => {
          const voteVal = votes[post.id] || 0;
          const timeLabel = post.createdAt ? post.createdAt.slice(0, 10) : "Live";
          return (
            <article key={post.id} className="py-3.5 transition hover:bg-[#0D1113]/70 px-2 rounded-lg">
              {/* Meta Line */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-cream-200/70">
                <span className="inline-flex items-center gap-1 font-medium text-cream-100">
                  {post.kind === "need" ? (
                    <Package className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <PawPrint className="h-3.5 w-3.5 text-sky-300" />
                  )}
                  {post.subtitle}
                </span>
                <span>•</span>
                <span>{timeLabel}</span>
                {post.verified && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14B8A6]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Verified
                  </span>
                )}
                {(post.urgency === "HIGH" || post.urgency === "CRITICAL") && (
                  <span className="rounded-full bg-[#FF4500]/15 px-2 py-0.5 text-[10px] font-semibold text-[#FF4500]">
                    {post.urgency}
                  </span>
                )}
              </div>

              {/* Bold Headline */}
              <h3 className="mt-1 font-display text-base font-semibold text-cream-100">
                {post.title}
              </h3>

              {/* Concise Attribute / Quantity Line (masked vicinity only) */}
              <p className="mt-0.5 text-xs text-cream-200/75">
                {post.category} · {post.ageGroup} · {post.condition} ·{" "}
                <span className="font-mono text-[#14B8A6]">{post.qtyText}</span>
                {post.raw?.vicinity ? ` · ${post.raw.vicinity}` : " · Local Vicinity"}
              </p>

              {post.photoUrl && (
                <div className="mt-2 overflow-hidden rounded-xl border border-[#272729]">
                  <img
                    src={post.photoUrl}
                    alt={post.title}
                    className="max-h-64 w-full object-cover"
                    loading="lazy"
                  />
                </div>
              )}

              {/* Muted #1A282D Action Pills */}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex items-center rounded-full bg-[#1A282D] px-1.5 py-0.5">
                  <button
                    type="button"
                    onClick={() => handleVote(post.id, 1)}
                    className={`rounded-full p-1 transition ${
                      voteVal === 1 ? "text-[#FF4500]" : "text-cream-200/70 hover:text-[#FF4500]"
                    }`}
                    aria-label="Upvote"
                  >
                    <ArrowBigUp className="h-4 w-4" />
                  </button>
                  <span className="px-1 font-mono text-[11px] font-semibold text-cream-100">
                    {voteVal}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleVote(post.id, -1)}
                    className={`rounded-full p-1 transition ${
                      voteVal === -1 ? "text-sky-300" : "text-cream-200/70 hover:text-sky-300"
                    }`}
                    aria-label="Downvote"
                  >
                    <ArrowBigDown className="h-4 w-4" />
                  </button>
                </div>

                {post.kind === "need" && (
                  <>
                    <button
                      type="button"
                      onClick={() => onOfferDonation?.(post.raw)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1A282D] px-3 py-1.5 text-xs font-medium text-cream-100 transition hover:bg-[#23353b]"
                    >
                      <HeartHandshake className="h-3.5 w-3.5 text-[#14B8A6]" />
                      Offer Donation
                    </button>
                    <button
                      type="button"
                      onClick={() => onClaimRelay?.(post.raw)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#1A282D] px-3 py-1.5 text-xs font-medium text-cream-100 transition hover:bg-[#23353b]"
                    >
                      <Navigation className="h-3.5 w-3.5 text-amber-300" />
                      Relay
                    </button>
                  </>
                )}

                <button
                  type="button"
                  onClick={() => handleShare(post)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#1A282D] px-3 py-1.5 text-xs text-cream-200/80 transition hover:text-cream-100"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  {copiedId === post.id ? "Copied" : "Share"}
                </button>

                <button
                  type="button"
                  onClick={() => handleReport(post.id)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#1A282D] px-2.5 py-1.5 text-xs text-cream-200/70 transition hover:text-rose-300"
                  title="Report Suspicious Listing"
                >
                  <Flag className="h-3.5 w-3.5" />
                  {reportedIds[post.id] ? "Reported" : "Report"}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
