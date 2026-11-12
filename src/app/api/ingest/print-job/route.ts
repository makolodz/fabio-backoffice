import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { publish } from "@/lib/events";
import { checkWorkerToken } from "@/lib/worker-auth";

const body = z.object({
  jobId: z.uuid(),
  status: z.enum(["printing", "finished", "failed"]),
  progressPct: z.number().min(0).max(100).optional(),
  simulated: z.boolean().default(false),
});

// Le worker rapporte l'avancement lu sur l'imprimante (ou simulé, signalé comme tel).
// Une impression terminée ou échouée crée une notification pour le maker (M4).
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;

  const job = await prisma.printJob.findUnique({ where: { id: d.jobId } });
  if (!job) return jsonError(404, "Impression inconnue");
  if (["finished", "failed", "cancelled"].includes(job.status)) {
    return jsonError(409, "Impression déjà terminée");
  }

  const ended = d.status !== "printing";
  const now = new Date();
  const progress = d.status === "finished" ? 100 : d.progressPct;
  const updated = await prisma.printJob.update({
    where: { id: job.id },
    data: {
      status: d.status,
      progressPct: progress,
      simulated: d.simulated,
      startedAt: job.startedAt ?? now,
      endedAt: ended ? now : null,
    },
  });
  if (ended) {
    await prisma.notification.create({
      data: {
        memberId: job.memberId,
        body:
          d.status === "finished"
            ? `Votre impression est terminée${d.simulated ? " (simulée)" : ""}.`
            : `Votre impression a échoué${d.simulated ? " (simulée)" : ""}.`,
      },
    });
  }
  publish({
    type: "print_job",
    jobId: job.id,
    memberId: job.memberId,
    machineId: job.machineId,
    status: d.status,
    progressPct: progress ?? null,
    simulated: updated.simulated,
  });
  return new Response(null, { status: 204 });
}
