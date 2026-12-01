import { z } from "zod";
import { prisma } from "@/lib/db";
import { checkWorkerToken } from "@/lib/worker-auth";
import { getClosure } from "@/lib/settings";
import { purgeIfDue } from "@/lib/retention";

const capability = z.object({
  name: z.string().max(60),
  type: z.enum(["binary", "numeric", "enum", "text"]),
  unit: z.string().max(20).optional(),
  access: z.enum(["read", "write", "read_write"]),
});

const body = z.object({
  queued: z.number().int().nonnegative().default(0),
  // Appareils Zigbee vus par le terminal, avec leurs capacités (prise en charge générique).
  devices: z
    .array(
      z.object({
        name: z.string().max(100),
        topic: z.string().max(200),
        model: z.string().max(100).nullable(),
        capabilities: z.array(capability).max(50),
        readings: z.record(z.string(), z.unknown()),
        lastSeen: z.string().nullable(),
      }),
    )
    .max(200)
    .default([]),
});

// Battement de cœur du terminal (toutes les 30 s) : le back-office sait s'il est hors ligne.
// La réponse lui donne la fermeture planifiée, qu'il garde en cache pour l'appliquer seul.
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => ({})));
  const d = parsed.success ? parsed.data : { queued: 0, devices: [] };
  const value = { at: new Date().toISOString(), queued: d.queued };
  const devices = JSON.parse(JSON.stringify(d.devices));
  await prisma.$transaction([
    prisma.appSetting.upsert({ where: { key: "terminal" }, update: { value }, create: { key: "terminal", value } }),
    prisma.appSetting.upsert({ where: { key: "devices" }, update: { value: devices }, create: { key: "devices", value: devices } }),
  ]);
  // Durée de conservation (RGPD) : purge quotidienne, sans bloquer le terminal si elle échoue.
  await purgeIfDue().catch((e) => console.error("[purge]", e));
  return Response.json({ closure: await getClosure() });
}
