"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btnDanger, btnPrimary, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Item = {
  id: string;
  label: string;
  quantity: number;
  alertBelow: number | null;
  low: boolean;
  updatedAt: string;
};

export default function StocksPage() {
  const { data, error, reload } = useApi<Item[]>("/stock-items");
  const [actionError, setActionError] = useState("");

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

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/stock-items", {
        method: "POST",
        json: { label: f.get("label"), quantity: num(f.get("quantity")), alertBelow: num(f.get("alertBelow")) },
      });
      form.reset();
    });
  }

  const lowCount = data?.filter((i) => i.low).length ?? 0;

  return (
    <>
      <PageTitle title="Stocks">
        {lowCount > 0 && <Badge tone="pink">{lowCount} article(s) sous le seuil</Badge>}
      </PageTitle>
      <p className="mb-4 text-sm text-foreground/60">Quantités saisies à la main (pas de balance).</p>
      <ErrorText>{error || actionError}</ErrorText>

      <form onSubmit={add} className="mb-6 flex flex-wrap items-center gap-2">
        <input name="label" required placeholder="Article (ex. filament PLA noir)" className={`${input} w-64`} />
        <input name="quantity" type="number" min="0" step="any" required placeholder="Quantité" className={`${input} w-28`} />
        <input name="alertBelow" type="number" min="0" step="any" placeholder="Alerte sous" className={`${input} w-28`} />
        <button className={btnPrimary}>Ajouter</button>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-foreground/15 text-foreground/60">
            <tr>
              <th className="py-2 pr-4">Article</th>
              <th className="pr-4">Quantité</th>
              <th className="pr-4">Alerte sous</th>
              <th className="pr-4">Mis à jour</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((i) => (
              <tr key={i.id} className="border-b border-foreground/10">
                <td className="py-2 pr-4">
                  {i.label} {i.low && <Badge tone="pink">Stock bas</Badge>}
                </td>
                <td className="pr-4">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    defaultValue={i.quantity}
                    key={`${i.id}-${i.updatedAt}`}
                    className={`${input} w-24`}
                    onBlur={(e) => {
                      const v = Number(e.target.value);
                      if (e.target.value !== "" && v !== i.quantity) {
                        void run(() => api(`/stock-items/${i.id}`, { method: "PATCH", json: { quantity: v } }));
                      }
                    }}
                  />
                </td>
                <td className="pr-4">{i.alertBelow ?? "—"}</td>
                <td className="pr-4">{formatDate(i.updatedAt)}</td>
                <td className="text-right">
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
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <p className="mt-4 text-foreground/60">Aucun article.</p>}
      </div>
    </>
  );
}
