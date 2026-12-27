"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import GiftReveal from "@/components/GiftReveal";
import MagicRing, { type MagicRingHandle } from "@/components/MagicRing";
import ParticipantList from "@/components/ParticipantList";
import Snow from "@/components/Snow";
import { BUDGET_LABEL, EVENT_TITLE } from "@/lib/config";

type Creds = { id: string; token: string };
type Person = { name: string; wish: string };
type MeResponse = { me: Person; assigned: Person | null; pool: string[] };

const STORAGE_KEY = "sorteo-navidad:me";

function loadCreds(): Creds | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Creds) : null;
  } catch {
    return null;
  }
}

async function fetchMe(creds: Creds): Promise<MeResponse | null> {
  const res = await fetch("/api/me", {
    cache: "no-store",
    headers: { "x-participant-id": creds.id, "x-participant-token": creds.token },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error("No pudimos cargar tu información.");
  return res.json();
}

type View = "loading" | "register" | "draw" | "result";

export default function Home() {
  const [view, setView] = useState<View>("loading");
  const [creds, setCreds] = useState<Creds | null>(null);
  const [data, setData] = useState<MeResponse | null>(null);
  const [animateReveal, setAnimateReveal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listKey, setListKey] = useState(0);

  const applyMe = useCallback((me: MeResponse | null) => {
    if (!me) {
      localStorage.removeItem(STORAGE_KEY);
      setCreds(null);
      setData(null);
      setView("register");
      return;
    }
    setData(me);
    setView(me.assigned ? "result" : "draw");
  }, []);

  useEffect(() => {
    const run = async () => {
      const stored = loadCreds();
      if (!stored) {
        setView("register");
        return;
      }
      setCreds(stored);
      try {
        applyMe(await fetchMe(stored));
      } catch (e) {
        setError((e as Error).message);
        setView("register");
      }
    };
    run();
  }, [applyMe]);

  const refresh = useCallback(async () => {
    if (creds) applyMe(await fetchMe(creds));
  }, [creds, applyMe]);

  const onRegistered = async (newCreds: Creds) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(newCreds));
    setCreds(newCreds);
    setListKey((k) => k + 1);
    applyMe(await fetchMe(newCreds));
  };

  const onDrawn = (assigned: Person) => {
    setData((d) => (d ? { ...d, assigned } : d));
    setAnimateReveal(true);
    setView("result");
    setListKey((k) => k + 1);
  };

  const logout = () => {
    if (!confirm("Si sales, en este celular ya no verás a quién te tocó. ¿Seguro?")) return;
    localStorage.removeItem(STORAGE_KEY);
    setCreds(null);
    setData(null);
    setView("register");
  };

  return (
    <>
      <Snow />
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 pb-10 pt-8">
        <header className="fade-up text-center">
          <div className="text-4xl">🎄</div>
          <h1 className="text-shimmer font-display text-5xl font-bold leading-none">{EVENT_TITLE}</h1>
          <div className="mt-3 inline-flex items-center gap-2 rounded-full border border-gold/40 bg-gold/10 px-4 py-1.5 text-sm text-gold">
            💰 Presupuesto: <strong>{BUDGET_LABEL}</strong>
          </div>
        </header>

        {error && view !== "loading" && (
          <p className="rounded-2xl border border-holly/40 bg-holly/15 p-3 text-center text-sm text-red-100">{error}</p>
        )}

        {view === "loading" && <p className="py-20 text-center text-white/70">Cargando la magia navideña... ✨</p>}

        {view === "register" && <RegisterForm onDone={onRegistered} />}

        {view === "draw" && data && creds && (
          <DrawStage
            creds={creds}
            data={data}
            onDrawn={onDrawn}
            onRefresh={refresh}
          />
        )}

        {view === "result" && data?.assigned && (
          <section className="fade-up flex flex-col gap-3">
            <p className="text-center text-white/80">
              ¡Hola <strong className="text-white">{data.me.name}</strong>! 🎅
            </p>
            <GiftReveal assigned={data.assigned} animate={animateReveal} />
          </section>
        )}

        {view !== "loading" && <ParticipantList refreshKey={listKey} />}

        {creds && view !== "loading" && (
          <button onClick={logout} className="mx-auto text-xs text-white/40 underline underline-offset-4">
            ¿No eres {data?.me.name ?? "tú"}? Salir
          </button>
        )}
      </main>
    </>
  );
}

