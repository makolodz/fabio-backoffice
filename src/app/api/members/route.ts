import { prisma } from "@/lib/db";
import { requireAuth } from "@/lib/auth";

// Liste des membres (fabmanager). Jamais le hash du mot de passe.
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const members = await prisma.member.findMany({
    select: {
      id: true,
      email: true,
      displayName: true,
      role: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return Response.json(members);
}
