import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { serializeThreshold } from "@/lib/thresholds";

export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const rows = await prisma.alertThreshold.findMany();
  return Response.json(rows.map(serializeThreshold));
}

const createBody = z.object({
  sensorId: z.uuid(),
  comparator: z.enum(["gt", "lt"]),
  limitValue: z.number().finite(),
});

// Un seuil par capteur (M6 : « un seuil par grandeur »).
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const sensor = await prisma.sensor.findUnique({ where: { id: parsed.data.sensorId } });
  if (!sensor) return jsonError(404, "Capteur inconnu");
  if (await prisma.alertThreshold.findFirst({ where: { sensorId: sensor.id } })) {
    return jsonError(409, "Ce capteur a déjà un seuil : le modifier");
  }
  const t = await prisma.alertThreshold.create({ data: parsed.data });
  return Response.json(serializeThreshold(t), { status: 201 });
}
