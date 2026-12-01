import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

const patchBody = z
  .object({
    kind: z.enum(["power", "pm", "voc", "temperature", "presence"]).optional(),
    mqttTopic: z.string().trim().min(1).max(200).optional(),
    machineId: z.uuid().nullable().optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

// Modifier un capteur : type, topic MQTT, machine rattachée.
export async function PATCH(req: Request, ctx: RouteContext<"/api/sensors/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Capteur introuvable");
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  if (d.mqttTopic) {
    const other = await prisma.sensor.findUnique({ where: { mqttTopic: d.mqttTopic } });
    if (other && other.id !== id) return jsonError(409, "Ce topic est déjà utilisé");
  }
  if (d.machineId && !(await prisma.machine.findUnique({ where: { id: d.machineId } }))) {
    return jsonError(404, "Machine inconnue");
  }
  const s = await prisma.sensor.update({ where: { id }, data: d }).catch(() => null);
  if (!s) return jsonError(404, "Capteur introuvable");
  return Response.json(s);
}

// Supprimer un capteur, avec ses mesures, ses seuils et leurs alertes.
export async function DELETE(req: Request, ctx: RouteContext<"/api/sensors/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Capteur introuvable");
  if (!(await prisma.sensor.findUnique({ where: { id } }))) return jsonError(404, "Capteur introuvable");
  await prisma.$transaction([
    prisma.alert.deleteMany({ where: { threshold: { sensorId: id } } }),
    prisma.sensor.delete({ where: { id } }),
  ]);
  return new Response(null, { status: 204 });
}
