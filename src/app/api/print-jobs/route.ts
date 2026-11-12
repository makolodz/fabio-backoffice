import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { publish } from "@/lib/events";
import { listMachines } from "@/lib/machines";
import { serializePrintJob } from "@/lib/print-jobs";

// Maker : ses impressions. Fabmanager : toutes.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const jobs = await prisma.printJob.findMany({
    where: auth.role === "fabmanager" ? {} : { memberId: auth.id },
    orderBy: { startedAt: { sort: "desc", nulls: "first" } },
    take: 200,
  });
  return Response.json(jobs.map(serializePrintJob));
}

const createBody = z.object({
  machineId: z.uuid(),
  reservationId: z.uuid(),
});

// Demande de lancement à distance (S1). Règle R4 :
// seule l'imprimante 3D, et seulement si elle est libre. L'API ne commande rien :
// elle crée une demande « queued » que le worker prend en charge.
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const { machineId, reservationId } = parsed.data;

  const machine = await prisma.machine.findUnique({ where: { id: machineId } });
  if (!machine) return jsonError(404, "Machine inconnue");
  // Garde-fou en code (en plus de la contrainte SQL) : jamais laser, CNC ou autre.
  if (machine.kind !== "printer3d" || !machine.remoteStartAllowed) {
    return jsonError(403, "Le démarrage à distance n'est pas autorisé pour cette machine");
  }

  // La réservation doit être celle du membre, sur cette machine, et en cours.
  const now = new Date();
  const reservation = await prisma.reservation.findFirst({
    where: {
      id: reservationId,
      machineId,
      memberId: auth.id,
      status: "confirmed",
      startsAt: { lte: now },
      endsAt: { gt: now },
    },
  });
  if (!reservation) {
    return jsonError(403, "Aucune de vos réservations en cours ne couvre cette imprimante");
  }

  // « Libre » = état mesuré récent. État inconnu ou périmé = refus (état sûr).
  const view = (await listMachines()).find((m) => m.id === machineId);
  if (view?.state !== "free") {
    return jsonError(409, "L'imprimante n'est pas libre (ou son état est inconnu)");
  }

  try {
    const job = await prisma.printJob.create({
      data: { machineId, memberId: auth.id, reservationId },
    });
    publish({
      type: "print_job",
      jobId: job.id,
      memberId: job.memberId,
      machineId,
      status: "queued",
      progressPct: null,
      simulated: false,
    });
    return Response.json(serializePrintJob(job), { status: 201 });
  } catch (e) {
    const text = JSON.stringify(e, Object.getOwnPropertyNames(e as object));
    // Index unique (une impression active par machine) ou réservation déjà utilisée.
    if (text.includes("print_job_one_active_per_machine") || text.includes("23505") || text.includes("P2002")) {
      return jsonError(409, "Une impression est déjà en attente ou en cours");
    }
    throw e;
  }
}
