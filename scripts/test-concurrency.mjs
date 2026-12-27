// Stress test: 20 people register and spin at the exact same time, some of them
// double-tapping the button, spread across several server instances.
// Usage: node scripts/test-concurrency.mjs http://localhost:3001 http://localhost:3002 ...
const bases = process.argv.slice(2);
if (bases.length === 0) bases.push("http://localhost:3000");
const ADMIN = process.env.ADMIN_PASSWORD ?? "navidad2026";
const PEOPLE = Number(process.env.PEOPLE ?? 20);
const ROUNDS = Number(process.env.ROUNDS ?? 20);

const NAMES = [
  "Ana", "Beto", "Camila", "Daniel", "Elena", "Felipe", "Gabriela", "Hernán", "Isabel", "Julián",
  "Karen", "Luis", "Mariana", "Nicolás", "Óscar", "Paula", "Quintero", "Rosa", "Sofía", "Tomás",
  "Valeria", "William", "Ximena", "Yesid", "Zoe",
];

const pick = () => bases[Math.floor(Math.random() * bases.length)];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function call(base, path, { method = "GET", body, headers = {} } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

const admin = (body) =>
  call(bases[0], "/api/admin", { method: body ? "POST" : "GET", body, headers: { "x-admin-password": ADMIN } });

const draw = (creds) => call(pick(), "/api/draw", { method: "POST", body: creds });

async function drawUntilAssigned(creds) {
  for (let i = 0; i < 30; i++) {
    const r = await draw(creds);
    if (r.status === 200) return r;
    if (r.status !== 409) return r;
    await sleep(200);
  }
  return { status: 0, json: { error: "never assigned" } };
}

async function verify(label, doubleTaps) {
  const { json } = await admin();
  const ps = json.participants ?? [];
  const problems = [];
  if (ps.length !== PEOPLE) problems.push(`registrados ${ps.length}/${PEOPLE}`);
  const receivers = ps.map((p) => p.receiver?.id).filter(Boolean);
  if (receivers.length !== ps.length) problems.push(`sin asignar: ${ps.length - receivers.length}`);
  if (new Set(receivers).size !== receivers.length) problems.push("¡RECEPTOR REPETIDO!");
  if (ps.some((p) => p.receiver?.id === p.id)) problems.push("alguien se sacó a sí mismo");
  if (ps.some((p) => !p.giver)) problems.push(`sin regalo: ${ps.filter((p) => !p.giver).map((p) => p.name).join(", ")}`);
  for (const [a, b] of doubleTaps) {
    if (a.json.assigned?.name !== b.json.assigned?.name) problems.push("doble toque dio dos resultados distintos");
  }
  console.log(`${label}: ${problems.length ? "FALLA -> " + problems.join(" | ") : "OK"}`);
  return problems.length === 0;
}

async function register(name) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const r = await call(pick(), "/api/register", { method: "POST", body: { name, wish: `Regalo para ${name}` } });
    if (r.status === 200) return r.json;
    if (r.status !== 503) throw new Error(`registro falló ${name}: ${r.status} ${JSON.stringify(r.json)}`);
    console.log(`  ${name} recibió "ocupado" al registrarse, reintenta`);
  }
  throw new Error(`registro falló ${name} tras 5 intentos`);
}

async function roundAllAtOnce(n) {
  await admin({ action: "reset-all" });
  const creds = await Promise.all(NAMES.slice(0, PEOPLE).map(register));

  const doubleTapIdx = new Set();
  while (doubleTapIdx.size < 5) doubleTapIdx.add(Math.floor(Math.random() * PEOPLE));

  const doubleTaps = [];
  const requests = creds.flatMap((c, i) => {
    if (!doubleTapIdx.has(i)) return [draw(c)];
    const pair = [draw(c), draw(c)];
    Promise.all(pair).then((r) => doubleTaps.push(r));
    return pair;
  });
  const results = await Promise.all(requests);
  const failed = results.filter((r) => r.status !== 200);
  if (failed.length) console.log(`  respuestas con error: ${failed.map((f) => f.status + " " + f.json.error).join("; ")}`);
  return verify(`Ronda ${n} (20 giran al mismo tiempo, 5 con doble toque)`, doubleTaps);
}

async function roundMixed(n) {
  await admin({ action: "reset-all" });
  const first = await Promise.all(NAMES.slice(0, PEOPLE / 2).map(register));
  const [late] = await Promise.all([
    Promise.all(NAMES.slice(PEOPLE / 2, PEOPLE).map(register)),
    Promise.all(first.map(drawUntilAssigned)),
  ]);
  await Promise.all(late.map(drawUntilAssigned));
  return verify(`Ronda ${n} (mitad gira mientras la otra mitad se registra)`, []);
}

let ok = 0;
for (let i = 1; i <= ROUNDS; i++) {
  const passed = i % 4 === 0 ? await roundMixed(i) : await roundAllAtOnce(i);
  if (passed) ok++;
}
await admin({ action: "reset-all" });
console.log(`\nResultado: ${ok}/${ROUNDS} rondas sin errores`);
process.exit(ok === ROUNDS ? 0 : 1);
