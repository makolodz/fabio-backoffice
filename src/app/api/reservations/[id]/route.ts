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
