import { requireAuth } from "@/lib/auth";
import { listMachines } from "@/lib/machines";

// Machines avec leur état courant (M1). Aucune route de commande ici :
// le back-office ne pilote aucune machine.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  return Response.json(await listMachines());
}
