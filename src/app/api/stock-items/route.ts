import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";
import { serializeStockItem } from "@/lib/stock";

// Stocks de matières premières saisis à la main (S2). Tout membre connecté peut les
// consulter (« reste-t-il du PLA noir ? ») ; seul le fabmanager les modifie.
export async function GET(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const items = await prisma.stockItem.findMany({ orderBy: [{ category: "asc" }, { label: "asc" }] });
  return Response.json(items.map(serializeStockItem));
}

const createBody = z.object({
  label: z.string().trim().min(1).max(100),
  category: z.string().trim().max(50).nullable().optional(),
  unit: z.string().trim().max(20).nullable().optional(),
  quantity: z.number().finite().nonnegative(),
  alertBelow: z.number().finite().nonnegative().nullable().optional(),
});

export async function POST(req: Request) {
  const auth = await requireAuth(req, "fabmanager");
  if (auth instanceof Response) return auth;
  const parsed = createBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Données invalides");
  const item = await prisma.stockItem.create({
    data: {
      ...parsed.data,
      category: parsed.data.category || null,
      unit: parsed.data.unit || null,
      alertBelow: parsed.data.alertBelow ?? null,
    },
  });
  return Response.json(serializeStockItem(item), { status: 201 });
}
