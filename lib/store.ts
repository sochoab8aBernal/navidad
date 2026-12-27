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

const redis = redisUrl && redisToken ? new Redis({ url: redisUrl, token: redisToken }) : null;

export const storageMode: "redis" | "memory" = redis ? "redis" : "memory";

const globalForStore = globalThis as unknown as {
  __sorteoState?: State;
  __sorteoQueue?: Promise<unknown>;
};

function emptyState(): State {
  return { participants: [] };
}

export async function readState(): Promise<State> {
  if (redis) {
    const data = await redis.get<State>(STATE_KEY);
    return data ?? emptyState();
  }
  globalForStore.__sorteoState ??= emptyState();
  return structuredClone(globalForStore.__sorteoState);
}

async function writeState(state: State) {
  if (redis) {
    await redis.set(STATE_KEY, state);
    return;
  }
  globalForStore.__sorteoState = structuredClone(state);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Runs `fn` with exclusive access to the state so two people spinning at the
 * same time can never get the same person.
 */
export async function mutate<T>(fn: (state: State) => T | Promise<T>): Promise<T> {
  if (!redis) {
    const prev = globalForStore.__sorteoQueue ?? Promise.resolve();
    const run = prev.catch(() => undefined).then(async () => {
      const state = await readState();
      const result = await fn(state);
      await writeState(state);
      return result;
    });
    globalForStore.__sorteoQueue = run;
    return run;
  }

  const lockId = randomUUID();
  for (let attempt = 0; attempt < 60; attempt++) {
    const ok = await redis.set(LOCK_KEY, lockId, { nx: true, px: 10_000 });
    if (ok) {
      try {
        const state = await readState();
        const result = await fn(state);
        await writeState(state);
        return result;
      } finally {
        const owner = await redis.get<string>(LOCK_KEY);
        if (owner === lockId) await redis.del(LOCK_KEY);
      }
    }
    await sleep(100 + Math.random() * 150);
  }
  throw new Error("El sorteo está ocupado, intenta de nuevo en unos segundos.");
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
