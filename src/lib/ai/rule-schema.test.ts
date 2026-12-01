// Tests du moteur de règles (validation stricte) : node --test (types retirés nativement par Node 22).
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateModelOutput } from "./rule-schema.ts";

const LASER = "4c97a57d-69e6-492a-97a7-b7b7fadcdd78";
const machines = new Set([LASER]);
const now = new Date("2026-12-01T21:00:00+01:00");
const ok = (rule: unknown) => JSON.stringify({ status: "ok", rule });

test("règle machine valide", () => {
  const r = validateModelOutput(ok({ trigger: { type: "machine_becomes_free", machine_id: LASER }, action: { type: "notify", message: "Libre" } }), machines, now);
  assert.equal(r.ok, true);
});

test("une règle ne peut que notifier (aucune commande)", () => {
  const r = validateModelOutput(ok({ trigger: { type: "machine_becomes_free", machine_id: LASER }, action: { type: "plug_on" } }), machines, now);
  assert.deepEqual(r, { ok: false, invalid: "Réponse hors schéma" });
});

test("machine inventée refusée", () => {
  const r = validateModelOutput(ok({ trigger: { type: "machine_becomes_free", machine_id: "autre" }, action: { type: "notify", message: "x" } }), machines, now);
  assert.deepEqual(r, { ok: false, refused: "unknown_machine" });
});

test("seuil d'air : valeur et unité obligatoires", () => {
  const r = validateModelOutput(ok({ trigger: { type: "air_above_threshold", machine_id: LASER }, action: { type: "notify", message: "x" } }), machines, now);
  assert.equal(r.ok, false);
});

test("rappel : futur et dans les 90 jours seulement", () => {
  const rule = (at: string) => ok({ trigger: { type: "reminder_at", at }, action: { type: "notify", message: "Lancer une impression" } });
  assert.equal(validateModelOutput(rule("2026-12-02T12:00:00+01:00"), machines, now).ok, true);
  assert.deepEqual(validateModelOutput(rule("2026-11-30T12:00:00+01:00"), machines, now), { ok: false, refused: "ambiguous" });
  assert.deepEqual(validateModelOutput(rule("2027-06-01T12:00:00+02:00"), machines, now), { ok: false, refused: "ambiguous" });
});

test("sortie non JSON ou refus du modèle", () => {
  assert.deepEqual(validateModelOutput("bonjour", machines, now), { ok: false, invalid: "Réponse non JSON" });
  assert.deepEqual(validateModelOutput(JSON.stringify({ status: "refused", reason: "action_not_allowed" }), machines, now), { ok: false, refused: "action_not_allowed" });
});
