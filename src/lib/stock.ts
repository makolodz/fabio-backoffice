export function serializeStockItem(i: {
  id: string;
  label: string;
  quantity: unknown;
  alertBelow: unknown;
  updatedAt: Date;
}) {
  const quantity = Number(i.quantity);
  const alertBelow = i.alertBelow === null ? null : Number(i.alertBelow);
  return {
    id: i.id,
    label: i.label,
    quantity,
    alertBelow,
    // Stock bas : sous le seuil d'alerte de l'article (S2).
    low: alertBelow !== null && quantity < alertBelow,
    updatedAt: i.updatedAt,
  };
}
