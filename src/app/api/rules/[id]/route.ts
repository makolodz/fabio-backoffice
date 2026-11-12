import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

// Désactive une règle (la garde en base pour l'historique).
export async function DELETE(req: Request, ctx: RouteContext<"/api/rules/[id]">) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Règle introuvable");
  const r = await prisma.dictatedRule.updateMany({
    where: { id, memberId: auth.id, status: { not: "disabled" } },
    data: { status: "disabled" },
  });
  if (r.count === 0) return jsonError(404, "Règle introuvable");
  return new Response(null, { status: 204 });
}
