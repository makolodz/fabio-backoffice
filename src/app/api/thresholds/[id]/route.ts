import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";
import { serializeThreshold } from "@/lib/thresholds";

const patchBody = z
  .object({
    comparator: z.enum(["gt", "lt"]).optional(),
    limitValue: z.number().finite().optional(),
  })
  .refine((d) => d.comparator !== undefined || d.limitValue !== undefined);

export async function PATCH(req: Request, ctx: RouteContext<"/api/thresholds/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Seuil introuvable");
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const t = await prisma.alertThreshold
    .update({ where: { id }, data: parsed.data })
    .catch(() => null);
  if (!t) return jsonError(404, "Seuil introuvable");
  return Response.json(serializeThreshold(t));
}

// Supprimer un seuil supprime ses alertes (historique) : refusé s'il en a déjà.
export async function DELETE(req: Request, ctx: RouteContext<"/api/thresholds/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Seuil introuvable");
  if (await prisma.alert.findFirst({ where: { thresholdId: id } })) {
    return jsonError(409, "Ce seuil a des alertes dans l'historique");
  }
  const r = await prisma.alertThreshold.deleteMany({ where: { id } });
  if (r.count === 0) return jsonError(404, "Seuil introuvable");
  return new Response(null, { status: 204 });
}
