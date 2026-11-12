import { checkWorkerToken } from "@/lib/worker-auth";
import { generateEveningSummary } from "@/lib/ai/summary";

// Déclencheur planifié : une tâche cron (sur le Raspberry Pi ou l'hébergement) appelle
// cette route en fin de journée avec le jeton partagé. L'heure est à définir.
export async function POST(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const result = await generateEveningSummary(new Date().toISOString().slice(0, 10));
  return Response.json({ day: result.day, generated: result.text !== null, aiError: result.aiError });
}
