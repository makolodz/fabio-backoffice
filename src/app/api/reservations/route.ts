import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { publish } from "@/lib/events";

// On réserve soit une machine précise (machineId), soit « une unité libre » d'un modèle
// partagé par plusieurs machines identiques (model) : le serveur choisit alors l'unité.
const createBody = z
  .object({
    machineId: z.uuid().optional(),
    model: z.string().trim().min(1).max(100).optional(),
    // Le fabmanager peut réserver pour un membre (sinon : pour soi).
    memberId: z.uuid().optional(),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
  })
  .refine((d) => new Date(d.endsAt) > new Date(d.startsAt), {
    message: "La fin doit être après le début",
  })
  .refine((d) => (d.machineId ? 1 : 0) + (d.model ? 1 : 0) === 1, {
    message: "Indiquer une machine ou un modèle",
  });

const listQuery = z.object({
  machineId: z.uuid().optional(),
  // Jour au format AAAA-MM-JJ (UTC).
  day: z.iso.date().optional(),
});

// Liste des réservations confirmées.
// Maker : voit les créneaux occupés (pour choisir) mais le nom n'est donné que pour les siens.
// Fabmanager : voit le nom de chaque membre (M3).
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const q = listQuery.safeParse(
    Object.fromEntries(new URL(req.url).searchParams),
  );
  if (!q.success) return jsonError(400, "Paramètres invalides");

  const dayStart = q.data.day ? new Date(`${q.data.day}T00:00:00Z`) : undefined;
  const dayEnd = dayStart ? new Date(dayStart.getTime() + 24 * 3600 * 1000) : undefined;

  const rows = await prisma.reservation.findMany({
    where: {
      status: "confirmed",
      machineId: q.data.machineId,
      ...(dayStart && dayEnd
        ? { startsAt: { lt: dayEnd }, endsAt: { gt: dayStart } }
        : { endsAt: { gt: new Date() } }),
    },
    include: { member: { select: { displayName: true } } },
    orderBy: { startsAt: "asc" },
  });

  const isManager = auth.role === "fabmanager";
  return Response.json(
    rows.map((r) => ({
      id: r.id,
      machineId: r.machineId,
      startsAt: r.startsAt,
      endsAt: r.endsAt,
      mine: r.memberId === auth.id,
      memberName: isManager || r.memberId === auth.id ? r.member.displayName : null,
    })),
  );
}

function isOverlapError(e: unknown): boolean {
  const text = JSON.stringify(e, Object.getOwnPropertyNames(e as object));
  return text.includes("reservation_no_overlap") || text.includes("23P01");
}

// Création d'une réservation par le membre connecté (M2).
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const { machineId, model, startsAt, endsAt } = parsed.data;
  if (parsed.data.memberId && auth.role !== "fabmanager") return jsonError(403, "Réservé au fabmanager");
  const memberId = parsed.data.memberId ?? auth.id;
  if (memberId !== auth.id && !(await prisma.member.findUnique({ where: { id: memberId } }))) {
    return jsonError(404, "Membre inconnu");
  }

  if (new Date(endsAt) <= new Date()) {
    return jsonError(400, "Le créneau est dans le passé");
  }
  const candidates = await prisma.machine.findMany({
    where: machineId ? { id: machineId } : { model },
    orderBy: { name: "asc" },
  });
  if (candidates.length === 0) return jsonError(404, "Machine inconnue");

  // On essaie chaque unité dans l'ordre : la première libre est prise. La base reste
  // seule juge du chevauchement (contrainte d'exclusion), même si deux membres réservent en même temps.
  for (const machine of candidates) {
    try {
      const created = await prisma.reservation.create({
        data: {
          machineId: machine.id,
          memberId,
          startsAt: new Date(startsAt),
          endsAt: new Date(endsAt),
        },
      });
      publish({ type: "reservation_changed", machineId: machine.id });
      return Response.json({ ...created, machineName: machine.name }, { status: 201 });
    } catch (e) {
      if (!isOverlapError(e)) throw e;
    }
  }
  return jsonError(
    409,
    model
      ? `Toutes les machines « ${model} » sont déjà réservées sur ce créneau`
      : "Cette machine est déjà réservée sur ce créneau",
  );
}
