import { jsonError, requireAuth } from "@/lib/auth";
import { closureSchema, getClosure, setClosure } from "@/lib/settings";

// Fermeture planifiée des prises (économies d'énergie) : lecture pour tous, réglage par le fabmanager.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  return Response.json(await getClosure());
}

export async function PUT(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = closureSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Heure invalide (HH:MM)");
  await setClosure(parsed.data);
  return Response.json(parsed.data);
}
