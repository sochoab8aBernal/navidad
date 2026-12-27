import { checkAdmin } from "@/lib/admin";
import { mutate, readState, storageMode } from "@/lib/store";

export async function GET(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const state = await readState();
  const byId = new Map(state.participants.map((p) => [p.id, p]));
  const giverOf = new Map(state.participants.filter((p) => p.drewId).map((p) => [p.drewId!, p]));

  return Response.json(
    {
      storageMode,
      participants: state.participants.map((p) => {
        const receiver = p.drewId ? byId.get(p.drewId) : undefined;
        const giver = giverOf.get(p.id);
        return {
          id: p.id,
          name: p.name,
          wish: p.wish,
          createdAt: p.createdAt,
          drawnAt: p.drawnAt,
          receiver: receiver ? { id: receiver.id, name: receiver.name, wish: receiver.wish } : null,
          giver: giver ? { id: giver.id, name: giver.name } : null,
        };
      }),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

type Action =
  | { action: "undo-draw"; id: string }
  | { action: "delete"; id: string }
  | { action: "reset-draws" }
  | { action: "reset-all" };

export async function POST(request: Request) {
  const auth = checkAdmin(request);
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status });

  const body = (await request.json().catch(() => null)) as Action | null;
  if (!body?.action) return Response.json({ error: "Acción inválida." }, { status: 400 });

  try {
    await mutate((state) => {
      switch (body.action) {
        case "undo-draw": {
          const p = state.participants.find((x) => x.id === body.id);
          if (p) {
            p.drewId = null;
            p.drawnAt = null;
          }
          break;
        }
        case "delete": {
          state.participants = state.participants.filter((x) => x.id !== body.id);
          for (const p of state.participants) {
            if (p.drewId === body.id) {
              p.drewId = null;
              p.drawnAt = null;
            }
          }
          break;
        }
        case "reset-draws": {
          for (const p of state.participants) {
            p.drewId = null;
            p.drawnAt = null;
          }
          break;
        }
        case "reset-all": {
          state.participants = [];
          break;
        }
      }
    });
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
}
