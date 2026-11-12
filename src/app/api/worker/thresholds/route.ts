import { prisma } from "@/lib/db";
import { serializeThreshold } from "@/lib/thresholds";
import { checkWorkerToken } from "@/lib/worker-auth";

// Seuils et capteurs pour le worker. Le worker les met en cache localement :
// la sécurité doit continuer à tourner si cette API est injoignable.
export async function GET(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const [thresholds, sensors] = await Promise.all([
    prisma.alertThreshold.findMany(),
    prisma.sensor.findMany({ select: { id: true, kind: true, mqttTopic: true, machineId: true } }),
  ]);
  return Response.json({ thresholds: thresholds.map(serializeThreshold), sensors });
}
