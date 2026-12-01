import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Dernières notifications envoyées au membre connecté par ses règles dictées.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const rows = await prisma.notification.findMany({
    where: { memberId: auth.id },
    orderBy: { sentAt: "desc" },
    take: 20,
    select: { id: true, ruleId: true, body: true, sentAt: true },
  });
  return Response.json(rows);
}
