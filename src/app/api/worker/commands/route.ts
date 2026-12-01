import { prisma } from "@/lib/db";
import { checkWorkerToken } from "@/lib/worker-auth";

// Le terminal relève les ordres en attente (toutes les quelques secondes). Un ordre trop vieux
// (terminal hors ligne longtemps) est abandonné : on ne rallume pas une prise 1 h plus tard.
export async function GET(req: Request) {
  const denied = checkWorkerToken(req);
  if (denied) return denied;
  const stale = new Date(Date.now() - 5 * 60_000);
  await prisma.command.updateMany({
    where: { status: "pending", createdAt: { lt: stale } },
    data: { status: "failed", result: "Terminal injoignable : ordre expiré", doneAt: new Date() },
  });
  const pending = await prisma.command.findMany({ where: { status: "pending" }, orderBy: { createdAt: "asc" }, take: 20 });
  if (pending.length) {
    await prisma.command.updateMany({ where: { id: { in: pending.map((c) => c.id) } }, data: { status: "sent" } });
  }
  return Response.json(pending.map((c) => ({ id: c.id, kind: c.kind, machineId: c.machineId, payload: c.payload })));
}
