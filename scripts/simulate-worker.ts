// Simule le worker : envoie des états de machines à l'API d'ingestion.
// Tout est marqué `simulated: true`. Usage :
//   API_URL=http://localhost:3000 WORKER_API_TOKEN=... pnpm tsx scripts/simulate-worker.ts <machineId> [free|running|fault]
import "dotenv/config";

const [machineId, state = "running"] = process.argv.slice(2);
if (!machineId) {
  console.error("Usage : simulate-worker.ts <machineId> [free|running|fault]");
  process.exit(1);
}
const apiUrl = process.env.API_URL ?? "http://localhost:3000";
const token = process.env.WORKER_API_TOKEN;
if (!token) throw new Error("WORKER_API_TOKEN manquant");

const powerByState: Record<string, number> = { free: 2, running: 180, fault: 0 };

async function main() {
const res = await fetch(`${apiUrl}/api/ingest/machine-state`, {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({
    machineId,
    state,
    powerW: powerByState[state] ?? null,
    simulated: true,
  }),
});
console.log(res.status, res.status === 204 ? "ok" : await res.text());
}
main().catch((e) => { console.error(e); process.exit(1); });
