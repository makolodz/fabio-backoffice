import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { serializeStockItem } from "@/lib/stock";
import { isUuid } from "@/lib/validate";

const patchBody = z
  .object({
    label: z.string().trim().min(1).max(100).optional(),
    category: z.string().trim().max(50).nullable().optional(),
    unit: z.string().trim().max(20).nullable().optional(),
    quantity: z.number().finite().nonnegative().optional(),
    alertBelow: z.number().finite().nonnegative().nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

export async function PATCH(req: Request, ctx: RouteContext<"/api/stock-items/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Article introuvable");
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  const data = {
    ...d,
    ...(d.category !== undefined ? { category: d.category || null } : {}),
    ...(d.unit !== undefined ? { unit: d.unit || null } : {}),
  };
  const item = await prisma.stockItem.update({ where: { id }, data }).catch(() => null);
  if (!item) return jsonError(404, "Article introuvable");
  return Response.json(serializeStockItem(item));
}

export async function DELETE(req: Request, ctx: RouteContext<"/api/stock-items/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Article introuvable");
  const r = await prisma.stockItem.deleteMany({ where: { id } });
  if (r.count === 0) return jsonError(404, "Article introuvable");
  return new Response(null, { status: 204 });
}
