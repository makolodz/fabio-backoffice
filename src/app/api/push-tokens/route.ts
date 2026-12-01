import { z } from "zod";
import { prisma } from "@/lib/db";
import { jsonError, requireAuth } from "@/lib/auth";

const body = z.object({ token: z.string().regex(/^(Exponent|Expo)PushToken\[.+\]$/) });

// Le téléphone enregistre son jeton Expo Push à la connexion.
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Jeton invalide");
  await prisma.pushToken.upsert({
    where: { token: parsed.data.token },
    update: { memberId: auth.id },
    create: { token: parsed.data.token, memberId: auth.id },
  });
  return new Response(null, { status: 204 });
}
