import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Appareils Zigbee vus par le terminal avec leurs capacités et dernières valeurs.
// Un capteur inconnu apparaît ici dès son appairage, sans changer le code.
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const [row, sensors] = await Promise.all([
    prisma.appSetting.findUnique({ where: { key: "devices" } }),
    prisma.sensor.findMany({ select: { mqttTopic: true, kind: true, machineId: true } }),
  ]);
  const devices = (Array.isArray(row?.value) ? row.value : []) as { topic: string }[];
  return Response.json(
    devices.map((d) => ({ ...d, sensor: sensors.find((s) => s.mqttTopic === d.topic) ?? null })),
  );
}
