"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btn, btnDanger, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Item = {
  id: string;
  label: string;
  category: string | null;
  unit: string | null;
  quantity: number;
  alertBelow: number | null;
  low: boolean;
  updatedAt: string;
};

const NO_CATEGORY = "Sans catégorie";
const UNITS = ["kg", "g", "m", "m²", "plaques", "bobines", "pièces", "L"];
const ACCENTS = ["var(--violet)", "var(--blue)", "var(--green)", "var(--yellow)", "var(--pink)"];

const fmt = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 3 });

/** Totaux d'une catégorie, unité par unité (on n'additionne jamais des kg et des plaques). */
function totals(items: Item[]) {
  const byUnit = new Map<string, number>();
  for (const i of items) byUnit.set(i.unit ?? "", (byUnit.get(i.unit ?? "") ?? 0) + i.quantity);
  return [...byUnit].map(([u, q]) => `${fmt(q)}${u ? ` ${u}` : ""}`).join(" · ");
}

export default function StocksPage() {
  const { data, error, reload } = useApi<Item[]>("/stock-items");
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setActionError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  function num(value: FormDataEntryValue | null): number | null {
    return value === null || value === "" ? null : Number(value);
  }
  const text = (value: FormDataEntryValue | null) => (typeof value === "string" && value.trim() ? value.trim() : null);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/stock-items", {
        method: "POST",
        json: {
          label: f.get("label"),
          category: text(f.get("category")),
          unit: text(f.get("unit")),
          quantity: num(f.get("quantity")),
          alertBelow: num(f.get("alertBelow")),
        },
      });
      form.reset();
    });
  }

  const groups = new Map<string, Item[]>();
  for (const i of data ?? []) {
    const key = i.category ?? NO_CATEGORY;
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  const categories = [...groups.keys()].sort((a, b) =>
    a === NO_CATEGORY ? 1 : b === NO_CATEGORY ? -1 : a.localeCompare(b, "fr"),
  );
  const lowCount = data?.filter((i) => i.low).length ?? 0;

  return (
    <>
      <PageTitle title="Matières premières">
        {lowCount > 0 && <Badge tone="pink">{lowCount} article(s) sous le seuil</Badge>}
      </PageTitle>
      <p className="mb-4 text-sm text-foreground/60">
        Quantités saisies à la main (pas de balance). Les makers les voient dans l’appli, sans pouvoir les modifier.
      </p>
      <ErrorText>{error || actionError}</ErrorText>

      {categories.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-2">
          {categories.map((c, idx) => {
            const items = groups.get(c)!;
            const low = items.filter((i) => i.low).length;
            return (
              <a
                key={c}
                href={`#cat-${idx}`}
                className="rounded-2xl border-[3px] border-ink bg-white px-3 py-2 text-sm shadow-[3px_3px_0_var(--ink)]"
                style={{ borderLeftWidth: 10, borderLeftColor: ACCENTS[idx % ACCENTS.length] }}
              >
                <span className="font-black">{c}</span>{" "}
                <span className="text-foreground/60">
                  {items.length} article{items.length > 1 ? "s" : ""} · {totals(items)}
                </span>
                {low > 0 && <span className="ml-2 font-extrabold text-[color:var(--pink)]">● {low} bas</span>}
              </a>
            );
          })}
        </div>
      )}

      <form onSubmit={add} className="mb-8 flex flex-wrap items-center gap-2">
        <input name="label" required placeholder="Article (ex. PLA noir 1,75 mm)" className={`${input} w-60`} />
        <input name="category" list="stock-categories" placeholder="Catégorie (ex. Filament)" className={`${input} w-44`} />
        <datalist id="stock-categories">
          {categories.filter((c) => c !== NO_CATEGORY).map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <input name="quantity" type="number" min="0" step="any" required placeholder="Quantité" className={`${input} w-28`} />
        <input name="unit" list="stock-units" placeholder="Unité" className={`${input} w-24`} />
        <datalist id="stock-units">
          {UNITS.map((u) => (
            <option key={u} value={u} />
          ))}
        </datalist>
        <input name="alertBelow" type="number" min="0" step="any" placeholder="Alerte sous" className={`${input} w-28`} />
        <button className={btnPrimary}>Ajouter</button>
      </form>

      <div className="grid gap-5 lg:grid-cols-2">
        {categories.map((c, idx) => {
          const items = groups.get(c)!;
          return (
            <section key={c} id={`cat-${idx}`}>
              <Card accent={ACCENTS[idx % ACCENTS.length]}>
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-black">{c}</h2>
                  <span className="text-sm font-bold text-foreground/60">{totals(items)}</span>
                </div>
                <ul className="divide-y-2 divide-soft">
                  {items.map((i) =>
                    editing === i.id ? (
                    <li key={i.id} className="py-2.5">
                      <form
                        className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-ink bg-cream p-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          void run(async () => {
                            await api(`/stock-items/${i.id}`, {
                              method: "PATCH",
                              json: {
                                label: f.get("label"),
                                category: text(f.get("category")),
                                unit: text(f.get("unit")),
                                alertBelow: num(f.get("alertBelow")),
                              },
                            });
                            setEditing(null);
                          });
                        }}
                      >
                        <input name="label" required defaultValue={i.label} aria-label="Article" className={`${input} w-48`} />
                        <input name="category" list="stock-categories" defaultValue={i.category ?? ""} placeholder="Catégorie" aria-label="Catégorie" className={`${input} w-32`} />
                        <input name="unit" list="stock-units" defaultValue={i.unit ?? ""} placeholder="Unité" aria-label="Unité" className={`${input} w-20`} />
                        <input name="alertBelow" type="number" min="0" step="any" defaultValue={i.alertBelow ?? ""} placeholder="Alerte sous" aria-label="Alerte sous" className={`${input} w-24`} />
                        <button className={btnPrimary}>OK</button>
                        <button type="button" className={btn} onClick={() => setEditing(null)}>
                          Annuler
                        </button>
                      </form>
                    </li>
                    ) : (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 py-2.5">
                      <div className="min-w-40 flex-1">
                        <p className="font-bold">
                          {i.label} {i.low && <Badge tone="pink">Stock bas</Badge>}
                        </p>
                        <p className="text-xs text-foreground/60">
                          {i.alertBelow !== null ? `Alerte sous ${fmt(i.alertBelow)} ${i.unit ?? ""} · ` : ""}
                          mis à jour {formatDate(i.updatedAt)}
                        </p>
                      </div>
                      <label className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          aria-label={`Quantité de ${i.label}`}
                          defaultValue={i.quantity}
                          key={`${i.id}-${i.updatedAt}`}
                          className={`${input} w-24 text-right font-bold`}
                          onBlur={(e) => {
                            const v = Number(e.target.value);
                            if (e.target.value !== "" && v !== i.quantity) {
                              void run(() => api(`/stock-items/${i.id}`, { method: "PATCH", json: { quantity: v } }));
                            }
                          }}
                        />
                        <span className="w-14 text-sm font-bold text-foreground/70">{i.unit ?? ""}</span>
                      </label>
                      <button className={btn} onClick={() => setEditing(i.id)}>
                        Modifier
                      </button>
                      <button
                        className={btnDanger}
                        onClick={() => {
                          if (confirm(`Supprimer « ${i.label} » ?`)) {
                            void run(() => api(`/stock-items/${i.id}`, { method: "DELETE" }));
                          }
                        }}
                      >
                        Supprimer
                      </button>
                    </li>
                    ),
                  )}
                </ul>
              </Card>
            </section>
          );
        })}
      </div>
      {data?.length === 0 && <p className="mt-4 text-foreground/60">Aucun article.</p>}
    </>
  );
}
