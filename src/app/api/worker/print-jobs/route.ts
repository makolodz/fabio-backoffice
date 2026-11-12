import { prisma } from "@/lib/db";
import { serializePrintJob } from "@/lib/print-jobs";
import { checkWorkerToken } from "@/lib/worker-auth";

// Demandes de lancement en attente, pour le worker. C'est le worker qui revérifie
// que l'imprimante est libre et qui la démarre : l'API ne commande rien.
export async function GET(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const jobs = await prisma.printJob.findMany({
    where: { status: "queued" },
    orderBy: { id: "asc" },
  });
  return Response.json(jobs.map(serializePrintJob));
}
