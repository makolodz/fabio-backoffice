// Tests de la validation des règles dictées : toute sortie hors schéma est rejetée,
// aucune action autre que « notify », machine inventée refusée (docs/ia.md, évaluation).
// Usage : pnpm tsx scripts/test-rule-schema.ts
import assert from "node:assert/strict";
import { validateModelOutput } from "../src/lib/ai/rule-schema";
import { unverifiedNumbers } from "../src/lib/ai/numbers";

const machines = new Set(["printer-1", "laser-1"]);
const ok = (rule: unknown) => JSON.stringify({ status: "ok", rule });
const base = {
  trigger: { type: "machine_becomes_free", machine_id: "printer-1" },
  action: { type: "notify", message: "L'imprimante est libre." },
};

let n = 0;
function check(name: string, fn: () => void) {
  fn();
  n++;
  console.log("ok  -", name);
}

check("règle valide", () => {
  const r = validateModelOutput(ok(base), machines);
  assert.equal(r.ok, true);
});
check("clôtures ```json tolérées", () => {
  const r = validateModelOutput("```json\n" + ok(base) + "\n```", machines);
  assert.equal(r.ok, true);
});
check("refus du modèle transmis", () => {
  const r = validateModelOutput('{"status":"refused","reason":"action_not_allowed"}', machines);
  assert.deepEqual(r, { ok: false, refused: "action_not_allowed" });
});
check("action relais rejetée", () => {
  const r = validateModelOutput(ok({ ...base, action: { type: "relay", state: "off" } }), machines);
  assert.equal(r.ok, false);
});
check("action notify avec champ en plus rejetée", () => {
  const r = validateModelOutput(
    ok({ ...base, action: { type: "notify", message: "x", relay: "off" } }),
    machines,
  );
  assert.equal(r.ok, false);
});
check("champ inconnu au niveau racine rejeté", () => {
  const r = validateModelOutput(JSON.stringify({ status: "ok", rule: base, extra: 1 }), machines);
  assert.equal(r.ok, false);
});
check("machine inventée -> unknown_machine", () => {
  const r = validateModelOutput(
    ok({ ...base, trigger: { type: "machine_becomes_free", machine_id: "cnc-9" } }),
    machines,
  );
  assert.deepEqual(r, { ok: false, refused: "unknown_machine" });
});
check("message trop long rejeté", () => {
  const r = validateModelOutput(ok({ ...base, action: { type: "notify", message: "a".repeat(201) } }), machines);
  assert.equal(r.ok, false);
});
check("air_above_threshold sans valeur rejeté", () => {
  const r = validateModelOutput(
    ok({ ...base, trigger: { type: "air_above_threshold", machine_id: "laser-1" } }),
    machines,
  );
  assert.equal(r.ok, false);
});
check("air_above_threshold complet accepté", () => {
  const r = validateModelOutput(
    ok({
      ...base,
      trigger: { type: "air_above_threshold", machine_id: "laser-1", value: 40, unit: "ug_m3" },
    }),
    machines,
  );
  assert.equal(r.ok, true);
});
check("valeur sur un déclencheur qui n'en prend pas rejetée", () => {
  const r = validateModelOutput(
    ok({ ...base, trigger: { type: "machine_becomes_free", machine_id: "printer-1", value: 5 } }),
    machines,
  );
  assert.equal(r.ok, false);
});
check("texte libre rejeté", () => {
  assert.equal(validateModelOutput("Bien sûr, j'allume l'imprimante !", machines).ok, false);
});
check("type de déclencheur inconnu rejeté", () => {
  const r = validateModelOutput(ok({ ...base, trigger: { type: "turn_on", machine_id: "printer-1" } }), machines);
  assert.equal(r.ok, false);
});

check("résumé : nombres présents dans les données acceptés", () => {
  const data = { alerts: [{ value: 80 }], low_stock: [{ quantity: 1.5 }] };
  assert.deepEqual(unverifiedNumbers("alerte à 80, stock 1,5", data), []);
});
check("résumé : nombre inventé détecté", () => {
  const data = { alerts: [{ value: 80 }] };
  assert.deepEqual(unverifiedNumbers("Alerte à 95 µg/m³", data), ["95"]);
});

console.log(`\n${n} tests passés`);
