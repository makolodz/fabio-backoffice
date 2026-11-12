import { prisma } from "@/lib/db";
import { unverifiedNumbers } from "@/lib/ai/numbers";
import { AI_MODEL, AiFailedError, AiUnavailableError, askClaude } from "@/lib/ai/client";

// Résumé du soir (S3). Les entrées sont des agrégats lus en base, sans nom de membre.
// Le texte ne doit citer que ces données : chaque nombre du texte est vérifié contre elles.

const SYSTEM_PROMPT = `Tu rédiges un résumé de fin de journée pour le responsable d'un fablab, en français, très court.
Utilise uniquement les données fournies en JSON. N'ajoute aucun chiffre ni fait absent des données.
Si une donnée est manquante, écris qu'elle est indisponible.
Si des données sont marquées simulées, dis-le.
Tu peux suggérer d'aller vérifier quelque chose ; tu ne donnes aucun ordre à une machine.
Format : quelques points courts (à surveiller, incidents, stock à commander).`;

export type SummaryResult = {
  day: string;
  data: SummaryData;
  text: string | null;
  // Présent quand le texte n'a pas pu être produit : les données brutes restent affichées.
  aiError: "unavailable" | "failed" | "unverified_numbers" | null;
};

export type SummaryData = Awaited<ReturnType<typeof collectSummaryData>>;

export async function collectSummaryData(day: string) {
  const start = new Date(`${day}T00:00:00Z`);
  const end = new Date(start.getTime() + 24 * 3600 * 1000);
  const range = { gte: start, lt: end };

  const [alerts, faults, reservations, cancelled, jobs, stocks, sensors, machines] =
    await Promise.all([
      prisma.alert.findMany({ where: { at: range }, include: { threshold: { include: { sensor: true } } } }),
      prisma.machineState.findMany({ where: { at: range, state: "fault" }, include: { machine: true } }),
      prisma.reservation.groupBy({
        by: ["machineId"],
        where: { status: "confirmed", startsAt: range },
        _count: true,
      }),
      prisma.reservation.count({ where: { status: "cancelled", startsAt: range } }),
      prisma.printJob.findMany({ where: { startedAt: range } }),
      prisma.stockItem.findMany(),
      prisma.sensor.findMany({ include: { measurements: { orderBy: { at: "desc" }, take: 1 } } }),
      prisma.machine.findMany({ select: { id: true, name: true } }),
    ]);
  const name = (id: string) => machines.find((m) => m.id === id)?.name ?? "machine inconnue";

  return {
    day,
    // Totaux explicites : le modèle ne doit pas compter lui-même (chaque nombre du texte est vérifié).
    alerts_count: alerts.length,
    machine_faults_count: faults.length,
    alerts: alerts.map((a) => ({
      at: a.at.toISOString(),
      sensor_kind: a.threshold.sensor.kind,
      value: Number(a.value),
      limit: Number(a.threshold.limitValue),
      acknowledged: a.acknowledgedAt !== null,
    })),
    machine_faults: faults.map((f) => ({ machine: f.machine.name, at: f.at.toISOString() })),
    reservations: {
      confirmed_by_machine: reservations.map((r) => ({ machine: name(r.machineId), count: r._count })),
      cancelled: cancelled,
    },
    print_jobs: {
      finished: jobs.filter((j) => j.status === "finished").length,
      failed: jobs.filter((j) => j.status === "failed").length,
      simulated: jobs.some((j) => j.simulated),
    },
    low_stock: stocks
      .filter((s) => s.alertBelow !== null && Number(s.quantity) < Number(s.alertBelow))
      .map((s) => ({ label: s.label, quantity: Number(s.quantity), alert_below: Number(s.alertBelow) })),
    silent_sensors: sensors
      .filter((s) => !s.measurements[0] || s.measurements[0].at < start)
      .map((s) => s.mqttTopic),
  };
}

export async function generateEveningSummary(day: string): Promise<SummaryResult> {
  const data = await collectSummaryData(day);
  let text: string | null = null;
  let output: string | null = null;
  let aiError: SummaryResult["aiError"] = null;

  try {
    output = await askClaude({
      system: SYSTEM_PROMPT,
      user: `Données de la journée :\n${JSON.stringify(data, null, 2)}`,
      maxTokens: 2000,
    });
    if (unverifiedNumbers(output, data).length > 0) {
      aiError = "unverified_numbers";
    } else {
      text = output.trim();
    }
  } catch (e) {
    aiError = e instanceof AiUnavailableError ? "unavailable" : "failed";
    if (e instanceof AiFailedError) output = null;
  }

  if (aiError !== "unavailable") {
    await prisma.aiCall.create({
      data: {
        kind: `evening_summary:${AI_MODEL}`,
        input: JSON.stringify(data),
        output,
        error: aiError,
      },
    });
  }
  if (text) {
    await prisma.eveningSummary.create({ data: { day: new Date(`${day}T00:00:00Z`), body: text } });
  }
  return { day, data, text, aiError };
}
