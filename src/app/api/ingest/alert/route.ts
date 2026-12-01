import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { publish } from "@/lib/events";
import { checkWorkerToken } from "@/lib/worker-auth";
import { onUnattendedAlert } from "@/lib/rules/engine";
import { fabmanagerIds, sendPush } from "@/lib/push";

const body = z.object({
  thresholdId: z.uuid(),
  value: z.number().finite(),
  at: z.iso.datetime().optional(),
});

// Le worker a constaté un dépassement de seuil : l'alerte garde sa valeur et son horodatage (M6).
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  const threshold = await prisma.alertThreshold.findUnique({
    where: { id: d.thresholdId },
    include: { sensor: { select: { kind: true } } },
  });
  if (!threshold) return jsonError(404, "Seuil inconnu");

  const alert = await prisma.alert.create({
    data: { thresholdId: d.thresholdId, value: d.value, at: d.at ? new Date(d.at) : new Date() },
  });
  publish({
    type: "alert_created",
    alertId: alert.id,
    sensorId: threshold.sensorId,
    value: d.value,
    at: alert.at.toISOString(),
  });
  // Alerte de sécurité : push aux fabmanagers.
  const what = threshold.sensor.kind === "presence" ? "Machine en marche dans un atelier vide" : `Seuil dépassé (${threshold.sensor.kind} : ${d.value})`;
  await sendPush(await fabmanagerIds(), "Alerte Fabio", what, { alertId: alert.id });
  // Alerte R1 (seuil sur le capteur de présence) : règles « tourne sans personne ».
  if (threshold.sensor.kind === "presence") await onUnattendedAlert();
  return Response.json({ id: alert.id }, { status: 201 });
}
