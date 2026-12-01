import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { publish } from "@/lib/events";
import { checkWorkerToken } from "@/lib/worker-auth";
import { onMachineState } from "@/lib/rules/engine";

const body = z.object({
  machineId: z.uuid(),
  state: z.enum(["free", "running", "fault", "unknown"]),
  powerW: z.number().nonnegative().nullable().optional(),
  // État réel du relais de la prise (retour d'état des commandes), si connu.
  plugOn: z.boolean().nullable().optional(),
  simulated: z.boolean().default(false),
  at: z.iso.datetime().optional(),
});

// Le worker déduit l'état (règles de puissance) ; l'API ne fait que l'enregistrer
// et le diffuser. Aucune commande de machine ne passe par ici.
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;

  const machine = await prisma.machine.findUnique({ where: { id: d.machineId } });
  if (!machine) return jsonError(404, "Machine inconnue");

  const at = d.at ? new Date(d.at) : new Date();
  const prev = await prisma.machineState.findFirst({
    where: { machineId: d.machineId },
    orderBy: { at: "desc" },
    select: { state: true },
  });
  await prisma.machineState.create({
    data: {
      machineId: d.machineId,
      state: d.state,
      powerW: d.powerW ?? null,
      plugOn: d.plugOn ?? null,
      simulated: d.simulated,
      at,
    },
  });
  publish({
    type: "machine_state",
    machineId: d.machineId,
    state: d.state,
    powerW: d.powerW ?? null,
    plugOn: d.plugOn ?? null,
    simulated: d.simulated,
    at: at.toISOString(),
  });
  // Règles dictées (notification seulement) : « la machine devient libre ».
  await onMachineState(d.machineId, prev?.state ?? null, d.state);
  return new Response(null, { status: 204 });
}
