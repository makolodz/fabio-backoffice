import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { checkWorkerToken } from "@/lib/worker-auth";

const body = z.object({
  machineId: z.uuid(),
  action: z.enum(["on", "off"]),
  // temperature (R2), fabmanager (commande manuelle), fermeture (planifiée), etat_sur.
  reason: z.enum(["temperature", "fabmanager", "fermeture", "etat_sur"]),
  at: z.iso.datetime().optional(),
});

// Journal des actions du relais. Le worker est le seul à commander le relais :
// cette route ne fait qu'enregistrer ce qu'il a fait, elle ne commande rien.
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  if (!(await prisma.machine.findUnique({ where: { id: d.machineId } }))) {
    return jsonError(404, "Machine inconnue");
  }
  await prisma.relayEvent.create({
    data: { machineId: d.machineId, action: d.action, reason: d.reason, at: d.at ? new Date(d.at) : new Date() },
  });
  return new Response(null, { status: 204 });
}
