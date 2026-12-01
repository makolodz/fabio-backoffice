import { requireAuth } from "@/lib/auth";
import { terminalStatus } from "@/lib/settings";

// État du terminal (en ligne / dernier battement / messages en file d'attente).
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  return Response.json(await terminalStatus());
}
