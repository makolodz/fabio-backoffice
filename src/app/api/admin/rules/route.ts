import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { MACHINE_TRIGGER_TYPES, ruleSchema, UNITS } from "@/lib/ai/rule-schema";

// Moteur de règles « si … alors … » configurable depuis le back-office (sans IA ni redéploiement).
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const rows = await prisma.dictatedRule.findMany({
    where: { status: "active" },
    include: { member: { select: { displayName: true } }, _count: { select: { notifications: true } } },
    orderBy: { id: "asc" },
  });
  return Response.json(
    rows.map((r) => ({
      id: r.id,
      sourcePhrase: r.sourcePhrase,
      rule: r.rule,
      owner: r.member.displayName,
      mine: r.memberId === auth.id,
      fired: r._count.notifications,
    })),
  );
}

const body = z.object({
  type: z.enum(MACHINE_TRIGGER_TYPES),
  machineId: z.uuid(),
  value: z.number().finite().optional(),
  unit: z.enum(UNITS).optional(),
  message: z.string().trim().min(1).max(200),
});

export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const d = parsed.data;
  const machine = await prisma.machine.findUnique({ where: { id: d.machineId } });
  if (!machine) return jsonError(404, "Machine inconnue");
  const rule = {
    trigger:
      d.type === "air_above_threshold"
        ? { type: d.type, machine_id: d.machineId, value: d.value, unit: d.unit }
        : { type: d.type, machine_id: d.machineId },
    action: { type: "notify" as const, message: d.message },
  };
  // Même validation stricte que pour les règles dictées.
  const checked = ruleSchema.safeParse(rule);
  if (!checked.success || (d.type === "air_above_threshold" && (d.value === undefined || !d.unit))) {
    return jsonError(400, "Règle incomplète");
  }
  const saved = await prisma.dictatedRule.create({
    data: { memberId: auth.id, sourcePhrase: `Back-office : ${machine.name}`, rule: checked.data, status: "active" },
  });
  return Response.json({ id: saved.id }, { status: 201 });
}
