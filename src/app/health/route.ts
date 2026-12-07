import { connection } from "next/server";

// Route de santé interrogée par le pipeline après chaque déploiement.
export async function GET() {
  // Avec cacheComponents, sans ceci la réponse serait figée au build
  // et APP_VERSION (injectée au runtime) ne serait pas lue.
  await connection();
  return Response.json({
    status: "ok",
    version: process.env.APP_VERSION ?? "dev",
  });
}
