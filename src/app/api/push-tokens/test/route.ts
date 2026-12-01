import { requireAuth } from "@/lib/auth";
import { sendPush } from "@/lib/push";

// Envoie une notification de test aux téléphones du membre connecté (vérifier Firebase / Expo Push).
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const r = await sendPush([auth.id], "Fabio", "Notification de test : les push fonctionnent.", { test: true });
  return Response.json(r);
}
