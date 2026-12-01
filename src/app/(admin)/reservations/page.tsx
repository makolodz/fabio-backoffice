"use client";

import { useState } from "react";
import { api, useApi, useEventStream } from "@/lib/client/api";
import { btn, btnDanger, btnPrimary, Card, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Machine = { id: string; name: string };
type Member = { id: string; displayName: string; status: string };
type Reservation = {
  id: string;
  machineId: string;
  startsAt: string;
  endsAt: string;
  memberName: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
/** Date locale « AAAA-MM-JJ » et heure « HH:MM » pour les champs du formulaire. */
const toDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const toTime = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
/** Champs locaux -> ISO avec le décalage du navigateur (heure de Paris pour le fabmanager). */
const toIso = (date: FormDataEntryValue | null, time: FormDataEntryValue | null) => new Date(`${date}T${time}`).toISOString();

export default function ReservationsPage() {
  const [machineId, setMachineId] = useState("");
  const [day, setDay] = useState("");
  const params = new URLSearchParams();
  if (machineId) params.set("machineId", machineId);
  if (day) params.set("day", day);
  const query = params.toString();

  const machines = useApi<Machine[]>("/machines");
  const members = useApi<Member[]>("/members");
  const { data, error, reload } = useApi<Reservation[]>(`/reservations${query ? `?${query}` : ""}`);
  const [actionError, setActionError] = useState("");
  const [editing, setEditing] = useState<string | null>(null);

  useEventStream((e) => {
    if (e.type === "reservation_changed") void reload();
  });

  async function run(fn: () => Promise<unknown>) {
    setActionError("");
    try {
      await fn();
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    await run(async () => {
      await api("/reservations", {
        method: "POST",
        json: {
          machineId: f.get("machineId"),
          memberId: f.get("memberId") || undefined,
          startsAt: toIso(f.get("date"), f.get("start")),
          endsAt: toIso(f.get("date"), f.get("end")),
        },
      });
      form.reset();
    });
  }

  const nameOf = (id: string) => machines.data?.find((m) => m.id === id)?.name ?? "—";
  const activeMembers = members.data?.filter((m) => m.status === "active") ?? [];

  return (
    <>
      <PageTitle title="Réservations">
        <div className="flex flex-wrap gap-2">
          <select className={input} value={machineId} onChange={(e) => setMachineId(e.target.value)} aria-label="Filtrer par machine">
            <option value="">Toutes les machines</option>
            {machines.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <input type="date" className={input} value={day} onChange={(e) => setDay(e.target.value)} aria-label="Filtrer par jour" />
          {day && (
            <button className={btn} onClick={() => setDay("")}>
              À venir
            </button>
          )}
        </div>
      </PageTitle>
      <ErrorText>{error || actionError}</ErrorText>

      <Card className="mb-6">
        <h2 className="mb-2 font-black">Réserver pour un membre</h2>
        <form onSubmit={create} className="flex flex-wrap items-center gap-2">
          <select name="machineId" required className={`${input} w-56`} aria-label="Machine">
            {machines.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <select name="memberId" className={`${input} w-48`} aria-label="Membre">
            <option value="">Moi</option>
            {activeMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.displayName}
              </option>
            ))}
          </select>
          <input name="date" type="date" required className={input} aria-label="Jour" />
          <input name="start" type="time" required defaultValue="10:00" className={input} aria-label="Début" />
          <span className="text-sm">→</span>
          <input name="end" type="time" required defaultValue="11:00" className={input} aria-label="Fin" />
          <button className={btnPrimary}>Réserver</button>
        </form>
      </Card>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-foreground/15 text-foreground/60">
            <tr>
              <th className="py-2 pr-4">Machine</th>
              <th className="pr-4">Membre</th>
              <th className="pr-4">Début</th>
              <th className="pr-4">Fin</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.map((r) =>
              editing === r.id ? (
                <tr key={r.id} className="border-b border-foreground/10 bg-cream">
                  <td colSpan={5} className="py-3">
                    <form
                      className="flex flex-wrap items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        void run(async () => {
                          await api(`/reservations/${r.id}`, {
                            method: "PATCH",
                            json: {
                              machineId: f.get("machineId"),
                              startsAt: toIso(f.get("date"), f.get("start")),
                              endsAt: toIso(f.get("date"), f.get("end")),
                            },
                          });
                          setEditing(null);
                        });
                      }}
                    >
                      <span className="font-bold">{r.memberName}</span>
                      <select name="machineId" defaultValue={r.machineId} className={`${input} w-56`} aria-label="Machine">
                        {machines.data?.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                      <input name="date" type="date" required defaultValue={toDate(r.startsAt)} className={input} aria-label="Jour" />
                      <input name="start" type="time" required defaultValue={toTime(r.startsAt)} className={input} aria-label="Début" />
                      <span className="text-sm">→</span>
                      <input name="end" type="time" required defaultValue={toTime(r.endsAt)} className={input} aria-label="Fin" />
                      <button className={btnPrimary}>Enregistrer</button>
                      <button type="button" className={btn} onClick={() => setEditing(null)}>
                        Annuler
                      </button>
                    </form>
                  </td>
                </tr>
              ) : (
                <tr key={r.id} className="border-b border-foreground/10">
                  <td className="py-2 pr-4">{nameOf(r.machineId)}</td>
                  <td className="pr-4">{r.memberName}</td>
                  <td className="pr-4">{formatDate(r.startsAt)}</td>
                  <td className="pr-4">{formatDate(r.endsAt)}</td>
                  <td className="space-x-2 whitespace-nowrap py-2 text-right">
                    <button className={btn} onClick={() => setEditing(r.id)}>
                      Déplacer
                    </button>
                    <button
                      className={btnDanger}
                      onClick={() => {
                        if (!confirm(`Annuler la réservation de ${r.memberName ?? "ce membre"} ?`)) return;
                        void run(() => api(`/reservations/${r.id}`, { method: "DELETE" }));
                      }}
                    >
                      Annuler
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
        {data?.length === 0 && <p className="mt-4 text-foreground/60">Aucune réservation.</p>}
      </div>
    </>
  );
}
