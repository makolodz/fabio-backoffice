import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

const patchBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    model: z.string().trim().max(100).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

// Renommer une machine ou la rattacher à un modèle (groupe de machines identiques).
export async function PATCH(req: Request, ctx: RouteContext<"/api/machines/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Machine introuvable");
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const data = { ...parsed.data, ...(parsed.data.model !== undefined ? { model: parsed.data.model || null } : {}) };
  const m = await prisma.machine.update({ where: { id }, data }).catch(() => null);
  if (!m) return jsonError(404, "Machine introuvable");
  return Response.json({ id: m.id, name: m.name, model: m.model });
}
