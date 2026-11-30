// Appels à l'API Groq (format compatible OpenAI) : côté serveur uniquement. La clé vient de
// GROQ_API_KEY (variable d'environnement du serveur) ; ce module ne doit jamais être importé
// par un composant client. Un échec de l'IA ne bloque aucune règle de sécurité (elles vivent
// dans le worker, sans IA).

export class AiUnavailableError extends Error {}
export class AiFailedError extends Error {}

// Modèle à valider (docs/ia.md) : configurable sans toucher au code.
export const AI_MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

const ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

/**
 * Une requête texte -> texte. Lève AiUnavailableError (pas de clé) ou AiFailedError.
 * `json: true` demande une sortie JSON (le prompt doit alors mentionner « JSON »).
 * La sortie reste non fiable : l'appelant la valide toujours avec son schéma strict.
 */
export async function askAi(opts: {
  system: string;
  user: string;
  maxTokens: number;
  json?: boolean;
}): Promise<string> {
  const key = process.env.GROQ_API_KEY;
  if (!key) throw new AiUnavailableError("Clé API Groq non configurée sur le serveur");

  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: AI_MODEL,
        max_tokens: opts.maxTokens,
        temperature: 0.2,
        ...(opts.json ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: opts.system },
          { role: "user", content: opts.user },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw new AiFailedError("Groq injoignable");
  }
  if (!res.ok) throw new AiFailedError(`Erreur de l'API Groq (${res.status})`);

  const data = (await res.json().catch(() => null)) as {
    choices?: { finish_reason?: string; message?: { content?: string | null } }[];
  } | null;
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === "length") throw new AiFailedError("Réponse tronquée");
  const text = choice?.message?.content;
  if (!text) throw new AiFailedError("Réponse vide");
  return text;
}
