import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Notifications du membre connecté (fin d'impression, règles dictées...).
// L'envoi push sur le téléphone viendra avec l'appli mobile (C2).
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const rows = await prisma.notification.findMany({
    where: { memberId: auth.id },
    orderBy: { sentAt: "desc" },
    take: 100,
    select: { id: true, body: true, sentAt: true },
  });
  return Response.json(rows);
}
