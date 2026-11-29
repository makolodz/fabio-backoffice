"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btnDanger, btnPrimary, ErrorText, formatDate, PageTitle } from "@/components/ui";

type Member = {
  id: string;
  email: string;
  displayName: string;
  role: "maker" | "fabmanager";
  status: "pending" | "active" | "disabled";
  createdAt: string;
};

const STATUS = {
  pending: ["En attente", "yellow"],
  active: ["Actif", "green"],
  disabled: ["Désactivé", "gray"],
} as const;

export default function MembresPage() {
  const { data, error, reload } = useApi<Member[]>("/members");
  const [actionError, setActionError] = useState("");

  async function setStatus(id: string, status: "active" | "disabled") {
    setActionError("");
    try {
      await api(`/members/${id}`, { method: "PATCH", json: { status } });
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  const pending = data?.filter((m) => m.status === "pending").length ?? 0;

  return (
    <>
      <PageTitle title="Membres">
        {pending > 0 && <Badge tone="yellow">{pending} inscription(s) à valider</Badge>}
      </PageTitle>
      <ErrorText>{error || actionError}</ErrorText>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-foreground/15 text-foreground/60">
            <tr>
              <th className="py-2 pr-4">Nom</th>
              <th className="pr-4">E-mail</th>
              <th className="pr-4">Rôle</th>
              <th className="pr-4">Statut</th>
              <th className="pr-4">Inscrit le</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((m) => {
              const [label, tone] = STATUS[m.status];
              return (
                <tr key={m.id} className="border-b border-foreground/10">
                  <td className="py-2 pr-4">{m.displayName}</td>
                  <td className="pr-4">{m.email}</td>
                  <td className="pr-4">{m.role === "fabmanager" ? "Fabmanager" : "Maker"}</td>
                  <td className="pr-4">
                    <Badge tone={tone}>{label}</Badge>
                  </td>
                  <td className="pr-4">{formatDate(m.createdAt)}</td>
                  <td className="space-x-2 whitespace-nowrap text-right">
                    {m.role === "maker" && m.status !== "active" && (
                      <button className={btnPrimary} onClick={() => setStatus(m.id, "active")}>
                        {m.status === "pending" ? "Valider" : "Réactiver"}
                      </button>
                    )}
                    {m.role === "maker" && m.status === "active" && (
                      <button className={btnDanger} onClick={() => setStatus(m.id, "disabled")}>
                        Désactiver
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
