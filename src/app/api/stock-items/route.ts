import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { serializeStockItem } from "@/lib/stock";

// Stocks de consommables saisis à la main (S2), réservés au fabmanager.
export async function GET(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const items = await prisma.stockItem.findMany({ orderBy: { label: "asc" } });
  return Response.json(items.map(serializeStockItem));
}

const createBody = z.object({
  label: z.string().trim().min(1).max(100),
  quantity: z.number().finite().nonnegative(),
  alertBelow: z.number().finite().nonnegative().nullable().optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const item = await prisma.stockItem.create({
    data: { ...parsed.data, alertBelow: parsed.data.alertBelow ?? null },
  });
  return Response.json(serializeStockItem(item), { status: 201 });
}
