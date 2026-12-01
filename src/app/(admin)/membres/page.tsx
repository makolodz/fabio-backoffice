"use client";

import { useState } from "react";
import { api, useApi } from "@/lib/client/api";
import { Badge, btn, btnDanger, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Member = {
  id: string;
  email: string;
  displayName: string;
  role: "maker" | "fabmanager";
  status: "pending" | "active" | "disabled";
  createdAt: string;
};
type Me = { id: string };

const STATUS = {
  pending: ["En attente", "yellow"],
  active: ["Actif", "green"],
  disabled: ["Désactivé", "gray"],
} as const;

export default function MembresPage() {
  const { data, error, reload } = useApi<Member[]>("/members");
  const me = useApi<Me>("/me");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>, ok = "") {
    setActionError("");
    setNotice("");
    try {
      await fn();
      await reload();
      if (ok) setNotice(ok);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/members", {
        method: "POST",
        json: { displayName: f.get("displayName"), email: f.get("email"), password: f.get("password"), role: f.get("role") },
      });
      form.reset();
    }, "Compte créé et actif. Transmets le mot de passe au membre.");
  }

  const pending = data?.filter((m) => m.status === "pending").length ?? 0;

  return (
    <>
      <PageTitle title="Membres">
        {pending > 0 && <Badge tone="yellow">{pending} inscription(s) à valider</Badge>}
      </PageTitle>
      <ErrorText>{error || actionError}</ErrorText>
      {notice && <p className="mb-4 rounded-2xl border-[3px] border-ink bg-green px-4 py-2 text-sm font-bold">{notice}</p>}

      <Card className="mb-6">
        <h2 className="mb-2 font-black">Créer un compte</h2>
        <form onSubmit={create} className="flex flex-wrap items-center gap-2">
          <input name="displayName" required placeholder="Nom" className={`${input} w-44`} />
          <input name="email" type="email" required placeholder="E-mail" className={`${input} w-56`} />
          <input
            name="password"
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
            placeholder="Mot de passe (10 car. min.)"
            className={`${input} w-56`}
          />
          <select name="role" defaultValue="maker" className={input} aria-label="Rôle">
            <option value="maker">Maker</option>
            <option value="fabmanager">Fabmanager</option>
          </select>
          <button className={btnPrimary}>Créer</button>
        </form>
      </Card>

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
              const self = m.id === me.data?.id;
              if (editing === m.id) {
                return (
                  <tr key={m.id} className="border-b border-foreground/10 bg-cream">
                    <td colSpan={6} className="py-3">
                      <form
                        className="flex flex-wrap items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          const password = String(f.get("password") ?? "");
                          void run(async () => {
                            await api(`/members/${m.id}`, {
                              method: "PATCH",
                              json: {
                                displayName: f.get("displayName"),
                                email: f.get("email"),
                                ...(self ? {} : { role: f.get("role") }),
                                ...(password ? { password } : {}),
                              },
                            });
                            setEditing(null);
                          }, password ? "Membre modifié, mot de passe réinitialisé (ses sessions sont fermées)." : "Membre modifié.");
                        }}
                      >
                        <input name="displayName" required defaultValue={m.displayName} aria-label="Nom" className={`${input} w-44`} />
                        <input name="email" type="email" required defaultValue={m.email} aria-label="E-mail" className={`${input} w-56`} />
                        <select name="role" defaultValue={m.role} disabled={self} aria-label="Rôle" className={input}>
                          <option value="maker">Maker</option>
                          <option value="fabmanager">Fabmanager</option>
                        </select>
                        <input
                          name="password"
                          type="password"
                          minLength={10}
                          autoComplete="new-password"
                          placeholder="Nouveau mot de passe (optionnel)"
                          className={`${input} w-60`}
                        />
                        <button className={btnPrimary}>Enregistrer</button>
                        <button type="button" className={btn} onClick={() => setEditing(null)}>
                          Annuler
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={m.id} className="border-b border-foreground/10">
                  <td className="py-2 pr-4">
                    {m.displayName} {self && <Badge tone="blue">vous</Badge>}
                  </td>
                  <td className="pr-4">{m.email}</td>
                  <td className="pr-4">{m.role === "fabmanager" ? "Fabmanager" : "Maker"}</td>
                  <td className="pr-4">
                    <Badge tone={tone}>{label}</Badge>
                  </td>
                  <td className="pr-4">{formatDate(m.createdAt)}</td>
                  <td className="space-x-2 whitespace-nowrap py-2 text-right">
                    {!self && m.status !== "active" && (
                      <button className={btnPrimary} onClick={() => run(() => api(`/members/${m.id}`, { method: "PATCH", json: { status: "active" } }))}>
                        {m.status === "pending" ? "Valider" : "Réactiver"}
                      </button>
                    )}
                    {!self && m.status === "active" && (
                      <button className={btn} onClick={() => run(() => api(`/members/${m.id}`, { method: "PATCH", json: { status: "disabled" } }))}>
                        Désactiver
                      </button>
                    )}
                    <button className={btn} onClick={() => setEditing(m.id)}>
                      Modifier
                    </button>
                    {!self && (
                      <button
                        className={btnDanger}
                        onClick={() => {
                          if (!confirm(`Supprimer définitivement ${m.displayName} et ses données (réservations, règles, notifications) ?`)) return;
                          void run(() => api(`/members/${m.id}`, { method: "DELETE" }), "Membre et données supprimés.");
                        }}
                      >
                        Supprimer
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
