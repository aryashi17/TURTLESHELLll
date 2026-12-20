import React, { useMemo } from "react";
import { Award, PackageCheck, Truck, Heart } from "lucide-react";

export default function ImpactDashboard({ relays, needs, animals }) {
  const stats = useMemo(() => {
    const completedRelays = (relays || []).filter((r) =>
      ["DELIVERED", "DONE"].includes((r.status || "").toUpperCase())
    );
    const itemsDelivered = completedRelays.reduce(
      (sum, r) => sum + Number(r.totalQty || r.quantity || 0),
      0
    );
    const fulfilledNeeds = (needs || []).filter((n) =>
      ["DELIVERED", "DONE", "FULFILLED"].includes((n.status || "").toUpperCase())
    ).length;
    const rescuedAnimals = (animals || []).filter((a) =>
      ["DELIVERED", "DONE", "RESCUED"].includes((a.status || "").toUpperCase())
    ).length;

    return {
      completedRelaysCount: completedRelays.length,
      itemsDelivered,
      fulfilledNeeds,
      rescuedAnimals,
      completedRelays,
    };
  }, [relays, needs, animals]);

  return (
    <div className="space-y-4">
      <div className="frost-card rounded-2xl p-5">
        <h2 className="font-display text-xl font-semibold text-cream-100">
          Live Impact Dashboard
        </h2>
        <p className="mt-1 text-xs text-cream-200/70">
          Computed strictly from live DELIVERED / DONE records in DynamoDB.
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-2 text-xs text-cream-200/70">
              <Truck className="h-4 w-4 text-amber-300" />
              Completed Relays
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-cream-100">
              {stats.completedRelaysCount}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-2 text-xs text-cream-200/70">
              <PackageCheck className="h-4 w-4 text-emerald-300" />
              Items Delivered
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-cream-100">
              {stats.itemsDelivered}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-2 text-xs text-cream-200/70">
              <Award className="h-4 w-4 text-sky-300" />
              Fulfilled Needs
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-cream-100">
              {stats.fulfilledNeeds}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="flex items-center gap-2 text-xs text-cream-200/70">
              <Heart className="h-4 w-4 text-rose-300" />
              Animals Rescued
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-cream-100">
              {stats.rescuedAnimals}
            </div>
          </div>
        </div>
      </div>

      {stats.completedRelays.length === 0 ? (
        <div className="frost-card rounded-2xl p-6 text-center text-xs text-cream-200/70">
          No completed (DELIVERED / DONE) relays recorded yet.
        </div>
      ) : (
        <div className="frost-card rounded-2xl p-4">
          <h3 className="mb-3 text-sm font-semibold text-cream-100">
            Recent Completed Relays
          </h3>
          <div className="space-y-2">
            {stats.completedRelays.slice(0, 10).map((r) => (
              <div
                key={r.relayId || r.id}
                className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs"
              >
                <span className="font-mono text-cream-100">{r.relayId || r.id}</span>
                <span className="text-emerald-300">{r.status}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
