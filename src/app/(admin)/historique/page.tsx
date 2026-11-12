"use client";

import { useEffect, useState } from "react";
import { useApi } from "@/lib/client/api";
import { Badge, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Sensor = { id: string; kind: string; mqttTopic: string };
type History = {
  measurements: { value: number; unit: string; at: string; simulated: boolean }[];
  events: (
    | { type: "alert"; at: string; actor: string; sensorId: string; value: number; limitValue: number }
    | { type: "relay"; at: string; actor: string; machineId: string; action: string; reason: string }
  )[];
};

const ACTOR: Record<string, string> = { system: "Système", maker: "Maker", fabmanager: "Fabmanager" };
const REASON: Record<string, string> = {
  fin_impression: "fin d'impression",
  temperature: "température",
  fabmanager: "demande du fabmanager",
  etat_sur: "état sûr",
};

function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HistoriquePage() {
  // Période par défaut : les dernières 24 h, fixée au montage (pas pendant le prérendu).
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    const now = Date.now();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFrom(toLocalInput(new Date(now - 24 * 3600 * 1000)));
    setTo(toLocalInput(new Date(now)));
  }, []);
  const [sensorId, setSensorId] = useState("");
  const sensors = useApi<Sensor[]>("/sensors");

  const ready = from !== "" && to !== "";
  const valid = ready && new Date(to) > new Date(from);
  const query = valid
    ? `/history?from=${encodeURIComponent(new Date(from).toISOString())}&to=${encodeURIComponent(
        new Date(to).toISOString(),
      )}${sensorId ? `&sensorId=${sensorId}` : ""}`
    : null;
  const { data, error } = useApi<History>(query);

  const m = data?.measurements ?? [];
  const values = m.map((x) => x.value);
  const min = Math.min(...values);
  const max = Math.max(...values);

  return (
    <>
      <PageTitle title="Historique">
        <div className="flex flex-wrap gap-2">
          <input type="datetime-local" className={input} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="datetime-local" className={input} value={to} onChange={(e) => setTo(e.target.value)} />
          <select className={input} value={sensorId} onChange={(e) => setSensorId(e.target.value)}>
            <option value="">Aucune courbe</option>
            {sensors.data?.map((s) => (
              <option key={s.id} value={s.id}>
                {s.kind} — {s.mqttTopic}
              </option>
            ))}
          </select>
        </div>
      </PageTitle>
      {ready && !valid && <ErrorText>La fin doit être après le début.</ErrorText>}
      <ErrorText>{error}</ErrorText>

      {sensorId && (
        <Card className="mb-6">
          <h2 className="mb-2 font-medium">Mesures</h2>
          {m.length === 0 ? (
            <p className="text-sm text-foreground/60">Aucune mesure sur cette période.</p>
          ) : (
            <>
              <svg viewBox="0 0 600 120" className="h-32 w-full" role="img" aria-label="Courbe des mesures">
                <polyline
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  points={m
                    .map((x, i) => {
                      const px = m.length === 1 ? 300 : (i / (m.length - 1)) * 600;
                      const py = max === min ? 60 : 110 - ((x.value - min) / (max - min)) * 100;
                      return `${px},${py}`;
                    })
                    .join(" ")}
                />
              </svg>
              <p className="text-sm text-foreground/70">
                {m.length} mesure(s) — min {min}, max {max} {m[0].unit}
                {m.some((x) => x.simulated) && <> <Badge tone="amber">contient des mesures simulées</Badge></>}
              </p>
            </>
          )}
        </Card>
      )}

      <h2 className="mb-3 font-medium">Événements</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-foreground/15 text-foreground/60">
            <tr>
              <th className="py-2 pr-4">Date</th>
              <th className="pr-4">Acteur</th>
              <th className="pr-4">Événement</th>
            </tr>
          </thead>
          <tbody>
            {data?.events.map((ev, i) => (
              <tr key={i} className="border-b border-foreground/10">
                <td className="py-2 pr-4">{formatDate(ev.at)}</td>
                <td className="pr-4">{ACTOR[ev.actor] ?? ev.actor}</td>
                <td className="pr-4">
                  {ev.type === "alert"
                    ? `Alerte : ${ev.value} (seuil ${ev.limitValue})`
                    : `Relais ${ev.action === "off" ? "coupé" : "allumé"} — ${REASON[ev.reason] ?? ev.reason}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.events.length === 0 && <p className="mt-4 text-foreground/60">Aucun événement.</p>}
      </div>
    </>
  );
}
