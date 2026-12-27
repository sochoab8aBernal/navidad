"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { BUDGET_LABEL } from "@/lib/config";

type AdminParticipant = {
  id: string;
  name: string;
  wish: string;
  createdAt: number;
  drawnAt: number | null;
  receiver: { id: string; name: string; wish: string } | null;
  giver: { id: string; name: string } | null;
};

type AdminData = { storageMode: "redis" | "memory"; participants: AdminParticipant[] };

const PW_KEY = "sorteo-navidad:admin";

const formatDate = (ts: number | null) =>
  ts ? new Date(ts).toLocaleString("es-CO", { dateStyle: "short", timeStyle: "short" }) : "—";

export default function AdminPage() {
  const [password, setPassword] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const run = async () => {
      setPassword(sessionStorage.getItem(PW_KEY));
      setChecked(true);
    };
    run();
  }, []);

  const logout = () => {
    sessionStorage.removeItem(PW_KEY);
    setPassword(null);
  };

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-shimmer font-display text-4xl font-bold">Panel del sorteo 🎅</h1>
          <p className="text-sm text-white/60">Monitorea quién le regala a quién · Presupuesto {BUDGET_LABEL}</p>
        </div>
        {password && (
          <button onClick={logout} className="rounded-xl border border-white/20 px-3 py-2 text-sm text-white/70">
            Cerrar sesión
          </button>
        )}
      </header>

      {checked && !password && (
        <Login
          onLogin={(pw) => {
            sessionStorage.setItem(PW_KEY, pw);
            setPassword(pw);
          }}
        />
      )}
      {password && <Dashboard password={password} onUnauthorized={logout} />}
    </main>
  );
}

function Login({ onLogin }: { onLogin: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await fetch("/api/admin", { headers: { "x-admin-password": pw }, cache: "no-store" });
    setBusy(false);
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error ?? "No se pudo entrar.");
      return;
    }
    onLogin(pw);
  };

  return (
    <form onSubmit={submit} className="glass mx-auto flex w-full max-w-sm flex-col gap-4 rounded-3xl p-6">
      <h2 className="font-display text-2xl font-bold">Acceso administrador</h2>
      <input
        type="password"
        value={pw}
        onChange={(e) => setPw(e.target.value)}
        placeholder="Contraseña"
        autoFocus
        className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-base outline-none focus:border-gold"
      />
      {error && <p className="rounded-xl bg-holly/20 p-3 text-sm text-red-100">{error}</p>}
      <button disabled={busy || !pw} className="btn-magic rounded-2xl px-5 py-3 font-bold text-night disabled:opacity-60">
        {busy ? "Entrando..." : "Entrar"}
      </button>
    </form>
  );
}

