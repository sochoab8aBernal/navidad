import { Redis } from "@upstash/redis";
import { randomBytes, randomInt, randomUUID } from "node:crypto";

export type Participant = {
  id: string;
  name: string;
  wish: string;
  token: string;
  createdAt: number;
  drewId: string | null;
  drawnAt: number | null;
};

export type State = {
  participants: Participant[];
};

const STATE_KEY = "sorteo-navidad:state";
const LOCK_KEY = "sorteo-navidad:lock";

const redisUrl = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const redisToken = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

const redis =
  redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken, automaticDeserialization: false }) : null;

export const storageMode: "redis" | "memory" = redis ? "redis" : "memory";

// Scripts run on the primary, so they never see a stale replica copy.
const READ_SCRIPT = `return redis.call('GET', KEYS[1])`;
// Only saves if nobody changed the state since we read it.
const COMPARE_AND_SET_SCRIPT = `
local current = redis.call('GET', KEYS[1])
if (current or '') == ARGV[1] then
  redis.call('SET', KEYS[1], ARGV[2])
  return 1
end
return 0`;
const RELEASE_LOCK_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  return redis.call('DEL', KEYS[1])
end
return 0`;

const globalForStore = globalThis as unknown as {
  __sorteoState?: State;
  __sorteoQueue?: Promise<unknown>;
};

function emptyState(): State {
  return { participants: [] };
}

async function readRaw(): Promise<string | null> {
  const raw = await redis!.eval<[], string | null>(READ_SCRIPT, [STATE_KEY], []);
  return typeof raw === "string" && raw.length > 0 ? raw : null;
}

function parseState(raw: string | null): State {
  return raw ? (JSON.parse(raw) as State) : emptyState();
}

export async function readState(): Promise<State> {
  if (redis) return parseState(await readRaw());
  globalForStore.__sorteoState ??= emptyState();
  return structuredClone(globalForStore.__sorteoState);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const BUSY_MESSAGE = "El sorteo está ocupado, intenta de nuevo en unos segundos.";

/**
 * Runs `fn` with exclusive access to the state so two people spinning at the
 * same time can never get the same person. `fn` may run more than once if a
 * concurrent change is detected, so it must only modify the state it receives.
 */
export async function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  if (!redis) {
    const prev = globalForStore.__sorteoQueue ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(async () => {
      const state = await readState();
      const result = await fn(state);
      globalForStore.__sorteoState = structuredClone(state);
      return result;
    });
    globalForStore.__sorteoQueue = run;
    return run;
  }

  const deadline = Date.now() + 45_000;
  const lockId = randomUUID();

  while (Date.now() < deadline) {
    const locked = await redis.set(LOCK_KEY, lockId, { nx: true, px: 15_000 });
    if (!locked) {
      await sleep(40 + Math.random() * 120);
      continue;
    }
    try {
      const raw = await readRaw();
      const state = parseState(raw);
      const result = await fn(state);
      const saved = await redis.eval<[string, string], number>(COMPARE_AND_SET_SCRIPT, [STATE_KEY], [
        raw ?? "",
        JSON.stringify(state),
      ]);
      if (Number(saved) === 1) return result;
    } finally {
      await redis.eval(RELEASE_LOCK_SCRIPT, [LOCK_KEY], [lockId]);
    }
    await sleep(20 + Math.random() * 60);
  }
  throw new Error(BUSY_MESSAGE);
}

export function normalizeName(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function newParticipant(name: string, wish: string): Participant {
  return {
    id: randomUUID(),
    name,
    wish,
    token: randomBytes(24).toString("hex"),
    createdAt: Date.now(),
    drewId: null,
    drawnAt: null,
  };
}

export function receivedIds(state: State) {
  return new Set(state.participants.map((p) => p.drewId).filter((id): id is string => !!id));
}

/** People `giver` could still get: not themselves and not already taken by someone. */
export function candidatesFor(state: State, giver: Participant) {
  const taken = receivedIds(state);
  return state.participants.filter((p) => p.id !== giver.id && !taken.has(p.id));
}

/**
 * Picks a random receiver for `giver`, avoiding the dead end where the last
 * person left to spin would only be able to get themselves.
 */
export function pickReceiver(state: State, giver: Participant): Participant | null {
  const taken = receivedIds(state);
  const candidates = candidatesFor(state, giver);
  if (candidates.length === 0) return null;

  const othersPending = state.participants.filter((p) => !p.drewId && p.id !== giver.id);
  const safe = candidates.filter((c) => {
    if (othersPending.length !== 1) return true;
    const last = othersPending[0];
    const freeAfter = state.participants.filter((p) => !taken.has(p.id) && p.id !== c.id);
    return !(freeAfter.length === 1 && freeAfter[0].id === last.id);
  });

  const pool = safe.length > 0 ? safe : candidates;
  return pool[randomInt(pool.length)];
}

export function findByCredentials(state: State, id: unknown, token: unknown) {
  if (typeof id !== "string" || typeof token !== "string") return null;
  const p = state.participants.find((x) => x.id === id);
  return p && p.token === token ? p : null;
}