function RegisterForm({ onDone }: { onDone: (creds: Creds) => Promise<void> }) {
  const [name, setName] = useState("");
  const [wish, setWish] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, wish }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No pudimos registrarte.");
      await onDone(json);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="glass fade-up flex flex-col gap-4 rounded-3xl p-5">
      <div>
        <h2 className="font-display text-3xl font-bold">Únete al sorteo</h2>
        <p className="mt-1 text-sm text-white/70">Escribe tu nombre y lo que te gustaría recibir. Luego gira la esfera mágica para descubrir a quién le regalas.</p>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-white/80">Tu nombre</span>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          required
          autoComplete="name"
          placeholder="Ej: Laura Gómez"
          className="rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-base text-white placeholder:text-white/35 outline-none transition focus:border-gold focus:bg-white/15"
        />
      </label>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm font-medium text-white/80">¿Qué quieres de navidad? 🎁</span>
        <textarea
          value={wish}
          onChange={(e) => setWish(e.target.value)}
          maxLength={280}
          required
          rows={3}
          placeholder="Ej: Un libro de misterio, unos audífonos o una taza bonita"
          className="resize-none rounded-2xl border border-white/15 bg-white/10 px-4 py-3 text-base text-white placeholder:text-white/35 outline-none transition focus:border-gold focus:bg-white/15"
        />
        <span className="text-right text-xs text-white/40">
          {wish.length}/280 · Recuerda el presupuesto de {BUDGET_LABEL}
        </span>
      </label>

      {error && <p className="rounded-xl bg-holly/20 p-3 text-sm text-red-100">{error}</p>}

      <button
        disabled={busy}
        className="btn-magic rounded-2xl px-5 py-4 text-lg font-bold text-night transition active:scale-95 disabled:opacity-60"
      >
        {busy ? "Registrando..." : "Registrarme ✨"}
      </button>
    </form>
  );
}

function DrawStage({
  creds,
  data,
  onDrawn,
  onRefresh,
}: {
  creds: Creds;
  data: MeResponse;
  onDrawn: (assigned: Person) => void;
  onRefresh: () => Promise<void>;
}) {
  const ringRef = useRef<MagicRingHandle>(null);
  const [spinning, setSpinning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const noOneAvailable = data.pool.length === 0;

  useEffect(() => {
    if (!noOneAvailable) return;
    const timer = setInterval(() => {
      onRefresh().catch(() => undefined);
    }, 8000);
    return () => clearInterval(timer);
  }, [noOneAvailable, onRefresh]);

  const spin = async () => {
    if (spinning) return;
    setSpinning(true);
    setError(null);
    ringRef.current?.accelerate();
    try {
      const res = await fetch("/api/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(creds),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "No se pudo hacer el sorteo.");
      await ringRef.current?.stopAt(json.assigned.name);
      setLanded(json.assigned.name);
      await new Promise((r) => setTimeout(r, 1400));
      onDrawn(json.assigned);
    } catch (err) {
      ringRef.current?.reset();
      setError((err as Error).message);
      setSpinning(false);
      onRefresh().catch(() => undefined);
    }
  };

  return (
    <section className="fade-up flex flex-col items-center gap-4">
      <div className="text-center">
        <p className="text-white/80">
          ¡Hola <strong className="text-white">{data.me.name}</strong>! 🎅
        </p>
        <p className="mt-1 text-sm text-white/60">
          {noOneAvailable
            ? "Todavía no hay nadie disponible para ti."
            : "La esfera mágica elegirá a quién le darás tu regalo."}
        </p>
      </div>

      {noOneAvailable ? (
        <div className="glass w-full rounded-3xl p-6 text-center">
          <div className="text-5xl">⏳</div>
          <p className="mt-3 text-white/80">
            Comparte el enlace con los demás. Cuando se registren más personas podrás girar la esfera.
          </p>
          <button
            onClick={() => onRefresh()}
            className="mt-4 rounded-2xl border border-white/20 bg-white/10 px-5 py-3 font-semibold active:scale-95"
          >
            Revisar de nuevo 🔄
          </button>
        </div>
      ) : (
        <>
          <MagicRing ref={ringRef} names={data.pool} />
          <p className="h-6 text-center text-sm text-gold">
            {landed ? `✨ ¡${landed}! ✨` : spinning ? "La magia está girando..." : `${data.pool.length} ${data.pool.length === 1 ? "persona disponible" : "personas disponibles"}`}
          </p>
          <button
            onClick={spin}
            disabled={spinning}
            className="btn-magic w-full rounded-2xl px-5 py-4 text-lg font-bold text-night transition active:scale-95 disabled:opacity-70"
          >
            {spinning ? "Girando... 🌀" : "Girar la esfera mágica 🎄"}
          </button>
        </>
      )}

      {error && <p className="w-full rounded-2xl bg-holly/20 p-3 text-center text-sm text-red-100">{error}</p>}
    </section>
  );
}
