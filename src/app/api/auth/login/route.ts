import { z } from "zod";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { createSession, jsonError, SESSION_COOKIE } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

const body = z.object({ email: z.email(), password: z.string().min(1).max(200) });

// Hash factice pour que le temps de réponse ne révèle pas si l'e-mail existe.
const dummyHash = hashPassword("dummy-password");

// Renvoie aussi le jeton (pour le mobile) ; le web utilise le cookie httpOnly.
export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");

  const member = await prisma.member.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
  });
  const ok = await verifyPassword(
    parsed.data.password,
    member?.passwordHash ?? (await dummyHash),
  );
  if (!member || !ok) return jsonError(401, "Identifiants incorrects");
  if (member.status === "pending")
    return jsonError(403, "Compte en attente de validation par le fabmanager");
  if (member.status !== "active") return jsonError(403, "Compte désactivé");

  const { token, expiresAt } = await createSession(member.id);
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: expiresAt,
    path: "/",
  });
  return Response.json({
    token,
    expiresAt,
    member: {
      id: member.id,
      email: member.email,
      displayName: member.displayName,
      role: member.role,
    },
  });
}
