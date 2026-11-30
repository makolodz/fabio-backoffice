import { EventEmitter } from "node:events";

export type MachineStateEvent = {
  type: "machine_state";
  machineId: string;
  state: "free" | "running" | "fault" | "unknown";
  powerW: number | null;
  simulated: boolean;
  at: string;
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

export type FabioEvent =
  | MachineStateEvent
  | ReservationChangedEvent
  | AlertCreatedEvent;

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
