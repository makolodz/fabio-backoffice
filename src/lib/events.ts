import { EventEmitter } from "node:events";

export type MachineStateEvent = {
  type: "machine_state";
  machineId: string;
  state: "free" | "running" | "fault" | "unknown";
  powerW: number | null;
  plugOn: boolean | null;
  simulated: boolean;
  at: string;
};

// Suivi d'un ordre envoyé au terminal (prise marche/arrêt).
export type CommandChangedEvent = {
  type: "command_changed";
  commandId: string;
  machineId: string | null;
  status: string;
};

export type ReservationChangedEvent = {
  type: "reservation_changed";
  machineId: string;
};

export type AlertCreatedEvent = {
  type: "alert_created";
  alertId: string;
  sensorId: string;
  value: number;
  at: string;
};

// Une règle dictée s'est déclenchée : envoyé seulement au membre propriétaire de la règle.
export type RuleNotificationEvent = {
  type: "notification";
  memberId: string;
  notificationId: string;
  ruleId: string;
  body: string;
  at: string;
};

export type FabioEvent =
  | MachineStateEvent
  | ReservationChangedEvent
  | AlertCreatedEvent
  | RuleNotificationEvent
  | CommandChangedEvent;

// Bus en mémoire : suffisant pour un seul processus Next (un seul serveur).
// Si le back-office passe sur plusieurs instances, remplacer par LISTEN/NOTIFY.
const globalForBus = globalThis as unknown as { fabioBus?: EventEmitter };
const bus = (globalForBus.fabioBus ??= new EventEmitter().setMaxListeners(0));

export function publish(event: FabioEvent) {
  bus.emit("event", event);
}

export function subscribe(listener: (event: FabioEvent) => void) {
  bus.on("event", listener);
  return () => bus.off("event", listener);
}
