import { prisma } from "@/lib/db";
import { checkWorkerToken } from "@/lib/worker-auth";
import { ruleSchema } from "@/lib/ai/rule-schema";

// Règles dictées actives, pour le worker (cache local). Seules les règles qui passent
// encore le schéma strict sont servies : la seule action est « notify ».
export async function GET(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const rows = await prisma.dictatedRule.findMany({
    where: { status: "active" },
    select: { id: true, memberId: true, rule: true },
  });
  return Response.json(rows.filter((r) => ruleSchema.safeParse(r.rule).success));
}
