"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btn, btnDanger, btnPrimary, Card, ErrorText, input, PageTitle } from "@/components/ui";

type Trigger = { type: string; machine_id?: string; value?: number; unit?: string; at?: string };
type Rule = {
  id: string;
  sourcePhrase: string;
  rule: { trigger: Trigger; action: { message: string } };
  owner: string;
  mine: boolean;
  fired: number;
};
type Machine = { id: string; name: string };

const TYPES = [
  ["machine_becomes_free", "la machine devient libre"],
  ["machine_running_unattended", "la machine tourne dans un atelier vide"],
  ["air_above_threshold", "l’air près de la machine dépasse"],
] as const;
const UNITS = [
  ["ug_m3", "µg/m³ (particules)"],
  ["voc_index", "indice COV"],
  ["celsius", "°C"],
] as const;
const TYPE_LABEL: Record<string, string> = {
  ...Object.fromEntries(TYPES),
  reminder_at: "rappel daté",
};

export default function RulesPage() {
  const rules = useApi<Rule[]>("/admin/rules");
  const machines = useApi<Machine[]>("/machines");
  const [type, setType] = useState<string>(TYPES[0][0]);
  const [err, setErr] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  const machineName = (id?: string) => machines.data?.find((m) => m.id === id)?.name ?? "—";

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    setErr("");
    try {
      await api("/admin/rules", {
        method: "POST",
        json: {
          type,
          machineId: f.get("machineId"),
          message: f.get("message"),
          ...(type === "air_above_threshold" ? { value: Number(f.get("value")), unit: f.get("unit") } : {}),
        },
      });
      form.reset();
      await rules.reload();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  }

  return (
    <>
      <PageTitle title="Règles" />
      <p className="mb-4 text-sm text-foreground/60">
        « Si … alors notifier » : actives tout de suite, sans redéploiement. Les makers en créent aussi depuis l’appli
        (dictée IA, rappels, « préviens-moi quand elle est libre »). Une règle ne fait que notifier : la seule action
        automatique sur les prises est la coupure de sécurité et la fermeture planifiée.
      </p>
      <ErrorText>{rules.error || err}</ErrorText>

      <Card accent="var(--violet)" className="mb-8">
        <form onSubmit={add} className="flex flex-wrap items-center gap-2 text-sm font-bold">
          <span>Si</span>
          <select name="machineId" required className={`${input} w-56`}>
            {machines.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} className={`${input} w-72`}>
            {TYPES.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          {type === "air_above_threshold" && (
            <>
              <input name="value" type="number" step="any" required placeholder="Valeur" className={`${input} w-24`} />
              <select name="unit" className={`${input} w-40`}>
                {UNITS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </>
          )}
          <span>alors notifier :</span>
          <input name="message" required maxLength={200} placeholder="Message" className={`${input} w-64`} />
          <button className={btnPrimary}>Créer la règle</button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        {rules.data?.map((r) => {
          const t = r.rule.trigger;
          return (
            <Card key={r.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Badge tone={t.type === "reminder_at" ? "yellow" : "blue"}>{TYPE_LABEL[t.type] ?? t.type}</Badge>
                <span className="text-xs text-foreground/60">
                  {r.owner} · déclenchée {r.fired} fois
                </span>
              </div>
              <p className="mt-2 font-bold">
                {t.type === "reminder_at"
                  ? new Date(t.at ?? "").toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" })
                  : machineName(t.machine_id)}
                {t.type === "air_above_threshold" ? ` > ${t.value} ${t.unit === "ug_m3" ? "µg/m³" : t.unit === "celsius" ? "°C" : ""}` : ""}
                {" → "}« {r.rule.action.message} »
              </p>
              <p className="mt-1 text-xs text-foreground/60">{r.sourcePhrase}</p>
              {editing === r.id ? (
                <form
                  className="mt-3 flex flex-wrap items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    setErr("");
                    void api(`/admin/rules/${r.id}`, {
                      method: "PATCH",
                      json: {
                        message: f.get("message"),
                        ...(t.type === "air_above_threshold" ? { value: Number(f.get("value")) } : {}),
                      },
                    })
                      .then(() => {
                        setEditing(null);
                        return rules.reload();
                      })
                      .catch((e: Error) => setErr(e.message));
                  }}
                >
                  {t.type === "air_above_threshold" && (
                    <input name="value" type="number" step="any" required defaultValue={t.value} aria-label="Valeur" className={`${input} w-24`} />
                  )}
                  <input name="message" required maxLength={200} defaultValue={r.rule.action.message} aria-label="Message" className={`${input} w-64`} />
                  <button className={btnPrimary}>Enregistrer</button>
                  <button type="button" className={btn} onClick={() => setEditing(null)}>
                    Annuler
                  </button>
                </form>
              ) : (
                <div className="mt-3 flex gap-2">
                  <button className={btn} onClick={() => setEditing(r.id)}>
                    Modifier
                  </button>
                  <button
                    className={btnDanger}
                    onClick={() => {
                      if (!r.mine && !confirm(`Supprimer la règle de ${r.owner} ?`)) return;
                      void api(`/admin/rules/${r.id}`, { method: "DELETE" })
                        .then(() => rules.reload())
                        .catch((e: Error) => setErr(e.message));
                    }}
                  >
                    Supprimer
                  </button>
                </div>
              )}
            </Card>
          );
        })}
        {rules.data?.length === 0 && <p className="text-foreground/60">Aucune règle active.</p>}
      </div>
    </>
  );
}
