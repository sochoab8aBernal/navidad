import { findByCredentials, mutate, pickReceiver } from "@/lib/store";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);

  try {
    const result = await mutate((state) => {
      const me = findByCredentials(state, body?.id, body?.token);
      if (!me) return { status: 404, error: "No encontramos tu registro." } as const;

      if (me.drewId) {
        const existing = state.participants.find((p) => p.id === me.drewId);
        if (existing) {
          return { status: 200, assigned: { name: existing.name, wish: existing.wish }, pool: [existing.name] } as const;
        }
        me.drewId = null;
      }

      const pool = state.participants.filter((p) => p.id !== me.id).map((p) => p.name);
      const receiver = pickReceiver(state, me);
      if (!receiver) {
        return {
          status: 409,
          error: "Todavía no hay nadie disponible para ti. Espera a que se registren más personas y vuelve a intentarlo.",
        } as const;
      }

      me.drewId = receiver.id;
      me.drawnAt = Date.now();
      return { status: 200, assigned: { name: receiver.name, wish: receiver.wish }, pool } as const;
    });

    const { status, ...payload } = result;
    return Response.json(payload, { status });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
}
