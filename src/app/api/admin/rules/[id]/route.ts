import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { ruleSchema } from "@/lib/ai/rule-schema";
import { isUuid } from "@/lib/validate";

const body = z.object({
  message: z.string().trim().min(1).max(200).optional(),
  value: z.number().finite().optional(),
});

// Modifier le message (ou la valeur d'un seuil d'air) d'une règle, quel que soit son auteur.
export async function PATCH(req: Request, ctx: RouteContext<"/api/admin/rules/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Règle introuvable");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const row = await prisma.dictatedRule.findUnique({ where: { id } });
  const current = ruleSchema.safeParse(row?.rule);
  if (!row || !current.success) return jsonError(404, "Règle introuvable");
  const rule = structuredClone(current.data);
  if (parsed.data.message) rule.action.message = parsed.data.message;
  if (parsed.data.value !== undefined) {
    if (rule.trigger.type !== "air_above_threshold") return jsonError(400, "Cette règle n'a pas de valeur");
    rule.trigger.value = parsed.data.value;
  }
  // Toujours le même schéma strict : une règle ne fait que notifier.
  const checked = ruleSchema.safeParse(rule);
  if (!checked.success) return jsonError(400, "Règle invalide");
  await prisma.dictatedRule.update({ where: { id }, data: { rule: checked.data } });
  return Response.json({ id });
}

// Désactiver n'importe quelle règle (modération par le fabmanager).
export async function DELETE(req: Request, ctx: RouteContext<"/api/admin/rules/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Règle introuvable");
  const r = await prisma.dictatedRule.updateMany({ where: { id, status: { not: "disabled" } }, data: { status: "disabled" } });
  if (r.count === 0) return jsonError(404, "Règle introuvable");
  return new Response(null, { status: 204 });
}
