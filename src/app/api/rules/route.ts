import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import type { Rule } from "@/lib/ai/rule-schema";

// Règles dictées du membre connecté (le fabmanager voit les siennes aussi).
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const rules = await prisma.dictatedRule.findMany({
    where: { memberId: auth.id, status: { not: "disabled" } },
    select: { id: true, sourcePhrase: true, rule: true, status: true },
  });
  return Response.json(rules);
}

const quickBody = z.object({ machineId: z.uuid() }).strict();

// Raccourci sans IA : « préviens-moi quand cette machine est libre », en un bouton.
// Un seul type de règle possible ici, construit par le code : rien à relire.
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const parsed = quickBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const machine = await prisma.machine.findUnique({ where: { id: parsed.data.machineId } });
  if (!machine) return jsonError(404, "Machine inconnue");

  const existing = await prisma.dictatedRule.findMany({
    where: { memberId: auth.id, status: "active" },
    select: { id: true, rule: true },
  });
  const dup = existing.find((r) => {
    const t = (r.rule as Rule).trigger;
    return t.type === "machine_becomes_free" && t.machine_id === machine.id;
  });
  if (dup) return Response.json({ id: dup.id, created: false });

  const rule: Rule = {
    trigger: { type: "machine_becomes_free", machine_id: machine.id },
    action: { type: "notify", message: `${machine.name} est libre` },
  };
  const saved = await prisma.dictatedRule.create({
    data: { memberId: auth.id, sourcePhrase: `Raccourci : préviens-moi quand ${machine.name} est libre`, rule, status: "active" },
  });
  return Response.json({ id: saved.id, created: true }, { status: 201 });
}
