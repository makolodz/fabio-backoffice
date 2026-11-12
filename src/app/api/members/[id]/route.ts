import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { isUuid } from "@/lib/validate";

const body = z.object({ status: z.enum(["active", "disabled"]) });

// Valider (active) ou désactiver un membre. Le rôle ne change pas par l'API.
export async function PATCH(req: Request, ctx: RouteContext<"/api/members/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Membre introuvable");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  if (id === auth.id) return jsonError(400, "Impossible de modifier son propre compte");

  const updated = await prisma.member
    .update({
      where: { id },
      data: { status: parsed.data.status },
      select: { id: true, email: true, displayName: true, role: true, status: true },
    })
    .catch(() => null);
  if (!updated) return jsonError(404, "Membre introuvable");
  if (updated.status === "disabled") {
    await prisma.session.deleteMany({ where: { memberId: id } });
  }
  return Response.json(updated);
}
