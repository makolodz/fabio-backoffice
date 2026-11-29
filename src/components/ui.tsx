import type { ReactNode } from "react";

// Identité « Pop » (voir globals.css) : bordures encre épaisses, ombres décalées, pastilles.
const btnBase =
  "inline-block cursor-pointer rounded-full border-[3px] border-ink px-4 py-1.5 text-sm font-extrabold text-ink shadow-[3px_3px_0_var(--ink)] transition hover:-translate-x-px hover:-translate-y-px hover:shadow-[4px_4px_0_var(--ink)] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0_var(--ink)] disabled:cursor-not-allowed disabled:opacity-50";

export const btn = `${btnBase} bg-white`;
export const btnPrimary = `${btnBase} bg-yellow`;
export const btnDanger = `${btnBase} bg-pink`;
export const input = "bg-white px-3 py-1.5 text-sm";

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-3xl font-black tracking-tight">{title}</h1>
      {children}
    </div>
  );
}

export function Card({
  children,
  className = "",
  accent,
}: {
  children: ReactNode;
  className?: string;
  /** Couleur de la bande du haut, comme les cartes de la landing. */
  accent?: string;
}) {
  return (
    <div
      className={`rounded-[22px] border-[3px] border-ink bg-white p-4 shadow-[5px_5px_0_var(--ink)] ${className}`}
      style={accent ? { borderTopWidth: 12, borderTopColor: accent } : undefined}
    >
      {children}
    </div>
  );
}

// libre = vert, en marche = jaune, panne = rose, inconnu = gris.
// « ink » (noir à bord jaune pointillé) est réservé aux données simulées : bien visible.
const tones = {
  green: "bg-green text-ink",
  yellow: "bg-yellow text-ink",
  pink: "bg-pink text-ink",
  blue: "bg-sky text-ink",
  gray: "bg-soft text-ink/70",
  ink: "border-dashed border-yellow bg-ink text-white",
} as const;

export function Badge({ tone = "gray", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span
      className={`inline-block shrink-0 whitespace-nowrap rounded-full border-2 border-ink px-2.5 py-0.5 text-xs font-extrabold ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? (
    <p
      role="alert"
      className="mb-4 rounded-2xl border-[3px] border-ink bg-pink px-4 py-2 text-sm font-bold shadow-[3px_3px_0_var(--ink)]"
    >
      {children}
    </p>
  ) : null;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}
