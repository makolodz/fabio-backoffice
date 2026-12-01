import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { publish } from "@/lib/events";
import { isUuid } from "@/lib/validate";
import { checkWorkerToken } from "@/lib/worker-auth";

const body = z.object({ status: z.enum(["done", "failed"]), result: z.string().max(300).optional() });

// Compte rendu du terminal après exécution d'un ordre.
export async function POST(req: Request, ctx: RouteContext<"/api/worker/commands/[id]">) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Ordre introuvable");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const cmd = await prisma.command
    .update({ where: { id }, data: { ...parsed.data, doneAt: new Date() } })
    .catch(() => null);
  if (!cmd) return jsonError(404, "Ordre introuvable");
  publish({ type: "command_changed", commandId: id, machineId: cmd.machineId, status: cmd.status });
  return new Response(null, { status: 204 });
}
