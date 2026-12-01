import { prisma } from "@/lib/db";
import { publish } from "@/lib/events";
import { sendPush } from "@/lib/push";
import { MEASUREMENT_UNIT, ruleSchema, type Rule } from "@/lib/ai/rule-schema";

// Moteur des règles dictées. Il tourne sur le serveur, à la réception des données du worker,
// et ne fait qu'une chose : enregistrer une notification et la pousser au membre (SSE).
// Il ne commande jamais une machine. Les rappels datés (reminder_at) sont programmés
// par le téléphone lui-même, ils ne passent pas par ici.

/** Une même règle ne notifie pas plus d'une fois dans cet intervalle. */
const COOLDOWN_MS = 10 * 60_000;

type MachineState = "free" | "running" | "fault" | "unknown";
type ActiveRule = { id: string; memberId: string; rule: Rule };

async function activeRules(type: Rule["trigger"]["type"]): Promise<ActiveRule[]> {
  const rows = await prisma.dictatedRule.findMany({
    where: { status: "active" },
    select: { id: true, memberId: true, rule: true },
  });
  return rows.flatMap((r) => {
    const parsed = ruleSchema.safeParse(r.rule);
    return parsed.success && parsed.data.trigger.type === type
      ? [{ id: r.id, memberId: r.memberId, rule: parsed.data }]
      : [];
  });
}

const machineOf = (r: ActiveRule) =>
  r.rule.trigger.type === "reminder_at" ? null : r.rule.trigger.machine_id;

async function fire(r: ActiveRule) {
  const last = await prisma.notification.findFirst({
    where: { ruleId: r.id },
    orderBy: { sentAt: "desc" },
    select: { sentAt: true },
  });
  if (last && Date.now() - last.sentAt.getTime() < COOLDOWN_MS) return;
  const n = await prisma.notification.create({
    data: { memberId: r.memberId, ruleId: r.id, body: r.rule.action.message },
  });
  publish({
    type: "notification",
    memberId: r.memberId,
    notificationId: n.id,
    ruleId: r.id,
    body: n.body,
    at: n.sentAt.toISOString(),
  });
  // Push Expo : arrive même appli fermée (si Firebase est configuré côté projet Expo).
  await sendPush([r.memberId], "Fabio", n.body, { ruleId: r.id });
}

/** Une erreur du moteur ne doit jamais faire échouer l'enregistrement des données du worker. */
async function safely(task: () => Promise<void>) {
  try {
    await task();
  } catch (e) {
    console.error("[règles] échec du moteur", e);
  }
}

/** Appelé quand le worker envoie l'état d'une machine (prev = état précédent connu). */
export function onMachineState(machineId: string, prev: MachineState | null, next: MachineState) {
  if (prev === next) return Promise.resolve();
  return safely(async () => {
    // « Devient libre » : seulement après avoir tourné (ou été en panne), pas au retour d'un capteur muet.
    if (next === "free" && (prev === "running" || prev === "fault")) {
      for (const r of await activeRules("machine_becomes_free")) {
        if (machineOf(r) === machineId) await fire(r);
      }
    }
  });
}

/**
 * Appelé quand le worker lève l'alerte R1 (machine en marche, atelier vide depuis le délai
 * prévu) : on réutilise son jugement plutôt que de refaire le calcul de durée ici.
 */
export function onUnattendedAlert() {
  return safely(async () => {
    for (const r of await activeRules("machine_running_unattended")) {
      const id = machineOf(r);
      if (!id) continue;
      const state = await prisma.machineState.findFirst({
        where: { machineId: id },
        orderBy: { at: "desc" },
        select: { state: true },
      });
      if (state?.state === "running") await fire(r);
    }
  });
}

/** Appelé pour chaque mesure reçue (prev = valeur précédente du même capteur). */
export function onMeasurement(
  sensor: { kind: string; machineId: string | null },
  unit: string,
  prev: number | null,
  value: number,
) {
  return safely(async () => {
    if (!sensor.machineId) return;
    for (const r of await activeRules("air_above_threshold")) {
      const t = r.rule.trigger;
      if (t.type !== "air_above_threshold" || t.machine_id !== sensor.machineId) continue;
      if (t.value === undefined || !t.unit || MEASUREMENT_UNIT[t.unit] !== unit) continue;
      // On prévient au franchissement du seuil, pas à chaque mesure au-dessus.
      if (value > t.value && (prev === null || prev <= t.value)) await fire(r);
    }
  });
}
