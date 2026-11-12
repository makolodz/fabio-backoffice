import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { hashPassword } from "@/lib/password";

const body = z.object({
  email: z.email().max(200),
  displayName: z.string().trim().min(1).max(80),
  password: z.string().min(10).max(200),
});

// Inscription d'un maker : compte "pending" tant que le fabmanager ne l'a pas validé.
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const { email, displayName, password } = parsed.data;

  const exists = await prisma.member.findUnique({
    where: { email: email.toLowerCase() },
  });
  // Même réponse que le succès, pour ne pas révéler quels e-mails existent.
  if (!exists) {
    await prisma.member.create({
      data: {
        email: email.toLowerCase(),
        displayName,
        passwordHash: await hashPassword(password),
        role: "maker",
        status: "pending",
      },
    });
  }
  return Response.json({ status: "pending" }, { status: 202 });
}
