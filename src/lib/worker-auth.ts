import { timingSafeEqual } from "node:crypto";
import { jsonError } from "@/lib/auth";

/** Vérifie le jeton partagé avec le worker. Renvoie une Response d'erreur ou null. */
export function checkWorkerToken(req: Request): Response | null {
  const expected = process.env.WORKER_API_TOKEN;
  if (!expected) return jsonError(503, "Ingestion non configurée");
  const given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return jsonError(401, "Jeton worker invalide");
  }
  return null;
}
