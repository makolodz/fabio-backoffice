import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { publish } from "@/lib/events";
import { isUuid } from "@/lib/validate";

const body = z.object({ on: z.boolean() }).strict();

// Allumer / éteindre la prise d'une machine à distance (fabmanager uniquement).
// L'ordre est déposé pour le terminal ; l'état réel revient par la prise (machine_state.plugOn).
export async function POST(req: Request, ctx: RouteContext<"/api/machines/[id]/plug">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Machine introuvable");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const machine = await prisma.machine.findUnique({
    where: { id },
    include: { sensors: { where: { kind: "power" }, take: 1 } },
  });
  if (!machine) return jsonError(404, "Machine introuvable");
  if (machine.sensors.length === 0) return jsonError(409, "Aucune prise connectée n'est associée à cette machine");
  const cmd = await prisma.command.create({
    data: { kind: "plug_set", machineId: id, payload: { on: parsed.data.on }, requestedBy: auth.id },
  });
  publish({ type: "command_changed", commandId: cmd.id, machineId: id, status: "pending" });
  return Response.json({ id: cmd.id, status: cmd.status }, { status: 202 });
}
