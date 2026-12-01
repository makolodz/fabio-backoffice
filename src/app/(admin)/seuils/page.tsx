"use client";

import { useState } from "react";
import { api, useApi, useEventStream } from "@/lib/client/api";
import { Badge, btn, btnDanger, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Sensor = {
  id: string;
  kind: string;
  mqttTopic: string;
  machineId: string | null;
  last: { value: number; unit: string; at: string; simulated: boolean } | null;
  silent: boolean;
};
type Threshold = { id: string; sensorId: string; comparator: "gt" | "lt"; limitValue: number };
type Alert = {
  id: string;
  sensorId: string;
  comparator: string;
  limitValue: number;
  value: number;
  at: string;
  acknowledgedAt: string | null;
};
type Machine = { id: string; name: string };

const KIND: Record<string, string> = {
  power: "Puissance",
  pm: "Particules",
  voc: "COV",
  temperature: "Température",
  presence: "Présence",
};

export default function SeuilsPage() {
  const sensors = useApi<Sensor[]>("/sensors");
  const thresholds = useApi<Threshold[]>("/thresholds");
  const alerts = useApi<Alert[]>("/alerts");
  const machines = useApi<Machine[]>("/machines");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  useEventStream((e) => {
    if (e.type === "alert_created") void alerts.reload();
  });

  async function run(fn: () => Promise<unknown>) {
    setError("");
    try {
      await fn();
      await Promise.all([sensors.reload(), thresholds.reload(), alerts.reload()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    }
  }

  async function saveThreshold(sensorId: string, existing: Threshold | undefined, form: FormData) {
    const comparator = form.get("comparator") as "gt" | "lt";
    const limitValue = Number(form.get("limit"));
    if (!Number.isFinite(limitValue)) return setError("Valeur invalide");
    await run(() =>
      existing
        ? api(`/thresholds/${existing.id}`, { method: "PATCH", json: { comparator, limitValue } })
        : api("/thresholds", { method: "POST", json: { sensorId, comparator, limitValue } }),
    );
  }

  async function addSensor(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/sensors", {
        method: "POST",
        json: { kind: f.get("kind"), mqttTopic: f.get("topic"), machineId: f.get("machineId") || null },
      });
      form.reset();
    });
  }

  const sensorLabel = (id: string) => {
    const s = sensors.data?.find((x) => x.id === id);
    return s ? `${KIND[s.kind] ?? s.kind} — ${s.mqttTopic}` : id;
  };

  return (
    <>
      <PageTitle title="Seuils & alertes" />
      <ErrorText>{error || sensors.error || alerts.error}</ErrorText>

      <h2 className="mb-3 font-medium">Capteurs et seuils</h2>
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        {sensors.data?.map((s) => {
          const t = thresholds.data?.find((x) => x.sensorId === s.id);
          return (
            <Card key={s.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-medium">{KIND[s.kind] ?? s.kind}</h3>
                  <p className="font-mono text-xs text-foreground/60">{s.mqttTopic}</p>
                </div>
                {s.silent ? <Badge tone="gray">Capteur muet</Badge> : <Badge tone="green">En ligne</Badge>}
              </div>
              <p className="mt-1 text-sm text-foreground/70">
                Machine : {machines.data?.find((m) => m.id === s.machineId)?.name ?? "atelier (aucune)"}
              </p>
              {editing === s.id ? (
                <form
                  className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-cream p-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void run(async () => {
                      await api(`/sensors/${s.id}`, {
                        method: "PATCH",
                        json: { kind: f.get("kind"), mqttTopic: f.get("topic"), machineId: f.get("machineId") || null },
                      });
                      setEditing(null);
                    });
                  }}
                >
                  <select name="kind" defaultValue={s.kind} aria-label="Type" className={input}>
                    {Object.entries(KIND).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input name="topic" required defaultValue={s.mqttTopic} aria-label="Topic MQTT" className={`${input} w-56`} />
                  <select name="machineId" defaultValue={s.machineId ?? ""} aria-label="Machine" className={input}>
                    <option value="">Atelier (aucune machine)</option>
                    {machines.data?.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <button className={btnPrimary}>Enregistrer</button>
                  <button type="button" className={btn} onClick={() => setEditing(null)}>
                    Annuler
                  </button>
                </form>
              ) : (
                <div className="mt-2 flex gap-2">
                  <button type="button" className={btn} onClick={() => setEditing(s.id)}>
                    Modifier le capteur
                  </button>
                  <button
                    type="button"
                    className={btnDanger}
                    onClick={() => {
                      if (!confirm(`Supprimer le capteur ${s.mqttTopic} ? Ses mesures, seuils et alertes seront supprimés.`)) return;
                      void run(() => api(`/sensors/${s.id}`, { method: "DELETE" }));
                    }}
                  >
                    Supprimer
                  </button>
                </div>
              )}
              <p className="mt-2 text-sm">
                {s.last ? (
                  <>
                    Dernière valeur : <strong>{s.last.value} {s.last.unit}</strong> ({formatDate(s.last.at)})
                    {s.last.simulated && <> <Badge tone="ink">⚠ simulée</Badge></>}
                  </>
                ) : (
                  "Aucune mesure reçue."
                )}
              </p>
              <form
                className="mt-3 flex flex-wrap items-center gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void saveThreshold(s.id, t, new FormData(e.currentTarget));
                }}
              >
                <span className="text-sm text-foreground/70">Alerte si valeur</span>
                <select name="comparator" className={input} defaultValue={t?.comparator ?? "gt"}>
                  <option value="gt">au-dessus de</option>
                  <option value="lt">en dessous de</option>
                </select>
                <input
                  name="limit"
                  type="number"
                  step="any"
                  required
                  className={`${input} w-24`}
                  defaultValue={t?.limitValue}
                />
                <button className={btnPrimary}>{t ? "Modifier" : "Définir"}</button>
                {t && (
                  <button
                    type="button"
                    className={btnDanger}
                    onClick={() => run(() => api(`/thresholds/${t.id}`, { method: "DELETE" }))}
                  >
                    Supprimer
                  </button>
                )}
              </form>
            </Card>
          );
        })}
        {sensors.data?.length === 0 && <p className="text-foreground/60">Aucun capteur déclaré.</p>}
      </div>

      <details className="mb-8">
        <summary className="cursor-pointer text-sm font-medium">Déclarer un capteur</summary>
        <form onSubmit={addSensor} className="mt-3 flex flex-wrap items-center gap-2">
          <select name="kind" className={input} required>
            {Object.entries(KIND).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input name="topic" required placeholder="Topic MQTT" className={`${input} w-64`} />
          <select name="machineId" className={input}>
            <option value="">Aucune machine</option>
            {machines.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button className={btnPrimary}>Ajouter</button>
        </form>
      </details>

      <h2 className="mb-3 font-medium">Alertes</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-foreground/15 text-foreground/60">
            <tr>
              <th className="py-2 pr-4">Date</th>
              <th className="pr-4">Capteur</th>
              <th className="pr-4">Valeur</th>
              <th className="pr-4">Seuil</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {alerts.data?.map((a) => (
              <tr key={a.id} className={a.acknowledgedAt ? "" : "bg-pink/20"}>
                <td className="py-2 pr-4">{formatDate(a.at)}</td>
                <td className="pr-4">{sensorLabel(a.sensorId)}</td>
                <td className="pr-4 font-medium">{a.value}</td>
                <td className="pr-4">
                  {a.comparator === "gt" ? ">" : "<"} {a.limitValue}
                </td>
                <td className="text-right">
                  {a.acknowledgedAt ? (
                    <Badge tone="gray">Acquittée</Badge>
                  ) : (
                    <button className={btn} onClick={() => run(() => api(`/alerts/${a.id}/ack`, { method: "POST" }))}>
                      Acquitter
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {alerts.data?.length === 0 && <p className="mt-4 text-foreground/60">Aucune alerte.</p>}
      </div>
    </>
  );
}
