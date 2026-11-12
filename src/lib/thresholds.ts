export function serializeThreshold(t: {
  id: string;
  sensorId: string;
  comparator: string;
  limitValue: unknown;
}) {
  return {
    id: t.id,
    sensorId: t.sensorId,
    comparator: t.comparator,
    limitValue: Number(t.limitValue),
  };
}
