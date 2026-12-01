import { prisma } from "@/lib/db";

// RGPD : la présence dans l'atelier peut révéler la vie des personnes. On minimise :
// - présence : 30 jours (utile seulement pour la sécurité et l'historique récent) ;
// - autres mesures (puissance, air, température) : 90 jours ;
// - notifications envoyées : 90 jours ; ordres au terminal : 30 jours.
// La purge tourne au plus une fois par jour (déclenchée par le battement du terminal).
export const RETENTION_DAYS = { presence: 30, measurements: 90, notifications: 90, commands: 30 } as const;

const days = (n: number) => new Date(Date.now() - n * 86_400_000);

export async function purgeIfDue() {
  const row = await prisma.appSetting.findUnique({ where: { key: "purge" } });
  const last = (row?.value as { at?: string } | null)?.at;
  if (last && Date.now() - Date.parse(last) < 86_400_000) return;
  const [presence, measures, notifications, commands] = await prisma.$transaction([
    prisma.measurement.deleteMany({ where: { sensor: { kind: "presence" }, at: { lt: days(RETENTION_DAYS.presence) } } }),
    prisma.measurement.deleteMany({ where: { at: { lt: days(RETENTION_DAYS.measurements) } } }),
    prisma.notification.deleteMany({ where: { sentAt: { lt: days(RETENTION_DAYS.notifications) } } }),
    prisma.command.deleteMany({ where: { createdAt: { lt: days(RETENTION_DAYS.commands) } } }),
  ]);
  const value = { at: new Date().toISOString(), deleted: presence.count + measures.count + notifications.count + commands.count };
  await prisma.appSetting.upsert({ where: { key: "purge" }, update: { value }, create: { key: "purge", value } });
}
