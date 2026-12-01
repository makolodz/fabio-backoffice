import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { publish } from "@/lib/events";

// Annulation : un maker annule ses réservations, le fabmanager n'importe laquelle.
export async function DELETE(req: Request, ctx: RouteContext<"/api/reservations/[id]">) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(404, "Réservation introuvable");

  const reservation = await prisma.reservation.findUnique({ where: { id } });
  // Même réponse si elle appartient à un autre : on ne révèle pas son existence.
  if (
    !reservation ||
    reservation.status === "cancelled" ||
    (auth.role !== "fabmanager" && reservation.memberId !== auth.id)
  ) {
    return jsonError(404, "Réservation introuvable");
  }
  await prisma.reservation.update({ where: { id }, data: { status: "cancelled" } });
  publish({ type: "reservation_changed", machineId: reservation.machineId });
  return new Response(null, { status: 204 });
}

const patchBody = z
  .object({
    machineId: z.uuid().optional(),
    startsAt: z.iso.datetime({ offset: true }).optional(),
    endsAt: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((d) => Object.keys(d).length > 0);

// Déplacer une réservation (fabmanager) : autre créneau ou autre machine.
// Le chevauchement reste refusé par la base.
export async function PATCH(req: Request, ctx: RouteContext<"/api/reservations/[id]">) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return jsonError(404, "Réservation introuvable");
  const parsed = patchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const current = await prisma.reservation.findUnique({ where: { id } });
  if (!current || current.status === "cancelled") return jsonError(404, "Réservation introuvable");
  const startsAt = parsed.data.startsAt ? new Date(parsed.data.startsAt) : current.startsAt;
  const endsAt = parsed.data.endsAt ? new Date(parsed.data.endsAt) : current.endsAt;
  if (endsAt <= startsAt) return jsonError(400, "La fin doit être après le début");
  try {
    const r = await prisma.reservation.update({
      where: { id },
      data: { startsAt, endsAt, ...(parsed.data.machineId ? { machineId: parsed.data.machineId } : {}) },
    });
    publish({ type: "reservation_changed", machineId: current.machineId });
    if (r.machineId !== current.machineId) publish({ type: "reservation_changed", machineId: r.machineId });
    return Response.json(r);
  } catch (e) {
    const text = JSON.stringify(e, Object.getOwnPropertyNames(e as object));
    if (text.includes("reservation_no_overlap") || text.includes("23P01")) {
      return jsonError(409, "Ce créneau chevauche une autre réservation");
    }
    return jsonError(400, "Modification impossible");
  }
}
