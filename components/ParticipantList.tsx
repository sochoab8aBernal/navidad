"use client";

import { useEffect, useState } from "react";

type PublicParticipant = { name: string };

export default function ParticipantList({ refreshKey = 0 }: { refreshKey?: number }) {
  const [list, setList] = useState<PublicParticipant[] | null>(null);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/participants", { cache: "no-store" });
        const data = await res.json();
        if (alive) setList(data.participants ?? []);
      } catch {
        // keep previous list on network hiccups
      }
    };
    load();
    const timer = setInterval(load, 8000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [refreshKey]);

  return (
    <section className="glass fade-up rounded-3xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-2xl font-bold">Participantes</h3>
        {list && <span className="text-xs text-white/60">{list.length} registrados</span>}
      </div>

      {!list && <p className="mt-4 text-sm text-white/60">Cargando...</p>}
      {list && list.length === 0 && <p className="mt-4 text-sm text-white/60">Aún no hay nadie. ¡Sé el primero!</p>}

      {list && list.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {list.map((p) => (
            <li
              key={p.name}
              className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-sm text-white/90"
            >
              <span aria-hidden>🎄</span>
              {p.name}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
