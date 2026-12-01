import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { hashPassword } from "@/lib/password";
import { isUuid } from "@/lib/validate";

const body = z
  .object({
    status: z.enum(["active", "disabled"]).optional(),
    displayName: z.string().trim().min(1).max(80).optional(),
    email: z.email().max(200).optional(),
    role: z.enum(["maker", "fabmanager"]).optional(),
    // Réinitialisation par le fabmanager (le membre la change ensuite).
    password: z.string().min(10).max(200).optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

const PUBLIC = { id: true, email: true, displayName: true, role: true, status: true, createdAt: true } as const;

// Modifier un membre : valider / désactiver, nom, e-mail, rôle, mot de passe.
export async function PATCH(req: Request, ctx: RouteContext<"/api/members/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Membre introuvable");
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides (mot de passe : 10 caractères minimum)");
  const d = parsed.data;
  // On ne se retire pas soi-même ses droits (risque de n'avoir plus aucun fabmanager).
  if (id === auth.id && (d.status === "disabled" || d.role === "maker")) {
    return jsonError(400, "Impossible de désactiver ou rétrograder son propre compte");
  }
  if (d.email) {
    const other = await prisma.member.findUnique({ where: { email: d.email.toLowerCase() } });
    if (other && other.id !== id) return jsonError(409, "Cet e-mail est déjà utilisé");
  }
  const { password, ...rest } = d;
  const updated = await prisma.member
    .update({
      where: { id },
      data: {
        ...rest,
        ...(d.email ? { email: d.email.toLowerCase() } : {}),
        ...(password ? { passwordHash: await hashPassword(password) } : {}),
      },
      select: PUBLIC,
    })
    .catch(() => null);
  if (!updated) return jsonError(404, "Membre introuvable");
  // Désactivation, changement de rôle ou de mot de passe : ses sessions sont fermées.
  if (d.status === "disabled" || d.role || password) {
    await prisma.session.deleteMany({ where: { memberId: id } });
  }
  return Response.json(updated);
}

// Supprimer un membre et ses données (droit à l'effacement, RGPD).
export async function DELETE(req: Request, ctx: RouteContext<"/api/members/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!isUuid(id)) return jsonError(404, "Membre introuvable");
  if (id === auth.id) return jsonError(400, "Impossible de supprimer son propre compte");
  if (!(await prisma.member.findUnique({ where: { id } }))) return jsonError(404, "Membre introuvable");
  await prisma.$transaction([
    prisma.notification.deleteMany({ where: { memberId: id } }),
    prisma.notification.deleteMany({ where: { rule: { memberId: id } } }),
    prisma.dictatedRule.deleteMany({ where: { memberId: id } }),
    prisma.reservation.deleteMany({ where: { memberId: id } }),
    prisma.aiCall.updateMany({ where: { memberId: id }, data: { memberId: null } }),
    prisma.pushToken.deleteMany({ where: { memberId: id } }),
    prisma.member.delete({ where: { id } }),
  ]);
  return new Response(null, { status: 204 });
}
