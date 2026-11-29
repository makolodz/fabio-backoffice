"use client";

import { useState } from "react";
import { api, useApi, useEventStream } from "@/lib/client/api";
import { btn, btnDanger, ErrorText, formatDate, input, PageTitle } from "@/components/ui";

type Machine = { id: string; name: string };
type Reservation = {
  id: string;
  machineId: string;
  startsAt: string;
  endsAt: string;
  memberName: string | null;
};

export default function ReservationsPage() {
  const [machineId, setMachineId] = useState("");
  const [day, setDay] = useState("");
  const params = new URLSearchParams();
  if (machineId) params.set("machineId", machineId);
  if (day) params.set("day", day);
  const query = params.toString();

  const machines = useApi<Machine[]>("/machines");
  const { data, error, reload } = useApi<Reservation[]>(`/reservations${query ? `?${query}` : ""}`);
  const [actionError, setActionError] = useState("");

  useEventStream((e) => {
    if (e.type === "reservation_changed") void reload();
  });

  async function cancel(r: Reservation) {
    if (!confirm(`Annuler la réservation de ${r.memberName ?? "ce membre"} ?`)) return;
    setActionError("");
    try {
      await api(`/reservations/${r.id}`, { method: "DELETE" });
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : "Erreur");
    }
  }

  const nameOf = (id: string) => machines.data?.find((m) => m.id === id)?.name ?? "—";

  return (
    <>
      <PageTitle title="Réservations">
        <div className="flex flex-wrap gap-2">
          <select className={input} value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            <option value="">Toutes les machines</option>
            {machines.data?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <input type="date" className={input} value={day} onChange={(e) => setDay(e.target.value)} />
          {day && (
            <button className={btn} onClick={() => setDay("")}>
              À venir
            </button>
          )}
        </div>
      </PageTitle>
      <ErrorText>{error || actionError}</ErrorText>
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
            {data?.map((r) => (
              <tr key={r.id} className="border-b border-foreground/10">
                <td className="py-2 pr-4">{nameOf(r.machineId)}</td>
                <td className="pr-4">{r.memberName}</td>
                <td className="pr-4">{formatDate(r.startsAt)}</td>
                <td className="pr-4">{formatDate(r.endsAt)}</td>
                <td className="text-right">
                  <button className={btnDanger} onClick={() => cancel(r)}>
                    Annuler
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {data?.length === 0 && <p className="mt-4 text-foreground/60">Aucune réservation.</p>}
      </div>
    </>
  );
}
