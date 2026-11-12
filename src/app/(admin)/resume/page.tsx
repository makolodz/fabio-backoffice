"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { btnPrimary, Card, ErrorText, formatDate, PageTitle } from "@/components/ui";

type Summary = { id: string; day: string; body: string; generatedAt: string };
type Generated = {
  day: string;
  data: unknown;
  text: string | null;
  aiError: "unavailable" | "failed" | "unverified_numbers" | null;
};

const AI_ERROR = {
  unavailable: "L'IA n'est pas disponible (clé API non configurée).",
  failed: "L'IA n'a pas répondu.",
  unverified_numbers: "Le texte généré contenait des chiffres absents des données : il a été écarté.",
} as const;

export default function ResumePage() {
  const history = useApi<Summary[]>("/summaries");
  const [result, setResult] = useState<Generated | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      setResult(await api<Generated>("/summaries", { method: "POST", json: {} }));
      await history.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageTitle title="Résumé du soir">
        <button className={btnPrimary} onClick={generate} disabled={busy}>
          {busy ? "Génération…" : "Générer le résumé du jour"}
        </button>
      </PageTitle>
      <ErrorText>{error || history.error}</ErrorText>

      {result && (
        <Card className="mb-8">
          <h2 className="mb-2 font-medium">Résumé du {result.day}</h2>
          {result.text ? (
            <p className="whitespace-pre-wrap text-sm">{result.text}</p>
          ) : (
            <>
              <p className="mb-2 text-sm text-amber-700 dark:text-amber-400">
                {result.aiError ? AI_ERROR[result.aiError] : ""} Données brutes de la journée :
              </p>
              <pre className="overflow-x-auto rounded bg-foreground/5 p-3 text-xs">
                {JSON.stringify(result.data, null, 2)}
              </pre>
            </>
          )}
        </Card>
      )}

      <h2 className="mb-3 font-medium">Résumés précédents</h2>
      <div className="space-y-3">
        {history.data?.map((s) => (
          <Card key={s.id}>
            <p className="mb-1 text-xs text-foreground/60">
              Journée du {new Date(s.day).toLocaleDateString("fr-FR")} — générée le {formatDate(s.generatedAt)}
            </p>
            <p className="whitespace-pre-wrap text-sm">{s.body}</p>
          </Card>
        ))}
        {history.data?.length === 0 && <p className="text-foreground/60">Aucun résumé enregistré.</p>}
      </div>
    </>
  );
}
