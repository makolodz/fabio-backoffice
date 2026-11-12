import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { publish } from "@/lib/events";
import { isUuid } from "@/lib/validate";

// Annule une demande qui n'est pas encore partie. Arrêter une impression en cours
// serait une commande de machine : pas de route pour cela.
export async function DELETE(req: Request, ctx: RouteContext<"/api/print-jobs/[id]">) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Impression introuvable");

  const job = await prisma.printJob.findUnique({ where: { id } });
  if (!job || (auth.role !== "fabmanager" && job.memberId !== auth.id)) {
    return jsonError(404, "Impression introuvable");
  }
  // Mise à jour conditionnelle : si le worker l'a prise entre-temps, on n'annule pas.
  const r = await prisma.printJob.updateMany({
    where: { id, status: "queued" },
    data: { status: "cancelled", endedAt: new Date() },
  });
  if (r.count === 0) return jsonError(409, "Cette impression est déjà démarrée ou terminée");
  publish({
    type: "print_job",
    jobId: id,
    memberId: job.memberId,
    machineId: job.machineId,
    status: "cancelled",
    progressPct: null,
    simulated: job.simulated,
  });
  return new Response(null, { status: 204 });
}
