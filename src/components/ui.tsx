import type { ReactNode } from "react";

export const btn =
  "rounded-md border border-foreground/20 px-3 py-1.5 text-sm font-medium hover:bg-foreground/5 disabled:opacity-50";
export const btnPrimary =
  "rounded-md bg-foreground px-3 py-1.5 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50";
export const input =
  "rounded-md border border-foreground/20 bg-background px-2 py-1.5 text-sm";

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`rounded-lg border border-foreground/15 p-4 ${className}`}>{children}</div>
  );
}

const tones = {
  green: "bg-green-500/15 text-green-700 dark:text-green-400",
  blue: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
  red: "bg-red-500/15 text-red-700 dark:text-red-400",
  gray: "bg-foreground/10 text-foreground/70",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
} as const;

export function Badge({ tone = "gray", children }: { tone?: keyof typeof tones; children: ReactNode }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return children ? <p className="mb-3 text-sm text-red-600 dark:text-red-400">{children}</p> : null;
}

export function formatDate(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
}
