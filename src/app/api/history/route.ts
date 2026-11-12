import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";

const query = z.object({
  from: z.iso.datetime({ offset: true }),
  to: z.iso.datetime({ offset: true }),
  sensorId: z.uuid().optional(),
});

// Historique sur une période (M7) : mesures d'un capteur (si sensorId) et événements
// (alertes, actions du relais) avec l'acteur : système, maker ou fabmanager.
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const q = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, "from et to (dates ISO) sont requis");
  const from = new Date(q.data.from);
  const to = new Date(q.data.to);
  if (to <= from) return jsonError(400, "to doit être après from");
  const range = { gte: from, lte: to };

  const [measurements, alerts, relays] = await Promise.all([
    q.data.sensorId
      ? prisma.measurement.findMany({
          where: { sensorId: q.data.sensorId, at: range },
          orderBy: { at: "asc" },
          take: 5000,
        })
      : Promise.resolve([]),
    prisma.alert.findMany({ where: { at: range }, include: { threshold: true } }),
    prisma.relayEvent.findMany({ where: { at: range } }),
  ]);

  const events = [
    ...alerts.map((a) => ({
      type: "alert" as const,
      at: a.at,
      actor: "system" as const,
      sensorId: a.threshold.sensorId,
      value: Number(a.value),
      limitValue: Number(a.threshold.limitValue),
    })),
    ...relays.map((r) => ({
      type: "relay" as const,
      at: r.at,
      actor: r.reason === "fabmanager" ? ("fabmanager" as const) : ("system" as const),
      machineId: r.machineId,
      action: r.action,
      reason: r.reason,
    })),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());

  return Response.json({
    measurements: measurements.map((m) => ({
      value: Number(m.value),
      unit: m.unit,
      at: m.at,
      simulated: m.simulated,
    })),
    events,
  });
}
