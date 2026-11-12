import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { ruleSchema } from "@/lib/ai/rule-schema";
import { isUuid } from "@/lib/validate";

// Le maker a relu la règle en clair et confirme : brouillon -> active (S4).
export async function POST(req: Request, ctx: RouteContext<"/api/rules/[id]/confirm">) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Règle introuvable");

  const rule = await prisma.dictatedRule.findFirst({
    where: { id, memberId: auth.id, status: "draft" },
  });
  if (!rule) return jsonError(404, "Règle introuvable ou déjà confirmée");
  // Revalidation au moment de l'activation : on n'active jamais un JSON hors schéma.
  if (!ruleSchema.safeParse(rule.rule).success) {
    return jsonError(422, "Règle invalide");
  }
  await prisma.dictatedRule.update({ where: { id }, data: { status: "active" } });
  return new Response(null, { status: 204 });
}
