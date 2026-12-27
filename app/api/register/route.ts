import { mutate, newParticipant, normalizeName } from "@/lib/store";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.replace(/\s+/g, " ").trim() : "";
  const wish = typeof body?.wish === "string" ? body.wish.trim() : "";

  if (name.length < 2 || name.length > 40) {
    return Response.json({ error: "Escribe tu nombre (entre 2 y 40 letras)." }, { status: 400 });
  }
  if (wish.length < 3 || wish.length > 280) {
    return Response.json({ error: "Cuéntanos qué quieres de regalo (3 a 280 caracteres)." }, { status: 400 });
  }

  try {
    const result = await mutate((state) => {
      const key = normalizeName(name);
      if (state.participants.some((p) => normalizeName(p.name) === key)) {
        return { error: "Ese nombre ya está registrado. Usa tu apellido o un apodo." } as const;
      }
      const participant = newParticipant(name, wish);
      state.participants.push(participant);
      return { id: participant.id, token: participant.token } as const;
    });

    if ("error" in result) return Response.json(result, { status: 409 });
    return Response.json(result);
  } catch (err) {
    return Response.json({ error: (err as Error).message }, { status: 503 });
  }
}
