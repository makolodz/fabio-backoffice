import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { STALE_AFTER_SECONDS } from "@/lib/machines";

// Capteurs avec leur dernière mesure. Un capteur muet est signalé (M5) :
// `silent: true` si aucune mesure récente, la dernière valeur reste visible avec son heure.
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const sensors = await prisma.sensor.findMany({
    include: { measurements: { orderBy: { at: "desc" }, take: 1 } },
    orderBy: { mqttTopic: "asc" },
  });
  const now = Date.now();
  return Response.json(
    sensors.map((s) => {
      const last = s.measurements[0];
      return {
        id: s.id,
        machineId: s.machineId,
        kind: s.kind,
        mqttTopic: s.mqttTopic,
        last: last
          ? { value: Number(last.value), unit: last.unit, at: last.at, simulated: last.simulated }
          : null,
        silent: !last || now - last.at.getTime() > STALE_AFTER_SECONDS * 1000,
      };
    }),
  );
}

const createBody = z.object({
  kind: z.enum(["power", "pm", "voc", "temperature", "presence"]),
  mqttTopic: z.string().trim().min(1).max(200),
  machineId: z.uuid().nullable().optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  if (await prisma.sensor.findUnique({ where: { mqttTopic: parsed.data.mqttTopic } })) {
    return jsonError(409, "Ce topic est déjà utilisé");
  }
  const sensor = await prisma.sensor
    .create({ data: { ...parsed.data, machineId: parsed.data.machineId ?? null } })
    .catch(() => null);
  if (!sensor) return jsonError(404, "Machine inconnue");
  return Response.json(sensor, { status: 201 });
}
