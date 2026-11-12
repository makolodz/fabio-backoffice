import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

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