function Dashboard({ password, onUnauthorized }: { password: string; onUnauthorized: () => void }) {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "drawn" | "pending">("all");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin", { headers: { "x-admin-password": password }, cache: "no-store" });
      if (res.status === 401) return onUnauthorized();
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setData(json);
      setError(null);
    } catch (e) {
      setError((e as Error).message || "Error cargando datos.");
    }
  }, [password, onUnauthorized]);

  useEffect(() => {
    const run = async () => {
      await load();
    };
    run();
    const timer = setInterval(load, 10000);
    return () => clearInterval(timer);
  }, [load]);

  const act = async (body: Record<string, string>, message: string) => {
    if (!confirm(message)) return;
    setBusy(true);
    const res = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-admin-password": password },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      setError(json.error ?? "No se pudo completar la acción.");
    }
    await load();
    setBusy(false);
  };

  const participants = useMemo(() => data?.participants ?? [], [data]);
  const stats = useMemo(() => {
    const drawn = participants.filter((p) => p.receiver).length;
    const taken = participants.filter((p) => p.giver).length;
    return { total: participants.length, drawn, pending: participants.length - drawn, free: participants.length - taken };
  }, [participants]);

  const visible = participants.filter((p) => {
    if (filter === "drawn" && !p.receiver) return false;
    if (filter === "pending" && p.receiver) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.wish, p.receiver?.name, p.giver?.name].some((v) => v?.toLowerCase().includes(q));
  });

  const exportCsv = () => {
    const rows = [
      ["Participante", "Deseo", "Le regala a", "Deseo de quien recibe", "Lo regala", "Fecha sorteo"],
      ...participants.map((p) => [p.name, p.wish, p.receiver?.name ?? "", p.receiver?.wish ?? "", p.giver?.name ?? "", formatDate(p.drawnAt)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "sorteo-navidad.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) {
    return <p className="py-10 text-center text-white/60">{error ?? "Cargando..."}</p>;
  }

  return (
    <div className="flex flex-col gap-5">
      {data.storageMode === "memory" && (
        <p className="rounded-2xl border border-gold/40 bg-gold/10 p-3 text-sm text-gold">
          ⚠️ Modo de prueba: los datos se guardan solo en memoria y se pierden al reiniciar. En Vercel conecta una base de datos
          Upstash Redis (gratis) para que se guarden de verdad.
        </p>
      )}
      {error && <p className="rounded-2xl bg-holly/20 p-3 text-sm text-red-100">{error}</p>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Registrados" value={stats.total} icon="👥" />
        <Stat label="Ya giraron" value={stats.drawn} icon="🎯" />
        <Stat label="Faltan por girar" value={stats.pending} icon="⏳" />
        <Stat label="Sin quien les regale" value={stats.free} icon="✨" />
      </div>

      <div className="glass flex flex-col gap-3 rounded-3xl p-4 md:flex-row md:items-center">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar nombre o deseo..."
          className="flex-1 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 outline-none focus:border-gold"
        />
        <div className="flex gap-1 rounded-xl bg-white/5 p-1 text-sm">
          {(
            [
              ["all", "Todos"],
              ["drawn", "Ya giraron"],
              ["pending", "Pendientes"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`flex-1 rounded-lg px-3 py-1.5 ${filter === key ? "bg-white/20 text-white" : "text-white/60"}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="flex-1 rounded-xl border border-white/20 px-3 py-2 text-sm">
            🔄 Actualizar
          </button>
          <button onClick={exportCsv} className="flex-1 rounded-xl border border-white/20 px-3 py-2 text-sm">
            ⬇️ CSV
          </button>
        </div>
      </div>

      {visible.length === 0 && <p className="py-6 text-center text-white/60">No hay participantes para mostrar.</p>}

      <ul className="grid gap-3 md:grid-cols-2">
        {visible.map((p) => (
          <li key={p.id} className="glass flex flex-col gap-3 rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-lg font-bold">{p.name}</p>
                <p className="text-xs text-white/40">Registro: {formatDate(p.createdAt)}</p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-xs ${
                  p.receiver ? "bg-emerald-400/15 text-emerald-200" : "bg-white/10 text-white/60"
                }`}
              >
                {p.receiver ? "Ya giró" : "Pendiente"}
              </span>
            </div>

            <p className="rounded-xl bg-white/5 p-3 text-sm text-white/80">
              <span className="text-gold">🎁 Quiere:</span> {p.wish}
            </p>

            <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-xs text-white/50">Le regala a</p>
                <p className="font-semibold">{p.receiver ? `➡️ ${p.receiver.name}` : "—"}</p>
                {p.receiver && <p className="mt-1 text-xs text-white/50">{formatDate(p.drawnAt)}</p>}
              </div>
              <div className="rounded-xl border border-white/10 p-3">
                <p className="text-xs text-white/50">Recibe regalo de</p>
                <p className="font-semibold">{p.giver ? `⬅️ ${p.giver.name}` : "—"}</p>
              </div>
            </div>

            <div className="flex gap-2 text-xs">
              {p.receiver && (
                <button
                  disabled={busy}
                  onClick={() =>
                    act({ action: "undo-draw", id: p.id }, `¿Deshacer el sorteo de ${p.name}? Podrá volver a girar.`)
                  }
                  className="rounded-lg border border-white/20 px-3 py-1.5 text-white/80 disabled:opacity-50"
                >
                  ↩️ Deshacer sorteo
                </button>
              )}
              <button
                disabled={busy}
                onClick={() =>
                  act(
                    { action: "delete", id: p.id },
                    `¿Eliminar a ${p.name}? Si alguien ya lo tenía asignado, esa persona tendrá que girar de nuevo.`,
                  )
                }
                className="rounded-lg border border-holly/40 px-3 py-1.5 text-red-200 disabled:opacity-50"
              >
                🗑️ Eliminar
              </button>
            </div>
          </li>
        ))}
      </ul>

      <section className="rounded-3xl border border-holly/30 bg-holly/5 p-4">
        <h2 className="font-semibold text-red-200">Zona de peligro</h2>
        <div className="mt-3 flex flex-wrap gap-2 text-sm">
          <button
            disabled={busy}
            onClick={() => act({ action: "reset-draws" }, "¿Reiniciar TODOS los sorteos? Los participantes se mantienen y todos deberán girar de nuevo.")}
            className="rounded-xl border border-holly/40 px-4 py-2 text-red-100 disabled:opacity-50"
          >
            Reiniciar sorteos
          </button>
          <button
            disabled={busy}
            onClick={() => act({ action: "reset-all" }, "¿Borrar TODOS los participantes y sorteos? Esto no se puede deshacer.")}
            className="rounded-xl bg-holly px-4 py-2 font-semibold text-white disabled:opacity-50"
          >
            Borrar todo
          </button>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, icon }: { label: string; value: number; icon: string }) {
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-2xl">{icon}</p>
      <p className="mt-1 text-3xl font-bold">{value}</p>
      <p className="text-xs text-white/60">{label}</p>
    </div>
  );
}
