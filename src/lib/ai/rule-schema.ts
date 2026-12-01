import { z } from "zod";

// Schéma strict d'une règle dictée (docs/ia.md). Tout ce qui sort du schéma est rejeté.
// L'unique action possible est « notify » : une règle dictée ne peut jamais commander
// un relais ni une machine.

export const MACHINE_TRIGGER_TYPES = [
  "machine_becomes_free",
  "air_above_threshold",
  "machine_running_unattended",
] as const;

export const TRIGGER_TYPES = [...MACHINE_TRIGGER_TYPES, "reminder_at"] as const;

export const UNITS = ["ug_m3", "voc_index", "celsius"] as const;

/** Un rappel ne peut pas être programmé plus loin que ça. */
export const REMINDER_MAX_DAYS = 90;

const machineTrigger = z
  .object({
    type: z.enum(MACHINE_TRIGGER_TYPES),
    machine_id: z.string().min(1),
    value: z.number().finite().optional(),
    unit: z.enum(UNITS).optional(),
  })
  .strict();

// Rappel à une date précise : il ne dépend d'aucune machine.
const reminderTrigger = z
  .object({
    type: z.literal("reminder_at"),
    at: z.iso.datetime({ offset: true }),
  })
  .strict();

const trigger = z.union([machineTrigger, reminderTrigger]);

const action = z
  .object({
    type: z.literal("notify"),
    message: z.string().min(1).max(200),
  })
  .strict();

export const ruleSchema = z.object({ trigger, action }).strict();

export const REFUSAL_REASONS = [
  "action_not_allowed",
  "unknown_machine",
  "ambiguous",
  "out_of_scope",
] as const;

export const modelOutputSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("ok"), rule: ruleSchema }).strict(),
  z.object({ status: z.literal("refused"), reason: z.enum(REFUSAL_REASONS) }).strict(),
]);

export type Rule = z.infer<typeof ruleSchema>;
export type ModelOutput = z.infer<typeof modelOutputSchema>;

export type ValidationResult =
  | { ok: true; rule: Rule }
  | { ok: false; refused: (typeof REFUSAL_REASONS)[number] }
  | { ok: false; invalid: string };

/**
 * Valide la sortie brute du modèle : JSON, schéma strict, puis contrôles côté serveur
 * que le modèle ne peut pas contourner (machine réelle, cohérence du déclencheur, date future).
 */
export function validateModelOutput(
  raw: string,
  machineIds: ReadonlySet<string>,
  now: Date = new Date(),
): ValidationResult {
  let json: unknown;
  try {
    // Le modèle doit répondre en JSON seul ; on tolère uniquement des clôtures ```json.
    json = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { ok: false, invalid: "Réponse non JSON" };
  }
  const parsed = modelOutputSchema.safeParse(json);
  if (!parsed.success) return { ok: false, invalid: "Réponse hors schéma" };
  if (parsed.data.status === "refused") {
    return { ok: false, refused: parsed.data.reason };
  }
  const { rule } = parsed.data;
  const t = rule.trigger;
  if (t.type === "reminder_at") {
    const at = Date.parse(t.at);
    // Un rappel dans le passé ou trop lointain est une erreur de compréhension.
    if (at <= now.getTime() || at > now.getTime() + REMINDER_MAX_DAYS * 86_400_000) {
      return { ok: false, refused: "ambiguous" };
    }
    return { ok: true, rule };
  }
  if (!machineIds.has(t.machine_id)) {
    return { ok: false, refused: "unknown_machine" };
  }
  if (t.type === "air_above_threshold") {
    if (t.value === undefined || t.unit === undefined) {
      return { ok: false, invalid: "Seuil ou unité manquants" };
    }
  } else if (t.value !== undefined || t.unit !== undefined) {
    return { ok: false, invalid: "Valeur inattendue pour ce déclencheur" };
  }
  return { ok: true, rule };
}

const UNIT_LABEL: Record<(typeof UNITS)[number], string> = {
  ug_m3: "µg/m³",
  voc_index: "(indice COV)",
  celsius: "°C",
};

/** Unité envoyée par le worker pour chaque unité de règle. */
export const MEASUREMENT_UNIT: Record<(typeof UNITS)[number], string> = {
  ug_m3: "ug_m3",
  voc_index: "index",
  celsius: "C",
};

export const TIME_ZONE = "Europe/Paris";

export function formatReminderDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone: TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Reformulation en français construite par le code (jamais par le modèle) pour la relecture. */
export function describeRule(rule: Rule, machineName: string): string {
  const t = rule.trigger;
  let when: string;
  if (t.type === "reminder_at") {
    when = `le ${formatReminderDate(t.at)}`;
  } else if (t.type === "machine_becomes_free") {
    when = `quand « ${machineName} » devient libre`;
  } else if (t.type === "machine_running_unattended") {
    when = `quand « ${machineName} » tourne sans personne dans l'atelier`;
  } else {
    when = `quand la mesure près de « ${machineName} » dépasse ${t.value} ${
      t.unit ? UNIT_LABEL[t.unit] : ""
    }`.trim();
  }
  return `Vous serez prévenu ${when} : « ${rule.action.message} ». Cette règle envoie uniquement une notification.`;
}
