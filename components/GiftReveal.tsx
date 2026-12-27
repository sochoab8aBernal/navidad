"use client";

import confetti from "canvas-confetti";
import { useEffect, useState } from "react";
import { BUDGET_LABEL } from "@/lib/config";

type Props = {
  assigned: { name: string; wish: string };
  animate: boolean;
};

const COLORS = ["#f6c453", "#e63946", "#10b981", "#ffffff", "#ff8a5b"];

function celebrate() {
  const burst = (x: number, angle: number) =>
    confetti({ particleCount: 70, spread: 70, angle, origin: { x, y: 0.7 }, colors: COLORS, scalar: 1.1 });
  burst(0.1, 60);
  burst(0.9, 120);
  setTimeout(() => confetti({ particleCount: 120, spread: 120, startVelocity: 45, origin: { y: 0.45 }, colors: COLORS }), 250);
}

export default function GiftReveal({ assigned, animate }: Props) {
  const [stage, setStage] = useState<"shake" | "open" | "shown">(animate ? "shake" : "shown");

  useEffect(() => {
    if (!animate) return;
    const t1 = setTimeout(() => setStage("open"), 1300);
    const t2 = setTimeout(() => {
      setStage("shown");
      celebrate();
    }, 1900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [animate]);

  return (
    <div className="flex flex-col items-center gap-6" style={{ perspective: 800 }}>
      {stage !== "shown" && (
        <div className="flex flex-col items-center gap-4 py-10">
          <div className={`gift ${stage === "shake" ? "is-shaking" : "is-open"}`}>
            <div className="gift-box" />
            <div className="gift-lid" />
          </div>
          <p className="text-lg text-white/80">{stage === "shake" ? "Abriendo tu regalo..." : "¡Sorpresa!"}</p>
        </div>
      )}

      {stage === "shown" && (
        <div className="reveal-card glass w-full rounded-3xl p-6 text-center">
          <p className="text-sm uppercase tracking-[0.25em] text-white/60">Tu amigo secreto es</p>
          <h2 className="text-shimmer mt-2 font-display text-5xl font-bold leading-tight break-words">{assigned.name}</h2>

          <div className="mt-6 rounded-2xl bg-white/5 p-4 text-left">
            <p className="text-xs font-semibold uppercase tracking-wider text-gold">🎁 Quiere de navidad</p>
            <p className="mt-1 text-lg leading-snug text-white">“{assigned.wish}”</p>
          </div>

          <div className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-emerald-500/10 p-3 text-emerald-200">
            <span>💰</span>
            <span className="text-sm">
              Presupuesto: <strong className="text-white">{BUDGET_LABEL}</strong>
            </span>
          </div>

          <p className="mt-5 text-sm text-white/60">🤫 ¡Shhh! Es un secreto. Puedes volver a esta página cuando quieras para recordarlo.</p>
        </div>
      )}
    </div>
  );
}
