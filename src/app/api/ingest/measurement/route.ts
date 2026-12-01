import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { checkWorkerToken } from "@/lib/worker-auth";
import { onMeasurement } from "@/lib/rules/engine";

const body = z.object({
  sensorId: z.uuid(),
  value: z.number().finite(),
  unit: z.string().min(1).max(20),
  simulated: z.boolean().default(false),
  at: z.iso.datetime().optional(),
});

// Enregistre une mesure (historique M7). La comparaison au seuil est faite par le worker.
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  const sensor = await prisma.sensor.findUnique({ where: { id: d.sensorId } });
  if (!sensor) return jsonError(404, "Capteur inconnu");
  const prev = await prisma.measurement.findFirst({
    where: { sensorId: d.sensorId },
    orderBy: { at: "desc" },
    select: { value: true },
  });
  await prisma.measurement.create({
    data: {
      sensorId: d.sensorId,
      value: d.value,
      unit: d.unit,
      simulated: d.simulated,
      at: d.at ? new Date(d.at) : new Date(),
    },
  });
  // Règles dictées (notification seulement) : « l'air dépasse telle valeur ».
  await onMeasurement(sensor, d.unit, prev ? Number(prev.value) : null, d.value);
  return new Response(null, { status: 204 });
}
