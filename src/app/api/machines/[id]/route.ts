import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

const patchBody = z
  .object({
    name: z.string().trim().min(1).max(100).optional(),
    kind: z.enum(["printer3d", "laser", "autre"]).optional(),
    model: z.string().trim().max(100).nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

// Modifier une machine : nom, type, modèle (groupe de machines identiques).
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
  return Response.json({ id: m.id, name: m.name, kind: m.kind, model: m.model });
}

// Supprimer une machine. Ses capteurs sont détachés (gardés, avec leur historique),
// ses réservations et le journal de sa prise sont supprimés avec elle, ses règles désactivées.
export async function DELETE(req: Request, ctx: RouteContext<"/api/machines/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Machine introuvable");
  if (!(await prisma.machine.findUnique({ where: { id } }))) return jsonError(404, "Machine introuvable");
  await prisma.$transaction([
    prisma.sensor.updateMany({ where: { machineId: id }, data: { machineId: null } }),
    prisma.reservation.deleteMany({ where: { machineId: id } }),
    prisma.relayEvent.deleteMany({ where: { machineId: id } }),
    prisma.command.deleteMany({ where: { machineId: id } }),
    // Les règles qui visaient cette machine n'ont plus d'objet.
    prisma.dictatedRule.updateMany({
      where: { rule: { path: ["trigger", "machine_id"], equals: id }, status: { not: "disabled" } },
      data: { status: "disabled" },
    }),
    prisma.machine.delete({ where: { id } }),
  ]);
  return new Response(null, { status: 204 });
}
