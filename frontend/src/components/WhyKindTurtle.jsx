import React from "react";
import {
  Sparkles,
  Heart,
  ShieldCheck,
  Award,
  Leaf,
  ThumbsUp,
  ArrowRight,
} from "lucide-react";

const PILLARS = [
  {
    icon: ThumbsUp,
    title: "Super Convenient",
    desc: "Donate reusable winter clothes, blankets, and essentials from home. Verified volunteers pick up along their everyday commute.",
  },
  {
    icon: Heart,
    title: "Feel Good Factor",
    desc: "Every verified handover directly helps elderly homes, orphanages, schools, and street animals stay warm.",
  },
  {
    icon: Sparkles,
    title: "Your Donations Are Valued",
    desc: "Attribute-level matching (category, age group, size, condition) ensures your items reach the exact people who need them.",
  },
  {
    icon: ShieldCheck,
    title: "Transparent Verified NGOs",
    desc: "Every donor, volunteer, NGO, shelter, and school is verified through the Admin Portal, with dual-OTP pickup and delivery confirmation.",
  },
  {
    icon: Award,
    title: "Truthful Impact & Recognition",
    desc: "Impact counts and milestones update strictly after NGO-confirmed Gate 2 Delivery OTP—never from unverified pledges.",
  },
  {
    icon: Leaf,
    title: "Save the Environment",
    desc: "Keep warm, usable clothing and bedding out of landfills by giving them a second life in your local community.",
  },
];

export default function WhyKindTurtle({ onOfferDonation, onExploreFeed }) {
  return (
    <div className="divide-y divide-[#272729]">
      <div className="pb-6">
        <div className="flex flex-wrap items-center gap-3">
          <img
            src="/kindturtle-logo.jpg"
            alt="KindTurtle logo"
            className="h-12 w-12 rounded-full bg-white p-1 object-contain ring-1 ring-[#272729]"
          />
          <div>
            <h1 className="font-display text-2xl font-bold text-cream-100">
              Why Donate Through KindTurtle
            </h1>
            <p className="text-xs text-cream-200/75">
              Let&apos;s Bring Happiness to Someone&apos;s Face • 100% Free &amp; Privacy-First
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.title}
                className="rounded-2xl border border-[#272729] bg-[#0B1416] p-4 space-y-2"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1A282D] text-[#14B8A6]">
                  <Icon className="h-4 w-4" />
                </div>
                <h2 className="font-display text-sm font-semibold text-cream-100">
                  {p.title}
                </h2>
                <p className="text-xs leading-relaxed text-cream-200/75">{p.desc}</p>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-[#272729] pt-5">
          <button
            type="button"
            onClick={onOfferDonation}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-semibold text-hearth-950 transition hover:bg-amber-300"
          >
            Offer Free Donation
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onExploreFeed}
            className="inline-flex items-center gap-2 rounded-xl border border-[#272729] bg-[#1A282D] px-4 py-2.5 text-xs font-semibold text-cream-100 hover:border-amber-400/40"
          >
            Explore Active Needs
          </button>
        </div>
      </div>
    </div>
  );
}
