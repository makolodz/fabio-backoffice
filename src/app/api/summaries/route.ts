import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { generateEveningSummary } from "@/lib/ai/summary";

// Derniers résumés du soir enregistrés (fabmanager).
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const rows = await prisma.eveningSummary.findMany({
    orderBy: { generatedAt: "desc" },
    take: 10,
    select: { id: true, day: true, body: true, generatedAt: true },
  });
  return Response.json(rows);
}

const body = z.object({ day: z.iso.date().optional() });

// Génération à la demande depuis le back-office. Si l'IA échoue, les données brutes
// sont renvoyées (text: null) : aucun effet sur la sécurité.
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return jsonError(400, "Jour invalide (AAAA-MM-JJ)");
  const day = parsed.data.day ?? new Date().toISOString().slice(0, 10);
  return Response.json(await generateEveningSummary(day));
}
