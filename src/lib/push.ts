import { prisma } from "@/lib/db";

// Notifications push via le service Expo Push (le téléphone a enregistré son jeton à la connexion).
// Android passe par Firebase (FCM) : sans identifiants FCM côté projet Expo, Expo répond une
// erreur par ticket ; on la journalise sans bloquer le reste (la notification reste dans l'appli).
const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";

export type PushResult = { tokens: number; ok: number; errors: string[] };

export async function sendPush(
  memberIds: string[],
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<PushResult> {
  const result: PushResult = { tokens: 0, ok: 0, errors: [] };
  if (memberIds.length === 0) return result;
  const tokens = await prisma.pushToken.findMany({ where: { memberId: { in: memberIds } } });
  result.tokens = tokens.length;
  if (tokens.length === 0) return result;
  const messages = tokens.map((t) => ({ to: t.token, title, body, sound: "default", data }));
  try {
    const res = await fetch(EXPO_PUSH_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(messages),
    });
    const json = (await res.json().catch(() => null)) as {
      data?: { status: string; message?: string; details?: { error?: string } }[];
    } | null;
    // Jeton plus valable (appli désinstallée) : on l'oublie.
    const dead = (json?.data ?? [])
      .map((ticket, i) => (ticket.details?.error === "DeviceNotRegistered" ? tokens[i].token : null))
      .filter((t): t is string => t !== null);
    if (dead.length) await prisma.pushToken.deleteMany({ where: { token: { in: dead } } });
    const errors = (json?.data ?? []).filter((t) => t.status === "error");
    result.ok = (json?.data ?? []).filter((t) => t.status === "ok").length;
    result.errors = errors.map((t) => t.details?.error ?? t.message ?? "erreur");
    if (!res.ok) result.errors.push(`HTTP ${res.status}`);
    if (!res.ok || errors.length) console.error("[push] Expo a refusé", res.status, JSON.stringify(errors).slice(0, 300));
  } catch (e) {
    console.error("[push] service Expo injoignable", e);
    result.errors.push("Service Expo injoignable");
  }
  return result;
}

/** Tous les fabmanagers actifs (destinataires des alertes de sécurité). */
export async function fabmanagerIds() {
  const rows = await prisma.member.findMany({ where: { role: "fabmanager", status: "active" }, select: { id: true } });
  return rows.map((r) => r.id);
}
