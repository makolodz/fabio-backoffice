// Crée les capteurs et seuils de démonstration, avec les topics Zigbee2MQTT que l'émulateur
// (et le vrai Raspberry Pi, si on nomme les appareils pareil) utilise. Relançable sans doublons.
//
//   pnpm tsx scripts/seed-sensors.ts
//
// Seuils : valeurs de départ À VALIDER avec le fabmanager et à mesurer sur le vrai matériel.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const printer = await prisma.machine.findFirst({ where: { kind: "printer3d" } });
  const laser = await prisma.machine.findFirst({ where: { kind: "laser" } });
  if (!printer || !laser) throw new Error("Machines absentes : lancer d'abord `pnpm prisma db seed`");

  const sensors = [
    { topic: "zigbee2mqtt/prise-imprimante", kind: "power", machineId: printer.id },
    { topic: "zigbee2mqtt/prise-laser", kind: "power", machineId: laser.id },
    { topic: "zigbee2mqtt/presence-atelier", kind: "presence", machineId: null },
    { topic: "zigbee2mqtt/air-laser", kind: "pm", machineId: laser.id },
    { topic: "zigbee2mqtt/temp-imprimante", kind: "temperature", machineId: printer.id },
  ] as const;
  const thresholds: Record<string, { comparator: "gt" | "lt"; limit: number }> = {
    "zigbee2mqtt/presence-atelier": { comparator: "lt", limit: 1 }, // R1 : personne dans l'atelier
    "zigbee2mqtt/air-laser": { comparator: "gt", limit: 35 }, // PM2.5 en µg/m³ (à valider)
    "zigbee2mqtt/temp-imprimante": { comparator: "gt", limit: 60 }, // R3 : °C (à valider)
  };

  for (const s of sensors) {
    const sensor = await prisma.sensor.upsert({
      where: { mqttTopic: s.topic },
      update: {},
      create: { mqttTopic: s.topic, kind: s.kind, machineId: s.machineId },
    });
    const t = thresholds[s.topic];
    if (t && !(await prisma.alertThreshold.findFirst({ where: { sensorId: sensor.id } }))) {
      await prisma.alertThreshold.create({
        data: { sensorId: sensor.id, comparator: t.comparator, limitValue: t.limit },
      });
    }
    console.log("capteur", s.kind, s.topic);
  }
}

main().finally(() => prisma.$disconnect());
