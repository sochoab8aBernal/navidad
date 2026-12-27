import { connection } from "next/server";
import { readState, receivedIds } from "@/lib/store";

export async function GET() {
  await connection();
  const state = await readState();
  const taken = receivedIds(state);

  return Response.json(
    {
      participants: state.participants.map((p) => ({
        name: p.name,
        taken: taken.has(p.id),
        hasDrawn: !!p.drewId,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
