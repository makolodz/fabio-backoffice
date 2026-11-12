import { z } from "zod";

// Schéma strict d'une règle dictée (docs/ia.md). Tout ce qui sort du schéma est rejeté.
// L'unique action possible est « notify » : une règle dictée ne peut jamais commander
// un relais ni une machine.

export const TRIGGER_TYPES = [
  "machine_becomes_free",
  "print_finished",
  "air_above_threshold",
  "machine_running_unattended",
] as const;

export const UNITS = ["ug_m3", "voc_index", "celsius"] as const;

const trigger = z
  .object({
    type: z.enum(TRIGGER_TYPES),
    machine_id: z.string().min(1),
    value: z.number().finite().optional(),
    unit: z.enum(UNITS).optional(),
  })
  .strict();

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
 * que le modèle ne peut pas contourner (machine réelle, cohérence du déclencheur).
 */
export function validateModelOutput(
  raw: string,
  machineIds: ReadonlySet<string>,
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
  if (!machineIds.has(rule.trigger.machine_id)) {
    return { ok: false, refused: "unknown_machine" };
  }
  if (rule.trigger.type === "air_above_threshold") {
    if (rule.trigger.value === undefined || rule.trigger.unit === undefined) {
      return { ok: false, invalid: "Seuil ou unité manquants" };
    }
  } else if (rule.trigger.value !== undefined || rule.trigger.unit !== undefined) {
    return { ok: false, invalid: "Valeur inattendue pour ce déclencheur" };
  }
  return { ok: true, rule };
}

const UNIT_LABEL: Record<(typeof UNITS)[number], string> = {
  ug_m3: "µg/m³",
  voc_index: "(indice COV)",
  celsius: "°C",
};

/** Reformulation en français construite par le code (jamais par le modèle) pour la relecture. */
export function describeRule(rule: Rule, machineName: string): string {
  const t = rule.trigger;
  const when = {
    machine_becomes_free: `quand « ${machineName} » devient libre`,
    print_finished: `quand l'impression sur « ${machineName} » est terminée`,
    machine_running_unattended: `quand « ${machineName} » tourne sans personne dans l'atelier`,
    air_above_threshold: `quand la mesure près de « ${machineName} » dépasse ${t.value} ${
      t.unit ? UNIT_LABEL[t.unit] : ""
    }`.trim(),
  }[t.type];
  return `Vous serez prévenu ${when} : « ${rule.action.message} ». Cette règle envoie uniquement une notification.`;
}
