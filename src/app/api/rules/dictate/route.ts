import { z } from "zod";
import { jsonError, requireAuth } from "@/lib/auth";
import { dictateRule } from "@/lib/ai/dictate";

const body = z.object({ phrase: z.string().trim().min(3).max(300) });

// Règle dictée (S4) : phrase -> Claude -> JSON validé -> brouillon à relire.
// Rien n'est actif tant que le maker n'a pas confirmé (POST /api/rules/[id]/confirm).
export async function POST(req: Request) {
  const auth = await requireAuth(req);
  if (auth instanceof Response) return auth;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError(400, "Phrase invalide (3 à 300 caractères)");

  const r = await dictateRule(auth.id, parsed.data.phrase);
  switch (r.kind) {
    case "draft":
      return Response.json(
        { status: "draft", ruleId: r.ruleId, rule: r.rule, description: r.description },
        { status: 201 },
      );
    case "refused":
      return Response.json({ status: "refused", reason: r.reason }, { status: 200 });
    case "invalid":
      return jsonError(502, "La réponse de l'IA n'a pas pu être validée. Rien n'a été enregistré.");
    case "unavailable":
      return jsonError(503, "L'IA n'est pas disponible. Les règles de sécurité ne sont pas affectées.");
    case "failed":
      return jsonError(502, "L'IA n'a pas répondu. Les règles de sécurité ne sont pas affectées.");
  }
}
