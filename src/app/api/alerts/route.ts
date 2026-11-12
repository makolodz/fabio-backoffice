import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";

const query = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  unacknowledged: z.enum(["true", "false"]).optional(),
});

export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const q = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!q.success) return jsonError(400, "Paramètres invalides");

  const alerts = await prisma.alert.findMany({
    where: {
      at: {
        gte: q.data.from ? new Date(q.data.from) : undefined,
        lte: q.data.to ? new Date(q.data.to) : undefined,
      },
      acknowledgedAt: q.data.unacknowledged === "true" ? null : undefined,
    },
    include: { threshold: true },
    orderBy: { at: "desc" },
    take: 500,
  });
  return Response.json(
    alerts.map((a) => ({
      id: a.id,
      sensorId: a.threshold.sensorId,
      comparator: a.threshold.comparator,
      limitValue: Number(a.threshold.limitValue),
      value: Number(a.value),
      at: a.at,
      acknowledgedAt: a.acknowledgedAt,
    })),
  );
}
