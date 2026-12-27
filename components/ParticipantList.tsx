"use client";

import { useEffect, useState } from "react";

type PublicParticipant = { name: string; taken: boolean; hasDrawn: boolean };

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

  const takenCount = list?.filter((p) => p.taken).length ?? 0;

  return (
    <section className="glass fade-up rounded-3xl p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-display text-2xl font-bold">Participantes</h3>
        {list && (
          <span className="text-xs text-white/60">
            {takenCount}/{list.length} ya asignados
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-white/50">Quien ya salió en el sorteo no puede volver a salir.</p>

      {!list && <p className="mt-4 text-sm text-white/60">Cargando...</p>}
      {list && list.length === 0 && <p className="mt-4 text-sm text-white/60">Aún no hay nadie. ¡Sé el primero!</p>}

      {list && list.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {list.map((p) => (
            <li
              key={p.name}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${
                p.taken
                  ? "border-white/10 bg-white/5 text-white/45 line-through decoration-white/40"
                  : "border-emerald-400/40 bg-emerald-400/10 text-emerald-100"
              }`}
              title={p.taken ? "Ya salió en el sorteo" : "Disponible"}
            >
              <span aria-hidden>{p.taken ? "🎁" : "✨"}</span>
              {p.name}
            </li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap gap-4 text-xs text-white/50">
        <span>✨ Disponible</span>
        <span>🎁 Ya salió en el sorteo</span>
      </div>
    </section>
  );
}
