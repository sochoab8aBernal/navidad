"use client";

import { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";

export type MagicRingHandle = {
  /** Starts spinning fast while we wait for the server's answer. */
  accelerate: () => void;
  /** Slows the ring down until `name` lands right in front. */
  stopAt: (name: string) => Promise<void>;
  /** Goes back to the calm idle rotation (e.g. after an error). */
  reset: () => void;
};

type Props = {
  names: string[];
  ref?: React.Ref<MagicRingHandle>;
};

const SLOTS = 12;
const CARD_W = 116;
const CARD_H = 66;
const IDLE_SPEED = -0.012; // deg per ms
const MAX_SPEED = -1.1;
const ACCEL = -0.0016; // deg per ms²
const MIN_TRAVEL = 360 * 5;

type Mode = "idle" | "accelerating" | "decelerating" | "stopped";

function buildSlots(names: string[]) {
  if (names.length === 0) return [];
  const shuffled = [...names].sort(() => Math.random() - 0.5);
  if (shuffled.length >= SLOTS) return shuffled.slice(0, SLOTS);
  return Array.from({ length: SLOTS }, (_, i) => shuffled[i % shuffled.length]);
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

export default function MagicRing({ names, ref }: Props) {
  const initialSlots = useMemo(() => buildSlots(names), [names]);
  const [override, setOverride] = useState<{ index: number; name: string } | null>(null);
  const slots = useMemo(() => {
    if (!override) return initialSlots;
    const copy = [...initialSlots];
    copy[override.index] = override.name;
    return copy;
  }, [initialSlots, override]);

  const n = slots.length;
  const step = n ? 360 / n : 0;
  const radius = n ? Math.round(CARD_W / 2 / Math.tan(Math.PI / n)) + 22 : 0;

  const ringRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<number | null>(null);

  const anim = useRef({
    angle: 0,
    speed: IDLE_SPEED,
    mode: "idle" as Mode,
    pending: null as null | { index: number; resolve: () => void },
    decel: null as null | { from: number; to: number; start: number; duration: number; resolve: () => void },
  });

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const frontLimit = Math.cos(((step / 2) * Math.PI) / 180);

    const frame = (now: number) => {
      const dt = Math.min(now - last, 50);
      last = now;
      const a = anim.current;

      if (a.mode === "idle") {
        a.angle += a.speed * dt;
      } else if (a.mode === "accelerating") {
        a.speed = Math.max(MAX_SPEED, a.speed + ACCEL * dt);
        a.angle += a.speed * dt;
        if (a.speed <= MAX_SPEED && a.pending) {
          const { index, resolve } = a.pending;
          a.pending = null;
          const base = -index * step;
          const limit = a.angle - MIN_TRAVEL;
          const to = limit - mod(limit - base, 360);
          const distance = a.angle - to;
          a.decel = { from: a.angle, to, start: now, duration: (3 * distance) / -MAX_SPEED, resolve };
          a.mode = "decelerating";
        }
      } else if (a.mode === "decelerating" && a.decel) {
        const d = a.decel;
        const t = Math.min(1, (now - d.start) / d.duration);
        a.angle = d.from + (d.to - d.from) * easeOutCubic(t);
        if (t >= 1) {
          a.mode = "stopped";
          a.decel = null;
          d.resolve();
        }
      }

      if (ringRef.current) {
        ringRef.current.style.transform = `rotateY(${a.angle}deg)`;
      }
      cardRefs.current.forEach((card, i) => {
        if (!card) return;
        const cos = Math.cos(((a.angle + i * step) * Math.PI) / 180);
        card.style.opacity = String(0.15 + 0.85 * Math.max(0, cos));
        card.classList.toggle("is-front", cos > frontLimit);
      });

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [step]);

  useImperativeHandle(
    ref,
    () => ({
      accelerate() {
        const a = anim.current;
        setWinner(null);
        setSpinning(true);
        a.mode = "accelerating";
      },
      stopAt(name: string) {
        return new Promise<void>((resolve) => {
          let index = slots.indexOf(name);
          if (index === -1) {
            const a = anim.current;
            let back = 0;
            let lowest = Infinity;
            slots.forEach((_, i) => {
              const cos = Math.cos(((a.angle + i * step) * Math.PI) / 180);
              if (cos < lowest) {
                lowest = cos;
                back = i;
              }
            });
            index = back;
            setOverride({ index, name });
          }
          anim.current.pending = {
            index,
            resolve: () => {
              setSpinning(false);
              setWinner(index);
              navigator.vibrate?.([60, 40, 120]);
              resolve();
            },
          };
        });
      },
      reset() {
        const a = anim.current;
        a.mode = "idle";
        a.speed = IDLE_SPEED;
        a.pending = null;
        a.decel = null;
        setSpinning(false);
        setWinner(null);
      },
    }),
    [slots, step],
  );

  return (
    <div className="ring-stage relative mx-auto h-[250px] w-full max-w-md overflow-hidden select-none">
      <div className="orbit-glow absolute inset-x-6 bottom-6 h-24 rounded-full blur-xl" />
      <div
        className="carousel-3d absolute inset-0"
        style={{ transform: `translateY(-34px) translateZ(-${radius}px) rotateX(-16deg)` }}
      >
        <div className={`orb absolute left-1/2 top-1/2 grid size-20 place-items-center rounded-full text-3xl ${spinning ? "is-spinning" : ""}`}>
          <span className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.5)]">🎁</span>
        </div>
        <div ref={ringRef} className="carousel-3d absolute inset-0">
          {slots.map((name, i) => (
            <div
              key={i}
              className="ring-item"
              style={{
                width: CARD_W,
                height: CARD_H,
                transform: `rotateY(${i * step}deg) translateZ(${radius}px) translate(-50%, -50%)`,
              }}
            >
              <div
                ref={(el) => {
                  cardRefs.current[i] = el;
                }}
                className={`ring-card grid h-full w-full place-items-center rounded-2xl px-2 text-center ${winner === i ? "is-winner" : ""}`}
              >
                <span className="line-clamp-2 text-sm font-semibold leading-tight text-white">{name}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
