function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const rand = seeded(1225);
const FLAKES = Array.from({ length: 36 }, (_, i) => ({
  id: i,
  left: rand() * 100,
  size: 8 + rand() * 14,
  duration: 9 + rand() * 14,
  delay: -rand() * 20,
  drift: (rand() - 0.5) * 120,
  opacity: 0.35 + rand() * 0.55,
  char: rand() > 0.5 ? "❄" : "•",
}));

export default function Snow() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {FLAKES.map((f) => (
        <span
          key={f.id}
          className="snowflake"
          style={
            {
              left: `${f.left}%`,
              fontSize: `${f.size}px`,
              opacity: f.opacity,
              animationDuration: `${f.duration}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        >
          {f.char}
        </span>
      ))}
    </div>
  );
}
