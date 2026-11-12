import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

export async function POST(req: Request, ctx: RouteContext<"/api/alerts/[id]/ack">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Alerte introuvable ou déjà acquittée");
  const r = await prisma.alert.updateMany({
    where: { id, acknowledgedAt: null },
    data: { acknowledgedAt: new Date() },
  });
  if (r.count === 0) return jsonError(404, "Alerte introuvable ou déjà acquittée");
  return new Response(null, { status: 204 });
}
