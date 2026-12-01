"use client";

import { useEffect, useState } from "react";
import { api, useApi, useEventStream } from "@/lib/client/api";
import { Badge, btn, btnDanger, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Machine = {
  id: string;
  name: string;
  kind: string;
  model: string | null;
  hasPlug: boolean;
  plugOn: boolean | null;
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
  autre: "Autre",
};

const KIND_ALIASES: Record<string, "printer3d" | "laser" | "autre"> = {
  printer3d: "printer3d",
  "imprimante 3d": "printer3d",
  imprimante: "printer3d",
  laser: "laser",
  "découpeuse laser": "laser",
  autre: "autre",
};

/** CSV « nom;type;modele » (séparateur ; ou ,), première ligne d'en-tête facultative. */
function parseMachinesCsv(text: string) {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const sep = (lines[0] ?? "").includes(";") ? ";" : ",";
  const rows = lines.map((l) => l.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
  if (rows[0] && /^nom$|^name$/i.test(rows[0][0])) rows.shift();
  return rows.flatMap(([name, kind, model]) => {
    const k = KIND_ALIASES[(kind ?? "").toLowerCase()];
    return name && k ? [{ name, kind: k, model: model || null }] : [];
  });
}

export default function MachinesPage() {
  const { data, error, reload, setData } = useApi<Machine[]>("/machines");
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  // Ordres de prise en cours : machineId -> état demandé (en attente du retour réel).
  const [pending, setPending] = useState<Record<string, boolean>>({});

  // Temps réel : l'état change sans rechargement (M1).
  useEventStream((e) => {
    if (e.type === "command_changed" && e.status === "failed") {
      const id = String(e.machineId);
      setPending((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== id)));
      setActionError("Le terminal n’a pas exécuté l’ordre (hors ligne ou prise inconnue).");
      return;
    }
    if (e.type !== "machine_state") return;
    const ev = e as unknown as Pick<Machine, "state" | "powerW" | "simulated" | "plugOn"> & {
      machineId: string;
      at: string;
    };
    // Retour d'état réel : l'ordre est confirmé quand la prise rapporte l'état demandé.
    setPending((p) =>
      ev.machineId in p && p[ev.machineId] === ev.plugOn
        ? Object.fromEntries(Object.entries(p).filter(([k]) => k !== ev.machineId))
        : p,
    );
    setData((list) =>
      list
        ? list.map((m) =>
            m.id === ev.machineId
              ? { ...m, state: ev.state, powerW: ev.powerW, simulated: ev.simulated, stateAt: ev.at, plugOn: ev.plugOn }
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

  async function run(fn: () => Promise<unknown>) {
    setActionError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/machines", {
        method: "POST",
        json: { name: f.get("name"), kind: f.get("kind"), model: String(f.get("model") ?? "").trim() || null },
      });
      form.reset();
    });
  }

  // Groupes : machines du même modèle ensemble, puis machines seules.
  const groups = new Map<string, Machine[]>();
  for (const m of data ?? []) {
    const key = m.model ? `model:${m.model}` : `solo:${m.id}`;
    groups.set(key, [...(groups.get(key) ?? []), m]);
  }
  const models = [...new Set((data ?? []).flatMap((m) => (m.model ? [m.model] : [])))];

  return (
    <>
      <PageTitle title="Machines" />
      <ErrorText>{error || actionError}</ErrorText>

      <form onSubmit={add} className="mb-8 flex flex-wrap items-center gap-2">
        <input name="name" required placeholder="Nom (ex. Prusa MK4 n°2)" className={`${input} w-56`} />
        <select name="kind" className={`${input} w-40`} defaultValue="printer3d">
          <option value="printer3d">Imprimante 3D</option>
          <option value="laser">Découpeuse laser</option>
          <option value="autre">Autre</option>
        </select>
        <input name="model" list="machine-models" placeholder="Modèle partagé (optionnel)" className={`${input} w-56`} />
        <datalist id="machine-models">
          {models.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
        <button className={btnPrimary}>Ajouter la machine</button>
      </form>
      <p className="-mt-6 mb-4 text-sm text-foreground/60">
        Les machines qui ont le même modèle apparaissent comme un seul groupe dans l’appli : un maker réserve « une
        Prusa MK4 » et Fabio lui attribue une unité libre.
      </p>
      <Card className="mb-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-60 flex-1">
            <h2 className="font-black">Importer des machines (CSV)</h2>
            <p className="text-sm text-foreground/70">
              Colonnes <code>nom;type;modele</code> — type : <code>printer3d</code>, <code>laser</code> ou{" "}
              <code>autre</code>. Les noms déjà présents sont ignorés.{" "}
              <a href="/exemples/machines-generiques.csv" download className="font-bold underline">
                Télécharger l’exemple (machines génériques)
              </a>
            </p>
          </div>
          <label className={`${btnPrimary} cursor-pointer`}>
            Choisir un fichier…
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                void run(async () => {
                  const rows = parseMachinesCsv(await file.text());
                  if (rows.length === 0) throw new Error("Aucune ligne valide dans le fichier.");
                  const r = await api<{ created: number; skipped: number }>("/machines/import", {
                    method: "POST",
                    json: { machines: rows },
                  });
                  setNotice(`${r.created} machine(s) importée(s)${r.skipped ? `, ${r.skipped} déjà présente(s)` : ""}.`);
                });
              }}
            />
          </label>
        </div>
        {notice && <p className="mt-3 rounded-2xl border-2 border-ink bg-green px-3 py-1.5 text-sm font-bold">{notice}</p>}
      </Card>

      <div className="space-y-8">
        {[...groups.entries()].map(([key, machines]) => {
          const model = machines[0].model;
          const free = machines.filter((m) => m.state === "free").length;
          return (
            <section key={key}>
              {model && (
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  <h2 className="text-xl font-black">{model}</h2>
                  <Badge tone="blue">
                    {machines.length} unité{machines.length > 1 ? "s" : ""}
                  </Badge>
                  <Badge tone={free > 0 ? "green" : "gray"}>
                    {free}/{machines.length} libre{free > 1 ? "s" : ""}
                  </Badge>
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {machines.map((m) => {
                  const [label, tone] = STATE[m.state];
                  return (
                    <Card key={m.id} accent={ACCENT[m.state]}>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-medium">{m.name}</h3>
                          <p className="text-sm text-foreground/60">
                            {KIND[m.kind] ?? m.kind}
                            {m.model ? ` · ${m.model}` : ""}
                          </p>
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
                      {m.hasPlug && (
                        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-cream px-3 py-2">
                          <span className="text-sm font-bold">
                            Prise : {m.plugOn === null ? "état inconnu" : m.plugOn ? "allumée" : "coupée"}
                          </span>
                          {m.id in pending ? (
                            <Badge tone="yellow">{pending[m.id] ? "Allumage…" : "Coupure…"}</Badge>
                          ) : (
                            <button
                              className={m.plugOn ? btn : btnPrimary}
                              onClick={() => {
                                const on = !m.plugOn;
                                if (m.state === "running" && !on && !confirm(`${m.name} est en marche. Couper sa prise quand même ?`)) return;
                                setPending((p) => ({ ...p, [m.id]: on }));
                                void api(`/machines/${m.id}/plug`, { method: "POST", json: { on } }).catch((e: Error) => {
                                  setPending((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== m.id)));
                                  setActionError(e.message);
                                });
                              }}
                            >
                              {m.plugOn ? "Couper" : "Allumer"}
                            </button>
                          )}
                        </div>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.simulated && <Badge tone="ink">⚠ Donnée simulée</Badge>}
                        {m.state === "unknown" && m.stateAt && <Badge tone="gray">Plus de mesure récente</Badge>}
                      </div>
                      {editing === m.id ? (
                        <form
                          className="mt-3 grid gap-2"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            void run(async () => {
                              await api(`/machines/${m.id}`, {
                                method: "PATCH",
                                json: {
                                  name: f.get("name"),
                                  kind: f.get("kind"),
                                  model: String(f.get("model") ?? "").trim() || null,
                                },
                              });
                              setEditing(null);
                            });
                          }}
                        >
                          <input name="name" required defaultValue={m.name} aria-label="Nom" className={input} autoFocus />
                          <select name="kind" defaultValue={m.kind} aria-label="Type" className={input}>
                            <option value="printer3d">Imprimante 3D</option>
                            <option value="laser">Découpeuse laser</option>
                            <option value="autre">Autre</option>
                          </select>
                          <input
                            name="model"
                            list="machine-models"
                            defaultValue={m.model ?? ""}
                            placeholder="Modèle partagé (vide = machine seule)"
                            aria-label="Modèle"
                            className={input}
                          />
                          <div className="flex gap-2">
                            <button className={btnPrimary}>Enregistrer</button>
                            <button type="button" className={btn} onClick={() => setEditing(null)}>
                              Annuler
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button className={btn} onClick={() => setEditing(m.id)}>
                            Modifier
                          </button>
                          <button
                            className={btnDanger}
                            onClick={() => {
                              if (!confirm(`Supprimer « ${m.name} » ? Ses réservations seront supprimées, ses capteurs détachés.`)) return;
                              void run(() => api(`/machines/${m.id}`, { method: "DELETE" }));
                            }}
                          >
                            Supprimer
                          </button>
                        </div>
                      )}
                    </Card>
                  );
                })}
              </div>
            </section>
          );
        })}
        {data?.length === 0 && <p className="text-foreground/60">Aucune machine.</p>}
      </div>
    </>
  );
}
