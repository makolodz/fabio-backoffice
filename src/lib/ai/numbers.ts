const NUMBER = /\d+(?:[.,]\d+)?/g;
const norm = (n: string) => n.replace(",", ".");

/** Chaque nombre du texte doit exister dans les données fournies (docs/ia.md, évaluation). */
export function unverifiedNumbers(text: string, data: unknown): string[] {
  const allowed = new Set((JSON.stringify(data).match(NUMBER) ?? []).map(norm));
  return (text.match(NUMBER) ?? []).map(norm).filter((n) => !allowed.has(n));
}
