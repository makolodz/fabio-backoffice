"use client";

import { useEffect } from "react";
import { useApi, useEventStream } from "@/lib/client/api";
import { Badge, Card, ErrorText, formatDate, PageTitle } from "@/components/ui";

type Machine = {
  id: string;
  name: string;
  kind: string;
  remoteStartAllowed: boolean;
  state: "free" | "running" | "fault" | "unknown";
  powerW: number | null;
  stateAt: string | null;
  simulated: boolean;
};

const STATE = {
  free: ["Libre", "green"],
  running: ["En marche", "yellow"],
  fault: ["En panne", "pink"],
  unknown: ["Inconnu", "gray"],
} as const;

const ACCENT = {
  free: "var(--green)",
  running: "var(--yellow)",
  fault: "var(--pink)",
  unknown: "var(--soft)",
} as const;

const KIND: Record<string, string> = {
  printer3d: "Imprimante 3D",
  laser: "Découpeuse laser",
  cnc: "CNC",
  autre: "Autre",
};

export default function MachinesPage() {
  const { data, error, reload, setData } = useApi<Machine[]>("/machines");

  // Temps réel : l'état change sans rechargement (M1).
  useEventStream((e) => {
    if (e.type !== "machine_state") return;
    const ev = e as unknown as Pick<Machine, "state" | "powerW" | "simulated"> & {
      machineId: string;
      at: string;
    };
    setData((list) =>
      list
        ? list.map((m) =>
            m.id === ev.machineId
              ? { ...m, state: ev.state, powerW: ev.powerW, simulated: ev.simulated, stateAt: ev.at }
              : m,
          )
        : list,
    );
  });

  // Un état sans mesure récente doit repasser à « inconnu » : on recharge régulièrement.
  useEffect(() => {
    const t = setInterval(reload, 30_000);
    return () => clearInterval(t);
  }, [reload]);

  return (
    <>
      <PageTitle title="Machines" />
      <ErrorText>{error}</ErrorText>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((m) => {
          const [label, tone] = STATE[m.state];
          return (
            <Card key={m.id} accent={ACCENT[m.state]}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-medium">{m.name}</h2>
                  <p className="text-sm text-foreground/60">{KIND[m.kind] ?? m.kind}</p>
                </div>
                <Badge tone={tone}>{label}</Badge>
              </div>
              <dl className="mt-3 space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-foreground/60">Puissance</dt>
                  <dd>{m.powerW === null ? "—" : `${m.powerW} W`}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-foreground/60">Dernière mesure</dt>
                  <dd>{formatDate(m.stateAt)}</dd>
                </div>
              </dl>
              <div className="mt-3 flex gap-2">
                {m.simulated && <Badge tone="ink">⚠ Donnée simulée</Badge>}
                {m.state === "unknown" && m.stateAt && (
                  <Badge tone="gray">Plus de mesure récente</Badge>
                )}
              </div>
            </Card>
          );
        })}
        {data?.length === 0 && <p className="text-foreground/60">Aucune machine.</p>}
      </div>
    </>
  );
}
