import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { listMachines } from "@/lib/machines";

// Machines avec leur état courant (M1). Aucune route de commande ici :
// le back-office ne pilote aucune machine.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  return Response.json(await listMachines());
}

const machineBody = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["printer3d", "laser", "autre"]),
  // Vide = machine seule ; même texte = machines identiques regroupées.
  model: z.string().trim().max(100).nullable().optional(),
});

// Déclaration d'une machine par le fabmanager (aucune commande, seulement la fiche).
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = machineBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const m = await prisma.machine.create({
    data: { name: parsed.data.name, kind: parsed.data.kind, model: parsed.data.model || null },
  });
  return Response.json({ id: m.id }, { status: 201 });
}
