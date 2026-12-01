import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";

const row = z.object({
  name: z.string().trim().min(1).max(100),
  kind: z.enum(["printer3d", "laser", "autre"]),
  model: z.string().trim().max(100).nullable().optional(),
});
const body = z.object({ machines: z.array(row).min(1).max(200) });

// Import en lot (fichier CSV lu par le back-office) : les noms déjà présents sont ignorés.
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Fichier invalide : colonnes nom, type (printer3d, laser, autre), modèle");
  const existing = new Set((await prisma.machine.findMany({ select: { name: true } })).map((m) => m.name.toLowerCase()));
  const fresh = parsed.data.machines.filter((m) => {
    const k = m.name.toLowerCase();
    if (existing.has(k)) return false;
    existing.add(k);
    return true;
  });
  if (fresh.length) {
    await prisma.machine.createMany({ data: fresh.map((m) => ({ name: m.name, kind: m.kind, model: m.model || null })) });
  }
  return Response.json({ created: fresh.length, skipped: parsed.data.machines.length - fresh.length }, { status: 201 });
}
