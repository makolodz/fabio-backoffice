export function serializePrintJob(j: {
  id: string;
  machineId: string;
  memberId: string;
  reservationId: string | null;
  status: string;
  progressPct: unknown;
  simulated: boolean;
  startedAt: Date | null;
  endedAt: Date | null;
}) {
  return {
    id: j.id,
    machineId: j.machineId,
    memberId: j.memberId,
    reservationId: j.reservationId,
    status: j.status,
    progressPct: j.progressPct === null ? null : Number(j.progressPct),
    // Honnêteté : une progression simulée est signalée comme telle à l'écran.
    simulated: j.simulated,
    startedAt: j.startedAt,
    endedAt: j.endedAt,
  };
}
