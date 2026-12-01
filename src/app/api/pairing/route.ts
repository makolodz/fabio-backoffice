import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Ouvre l'appairage Zigbee (permit_join) pendant 2 minutes, depuis le back-office.
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const cmd = await prisma.command.create({
    data: { kind: "permit_join", payload: { time: 120 }, requestedBy: auth.id },
  });
  return Response.json({ id: cmd.id }, { status: 202 });
}
