import Anthropic from "@anthropic-ai/sdk";

// Appels à l'API Claude : côté serveur uniquement. La clé vient de ANTHROPIC_API_KEY
// (variable d'environnement du serveur) ; ce module ne doit jamais être importé par un
// composant client. Un échec de l'IA ne bloque aucune règle de sécurité (elles vivent
// dans le worker, sans IA).

export class AiUnavailableError extends Error {}
export class AiFailedError extends Error {}

// Modèle à valider (docs/ia.md) : configurable sans toucher au code.
export const AI_MODEL = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";

let client: Anthropic | undefined;

function getClient(): Anthropic {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new AiUnavailableError("Clé API Claude non configurée sur le serveur");
  }
  return (client ??= new Anthropic({ timeout: 60_000, maxRetries: 1 }));
}

/** Une requête texte -> texte. Lève AiUnavailableError (pas de clé) ou AiFailedError. */
export async function askClaude(opts: {
  system: string;
  user: string;
  maxTokens: number;
}): Promise<string> {
  const anthropic = getClient();
  try {
    const response = await anthropic.messages.create({
      model: AI_MODEL,
      max_tokens: opts.maxTokens,
      // Tâches courtes : effort bas. (Sur ce modèle la réflexion est toujours active.)
      output_config: { effort: "low" },
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    });
    if (response.stop_reason === "refusal") {
      throw new AiFailedError("Le modèle a refusé la requête");
    }
    if (response.stop_reason === "max_tokens") {
      throw new AiFailedError("Réponse tronquée");
    }
    const text = response.content
      .flatMap((b) => (b.type === "text" ? [b.text] : []))
      .join("");
    if (!text) throw new AiFailedError("Réponse vide");
    return text;
  } catch (e) {
    if (e instanceof AiFailedError || e instanceof AiUnavailableError) throw e;
    if (e instanceof Anthropic.APIError) {
      throw new AiFailedError(`Erreur de l'API Claude (${e.status ?? "réseau"})`);
    }
    throw new AiFailedError("Erreur de l'API Claude");
  }
}
