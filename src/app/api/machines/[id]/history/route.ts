import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

const RANGES = {
  "24h": { ms: 24 * 3600_000, bucket: "30 minutes" },
  "7d": { ms: 7 * 24 * 3600_000, bucket: "3 hours" },
} as const;

// Historique graphique d'une machine (24 h / 7 j) pour l'appli : moyenne par tranche
// de chaque capteur rattaché (puissance de la prise, air, température).
export async function GET(req: Request, ctx: RouteContext<"/api/machines/[id]/history">) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Machine introuvable");
  const key = new URL(req.url).searchParams.get("range") ?? "24h";
  if (key !== "24h" && key !== "7d") return jsonError(400, "range = 24h ou 7d");
  const range = RANGES[key];
  const from = new Date(Date.now() - range.ms);

  const sensors = await prisma.sensor.findMany({ where: { machineId: id }, select: { id: true, kind: true } });
  const series = await Promise.all(
    sensors.map(async (s) => {
      const rows = await prisma.$queryRaw<{ t: Date; v: number; unit: string }[]>(Prisma.sql`
        SELECT date_bin(${range.bucket}::interval, at, ${from}) AS t, avg(value)::float8 AS v, max(unit) AS unit
        FROM measurement
        WHERE sensor_id = ${s.id}::uuid AND at >= ${from}
        GROUP BY 1 ORDER BY 1`);
      return {
        sensorId: s.id,
        kind: s.kind,
        unit: rows[0]?.unit ?? null,
        points: rows.map((r) => ({ at: r.t, value: Math.round(r.v * 100) / 100 })),
      };
    }),
  );
  return Response.json({ range: key, from, series });
}
