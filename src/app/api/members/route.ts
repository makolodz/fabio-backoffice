import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { hashPassword } from "@/lib/password";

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

const createBody = z.object({
  email: z.email().max(200),
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(200),
  role: z.enum(["maker", "fabmanager"]).default("maker"),
});

// Création d'un compte par le fabmanager (déjà actif, il transmet le mot de passe au membre).
export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides (mot de passe : 10 caractères minimum)");
  const d = parsed.data;
  if (await prisma.member.findUnique({ where: { email: d.email.toLowerCase() } })) {
    return jsonError(409, "Cet e-mail est déjà utilisé");
  }
  const m = await prisma.member.create({
    data: {
      email: d.email.toLowerCase(),
      displayName: d.displayName,
      passwordHash: await hashPassword(d.password),
      role: d.role,
      status: "active",
    },
    select: { id: true },
  });
  return Response.json(m, { status: 201 });
}
