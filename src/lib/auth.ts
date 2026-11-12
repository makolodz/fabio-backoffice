import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import type { Role } from "@/generated/prisma/client";

export const SESSION_COOKIE = "fabio_session";
const SESSION_DAYS = 30;

export type AuthMember = {
  id: string;
  email: string;
  displayName: string;
  role: Role;
};

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Crée une session et renvoie le jeton en clair (affiché une seule fois). */
export async function createSession(memberId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 3600 * 1000);
  await prisma.session.create({
    data: { memberId, tokenHash: hashToken(token), expiresAt },
  });
  return { token, expiresAt };
}

export async function deleteSession(token: string) {
  await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
}

/** Jeton de la requête : en-tête Bearer (mobile) ou cookie (web). */
export async function getRequestToken(req: Request): Promise<string | null> {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7).trim() || null;
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

/** Membre authentifié et actif, sinon null. */
export async function getAuthMember(req: Request): Promise<AuthMember | null> {
  const token = await getRequestToken(req);
  if (!token) return null;
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { member: true },
  });
  if (!session || session.expiresAt < new Date()) return null;
  const m = session.member;
  if (m.status !== "active") return null;
  return { id: m.id, email: m.email, displayName: m.displayName, role: m.role };
}

export function jsonError(status: number, message: string) {
  return Response.json({ error: message }, { status });
}

/**
 * Garde pour les routes : renvoie le membre, ou une Response 401/403 à retourner telle quelle.
 * Usage : const a = await requireAuth(req, "fabmanager"); if (a instanceof Response) return a;
 */
export async function requireAuth(
  req: Request,
  role?: Role,
): Promise<AuthMember | Response> {
  const member = await getAuthMember(req);
  if (!member) return jsonError(401, "Non authentifié");
  if (role && member.role !== role) return jsonError(403, "Accès refusé");
  return member;
}
