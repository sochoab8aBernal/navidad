import { connection } from "next/server";
import { readState } from "@/lib/store";

export async function GET() {
  await connection();
  const state = await readState();

  return Response.json(
    { participants: state.participants.map((p) => ({ name: p.name })) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
