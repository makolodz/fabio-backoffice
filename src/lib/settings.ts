import { z } from "zod";
import { prisma } from "@/lib/db";

// Fermeture planifiée : chaque jour à l'heure dite, le terminal coupe toutes les prises,
// sauf celles des machines qui tournent encore (coupées dès qu'elles s'arrêtent).
export const closureSchema = z.object({
  enabled: z.boolean(),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});
export type Closure = z.infer<typeof closureSchema>;
const DEFAULT_CLOSURE: Closure = { enabled: false, time: "22:00" };

export async function getClosure(): Promise<Closure> {
  const row = await prisma.appSetting.findUnique({ where: { key: "closure" } });
  const parsed = closureSchema.safeParse(row?.value);
  return parsed.success ? parsed.data : DEFAULT_CLOSURE;
}

export async function setClosure(c: Closure) {
  await prisma.appSetting.upsert({ where: { key: "closure" }, update: { value: c }, create: { key: "closure", value: c } });
}

/** Dernier battement de cœur du terminal (worker). */
export async function terminalStatus() {
  const row = await prisma.appSetting.findUnique({ where: { key: "terminal" } });
  const v = (row?.value ?? null) as { at: string; queued?: number } | null;
  const online = !!v && Date.now() - Date.parse(v.at) < 90_000;
  return { online, lastSeen: v?.at ?? null, queued: v?.queued ?? 0 };
}
