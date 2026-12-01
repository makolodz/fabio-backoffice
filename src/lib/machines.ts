import { prisma } from "@/lib/db";

// Délai sans mesure au-delà duquel l'état affiché est « inconnu » (exigence M1).
// Valeur à définir/mesurer avec le matériel : configurable par l'environnement.
export const STALE_AFTER_SECONDS = Number(process.env.STALE_AFTER_SECONDS) || 120;

export type MachineView = {
  id: string;
  name: string;
  kind: string;
  /** Modèle partagé par des machines identiques (null = machine seule). */
  model: string | null;
  /** Une prise connectée est associée (commande marche/arrêt possible). */
  hasPlug: boolean;
  /** État réel du relais (null = inconnu). */
  plugOn: boolean | null;
  state: "free" | "running" | "fault" | "unknown";
  powerW: number | null;
  stateAt: string | null;
  simulated: boolean;
};

export async function listMachines(): Promise<MachineView[]> {
  const machines = await prisma.machine.findMany({
    orderBy: { name: "asc" },
    include: {
      states: { orderBy: { at: "desc" }, take: 1 },
      sensors: { where: { kind: "power" }, select: { id: true }, take: 1 },
    },
  });
  const now = Date.now();
  return machines.map((m) => {
    const last = m.states[0];
    // Pas de mesure récente = « inconnu », jamais le dernier état connu.
    const stale = !last || now - last.at.getTime() > STALE_AFTER_SECONDS * 1000;
    return {
      id: m.id,
      name: m.name,
      kind: m.kind,
      model: m.model,
      hasPlug: m.sensors.length > 0,
      plugOn: stale || !last ? null : last.plugOn,
      state: stale ? "unknown" : last.state,
      powerW: stale || last.powerW === null ? null : Number(last.powerW),
      stateAt: last ? last.at.toISOString() : null,
      simulated: last?.simulated ?? false,
    };
  });
}
