"use client";

import { useEffect, useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btn, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Terminal = { online: boolean; lastSeen: string | null; queued: number };
type Closure = { enabled: boolean; time: string };
type Capability = { name: string; type: string; unit?: string; access: string };
type Device = {
  name: string;
  topic: string;
  model: string | null;
  capabilities: Capability[];
  readings: Record<string, unknown>;
  lastSeen: string | null;
  sensor: { kind: string; machineId: string | null } | null;
};
type Machine = { id: string; name: string };

const KINDS = [
  ["power", "Prise (puissance)"],
  ["presence", "Présence"],
  ["pm", "Particules (air)"],
  ["voc", "COV (air)"],
  ["temperature", "Température"],
] as const;

/** Type de capteur proposé d'après les capacités (le fabmanager peut changer). */
function guessKind(caps: Capability[]) {
  const n = new Set(caps.map((c) => c.name));
  if (n.has("power")) return "power";
  if (n.has("occupancy") || n.has("presence")) return "presence";
  if (n.has("pm25") || n.has("pm2_5")) return "pm";
  if (n.has("voc") || n.has("voc_index")) return "voc";
  if (n.has("temperature")) return "temperature";
  return "presence";
}

const fmtValue = (v: unknown, unit?: string) =>
  typeof v === "boolean" ? (v ? "oui" : "non") : `${String(v)}${unit ? ` ${unit}` : ""}`;

export default function TerminalPage() {
  const terminal = useApi<Terminal>("/terminal");
  const closure = useApi<Closure>("/settings/closure");
  const devices = useApi<Device[]>("/devices");
  const machines = useApi<Machine[]>("/machines");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [pairingUntil, setPairingUntil] = useState<number | null>(null);
  const [left, setLeft] = useState(0);

  // Rafraîchit le terminal et les appareils (nouvel appareil après appairage).
  const { reload: reloadT } = terminal;
  const { reload: reloadD } = devices;
  useEffect(() => {
    const t = setInterval(() => {
      void reloadT();
      void reloadD();
    }, pairingUntil ? 4_000 : 15_000);
    return () => clearInterval(t);
  }, [reloadT, reloadD, pairingUntil]);
  useEffect(() => {
    if (!pairingUntil) return;
    const t = setInterval(() => {
      const s = Math.max(0, Math.round((pairingUntil - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) setPairingUntil(null);
    }, 1000);
    return () => clearInterval(t);
  }, [pairingUntil]);

  async function run(fn: () => Promise<unknown>, ok: string) {
    setErr("");
    setMsg("");
    try {
      await fn();
      setMsg(ok);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Erreur");
    }
  }

  const t = terminal.data;
  return (
    <>
      <PageTitle title="Terminal & capteurs">
        {t && (
          <Badge tone={t.online ? "green" : "pink"}>
            {t.online ? "Terminal en ligne" : "Terminal hors ligne"}
          </Badge>
        )}
      </PageTitle>
      <ErrorText>{terminal.error || closure.error || devices.error || err}</ErrorText>
      {msg && <p className="mb-4 rounded-2xl border-[3px] border-ink bg-green px-4 py-2 text-sm font-bold">{msg}</p>}

      <div className="mb-8 grid gap-4 lg:grid-cols-3">
        <Card accent={t?.online ? "var(--green)" : "var(--pink)"}>
          <h2 className="mb-2 text-lg font-black">Raspberry Pi</h2>
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-foreground/60">Dernier signal</dt>
              <dd>{formatDate(t?.lastSeen)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-foreground/60">Événements en attente</dt>
              <dd>{t?.queued ?? 0}</dd>
            </div>
          </dl>
          <p className="mt-2 text-xs text-foreground/60">
            Signal toutes les 30 s. Si le réseau coupe, le terminal garde les mesures en file et les renvoie au retour.
          </p>
        </Card>

        <Card accent="var(--violet)">
          <h2 className="mb-2 text-lg font-black">Appairer un capteur</h2>
          <p className="mb-3 text-sm text-foreground/70">
            Ouvre le réseau Zigbee 2 minutes, puis mets le capteur en mode appairage. Il apparaît ci-dessous avec ses
            capacités, sans modifier le code.
          </p>
          <button
            className={btnPrimary}
            disabled={!!pairingUntil}
            onClick={() =>
              void run(async () => {
                await api("/pairing", { method: "POST" });
                setPairingUntil(Date.now() + 120_000);
                setLeft(120);
              }, "Appairage demandé au terminal.")
            }
          >
            {pairingUntil ? `Appairage ouvert (${left} s)` : "Lancer l’appairage"}
          </button>
        </Card>

        <Card accent="var(--yellow)">
          <h2 className="mb-2 text-lg font-black">Fermeture planifiée</h2>
          <p className="mb-3 text-sm text-foreground/70">
            Chaque soir, toutes les prises sont coupées (économies d’énergie). Une machine en marche est coupée dès
            qu’elle s’arrête. Le terminal l’applique même sans Internet.
          </p>
          {closure.data && (
            <form
              className="flex flex-wrap items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void run(async () => {
                  await api("/settings/closure", {
                    method: "PUT",
                    json: { enabled: f.get("enabled") === "on", time: f.get("time") },
                  });
                  await closure.reload();
                }, "Fermeture enregistrée (le terminal la reçoit sous 30 s).");
              }}
            >
              <label className="flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" name="enabled" defaultChecked={closure.data.enabled} className="size-5" />
                Activée
              </label>
              <input type="time" name="time" required defaultValue={closure.data.time} className={`${input} w-28`} />
              <button className={btn}>Enregistrer</button>
            </form>
          )}
        </Card>
      </div>

      <Card accent="var(--pink)" className="mb-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-60 flex-1">
            <h2 className="text-lg font-black">Notifications push</h2>
            <p className="text-sm text-foreground/70">
              Envoie une notification de test aux téléphones où ton compte est connecté (appli installée par l’APK).
            </p>
          </div>
          <button
            className={btn}
            onClick={() =>
              void run(async () => {
                const r = await api<{ tokens: number; ok: number; errors: string[] }>("/push-tokens/test", { method: "POST" });
                if (r.tokens === 0) throw new Error("Aucun téléphone enregistré : connecte-toi dans l’APK, accepte les notifications, puis réessaie.");
                if (r.errors.length) throw new Error(`Expo a refusé : ${r.errors.join(", ")} (Firebase pas encore configuré ?)`);
              }, "Notification envoyée : regarde ton téléphone.")
            }
          >
            Envoyer une notification de test
          </button>
        </div>
      </Card>

      <h2 className="mb-3 text-xl font-black">Appareils détectés</h2>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {devices.data?.map((d) => (
          <Card key={d.topic} accent={d.sensor ? "var(--green)" : "var(--blue)"}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-bold">{d.name}</h3>
                <p className="text-xs text-foreground/60">
                  {d.model ?? "modèle inconnu"} · vu {formatDate(d.lastSeen)}
                </p>
              </div>
              {d.sensor ? <Badge tone="green">Suivi</Badge> : <Badge tone="blue">Nouveau</Badge>}
            </div>
            <ul className="mt-3 flex flex-wrap gap-1.5">
              {d.capabilities.map((c) => (
                <li key={c.name} className="rounded-full border-2 border-ink bg-soft px-2 py-0.5 text-xs font-bold">
                  {c.name}
                  {c.name in d.readings ? ` : ${fmtValue(d.readings[c.name], c.unit)}` : ""}
                  {c.access !== "read" ? " ✎" : ""}
                </li>
              ))}
            </ul>
            {!d.sensor && (
              <form
                className="mt-3 flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await api("/sensors", {
                      method: "POST",
                      json: { kind: f.get("kind"), mqttTopic: d.topic, machineId: f.get("machineId") || null },
                    });
                    await devices.reload();
                  }, `« ${d.name} » est maintenant suivi.`);
                }}
              >
                <select name="kind" defaultValue={guessKind(d.capabilities)} className={`${input} w-40`}>
                  {KINDS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
                <select name="machineId" defaultValue="" className={`${input} w-44`}>
                  <option value="">Atelier (aucune machine)</option>
                  {machines.data?.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
                <button className={btnPrimary}>Suivre</button>
              </form>
            )}
          </Card>
        ))}
        {devices.data?.length === 0 && (
          <p className="text-foreground/60">Aucun appareil remonté par le terminal pour l’instant.</p>
        )}
      </div>
    </>
  );
}
