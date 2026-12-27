import { findByCredentials, readState } from "@/lib/store";

export async function GET(request: Request) {
  const id = request.headers.get("x-participant-id");
  const token = request.headers.get("x-participant-token");
  const state = await readState();
  const me = findByCredentials(state, id, token);
  if (!me) return Response.json({ error: "No encontramos tu registro." }, { status: 404 });

  const assigned = me.drewId ? state.participants.find((p) => p.id === me.drewId) : null;

  return Response.json({
    me: { name: me.name, wish: me.wish },
    assigned: assigned ? { name: assigned.name, wish: assigned.wish } : null,
    pool: assigned ? [] : state.participants.filter((p) => p.id !== me.id).map((p) => p.name),
  });
}
