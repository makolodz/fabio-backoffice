// Simule le worker : envoie des données à l'API d'ingestion, toutes marquées `simulated: true`.
//
//   API_URL=http://localhost:3000 WORKER_API_TOKEN=... tsx scripts/simulate-worker.ts <commande>
//
//   machine <machineId> [free|running|fault]   état d'une machine
//   print <jobId> <printing|finished|failed> [%]   avancement d'une impression
//   measure <sensorId> <valeur> [unité]        mesure forcée ; comme le worker, compare au
//                                              seuil et crée l'alerte en cas de dépassement
import "dotenv/config";

const apiUrl = process.env.API_URL ?? "http://localhost:3000";
const token = process.env.WORKER_API_TOKEN;
if (!token) throw new Error("WORKER_API_TOKEN manquant");

const headers = { "Content-Type": "application/json", Authorization: `Bearer ${token}` };
const powerByState: Record<string, number> = { free: 2, running: 180, fault: 0 };

async function post(path: string, body: unknown) {
  const res = await fetch(`${apiUrl}${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  console.log(path, res.status, res.ok ? "ok" : await res.text());
  return res;
}

async function main() {
  const [cmd, id, arg, unit = "ug_m3"] = process.argv.slice(2);

  if (cmd === "machine" && id) {
    const state = arg ?? "running";
    await post("/api/ingest/machine-state", {
      machineId: id,
      state,
      powerW: powerByState[state] ?? null,
      simulated: true,
    });
  } else if (cmd === "print" && id && arg) {
    // print <jobId> <printing|finished|failed> [pourcentage]
    const pct = process.argv[5];
    await post("/api/ingest/print-job", {
      jobId: id,
      status: arg,
      progressPct: pct === undefined ? undefined : Number(pct),
      simulated: true,
    });
  } else if (cmd === "measure" && id && arg) {
    const value = Number(arg);
    await post("/api/ingest/measurement", { sensorId: id, value, unit, simulated: true });
    const res = await fetch(`${apiUrl}/api/worker/thresholds`, { headers });
    const { thresholds } = (await res.json()) as {
      thresholds: { id: string; sensorId: string; comparator: string; limitValue: number }[];
    };
    for (const t of thresholds.filter((t) => t.sensorId === id)) {
      const exceeded = t.comparator === "gt" ? value > t.limitValue : value < t.limitValue;
      if (exceeded) await post("/api/ingest/alert", { thresholdId: t.id, value });
    }
  } else {
    console.error("Usage : machine <machineId> [état] | print <jobId> <statut> [%] | measure <sensorId> <valeur> [unité]");
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
