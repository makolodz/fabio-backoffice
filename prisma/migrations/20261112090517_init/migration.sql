-- CreateEnum
CREATE TYPE "Role" AS ENUM ('maker', 'fabmanager');

-- CreateEnum
CREATE TYPE "MemberStatus" AS ENUM ('pending', 'active', 'disabled');

-- CreateEnum
CREATE TYPE "MachineKind" AS ENUM ('printer3d', 'laser', 'cnc', 'autre');

-- CreateEnum
CREATE TYPE "MachineStateValue" AS ENUM ('free', 'running', 'fault', 'unknown');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('confirmed', 'cancelled');

-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM ('queued', 'printing', 'finished', 'failed', 'cancelled');

-- CreateEnum
CREATE TYPE "SensorKind" AS ENUM ('power', 'pm', 'voc', 'temperature', 'presence');

-- CreateEnum
CREATE TYPE "RelayAction" AS ENUM ('on', 'off');

-- CreateEnum
CREATE TYPE "RuleStatus" AS ENUM ('draft', 'active', 'disabled');

-- CreateTable
CREATE TABLE "member" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'maker',
    "status" "MemberStatus" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "machine" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "MachineKind" NOT NULL,
    "remote_start_allowed" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "machine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "machine_state" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "state" "MachineStateValue" NOT NULL,
    "power_w" DECIMAL(10,2),
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "machine_state_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservation" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ NOT NULL,
    "ends_at" TIMESTAMPTZ NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'confirmed',

    CONSTRAINT "reservation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_job" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "reservation_id" UUID,
    "status" "PrintJobStatus" NOT NULL DEFAULT 'queued',
    "progress_pct" DECIMAL(5,2),
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "started_at" TIMESTAMPTZ,
    "ended_at" TIMESTAMPTZ,

    CONSTRAINT "print_job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sensor" (
    "id" UUID NOT NULL,
    "machine_id" UUID,
    "kind" "SensorKind" NOT NULL,
    "mqtt_topic" TEXT NOT NULL,

    CONSTRAINT "sensor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measurement" (
    "id" BIGSERIAL NOT NULL,
    "sensor_id" UUID NOT NULL,
    "value" DECIMAL(12,3) NOT NULL,
    "unit" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "measurement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert_threshold" (
    "id" UUID NOT NULL,
    "sensor_id" UUID NOT NULL,
    "comparator" TEXT NOT NULL,
    "limit_value" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "alert_threshold_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "alert" (
    "id" UUID NOT NULL,
    "threshold_id" UUID NOT NULL,
    "value" DECIMAL(12,3) NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "acknowledged_at" TIMESTAMPTZ,

    CONSTRAINT "alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relay_event" (
    "id" UUID NOT NULL,
    "machine_id" UUID NOT NULL,
    "action" "RelayAction" NOT NULL,
    "reason" TEXT NOT NULL,
    "at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "relay_event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dictated_rule" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "source_phrase" TEXT NOT NULL,
    "rule" JSONB NOT NULL,
    "status" "RuleStatus" NOT NULL DEFAULT 'draft',

    CONSTRAINT "dictated_rule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification" (
    "id" UUID NOT NULL,
    "member_id" UUID NOT NULL,
    "rule_id" UUID,
    "body" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stock_item" (
    "id" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "quantity" DECIMAL(12,3) NOT NULL,
    "alert_below" DECIMAL(12,3),
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "stock_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_call" (
    "id" UUID NOT NULL,
    "member_id" UUID,
    "kind" TEXT NOT NULL,
    "input" TEXT NOT NULL,
    "output" TEXT,
    "error" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_call_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evening_summary" (
    "id" UUID NOT NULL,
    "day" DATE NOT NULL,
    "body" TEXT NOT NULL,
    "generated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "evening_summary_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "member_email_key" ON "member"("email");

-- CreateIndex
CREATE INDEX "machine_state_machine_id_at_idx" ON "machine_state"("machine_id", "at" DESC);

-- CreateIndex
CREATE INDEX "reservation_machine_id_starts_at_idx" ON "reservation"("machine_id", "starts_at");

-- CreateIndex
CREATE UNIQUE INDEX "print_job_reservation_id_key" ON "print_job"("reservation_id");

-- CreateIndex
CREATE UNIQUE INDEX "sensor_mqtt_topic_key" ON "sensor"("mqtt_topic");

-- CreateIndex
CREATE INDEX "measurement_sensor_id_at_idx" ON "measurement"("sensor_id", "at" DESC);

-- CreateIndex
CREATE INDEX "alert_at_idx" ON "alert"("at" DESC);

-- AddForeignKey
ALTER TABLE "machine_state" ADD CONSTRAINT "machine_state_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "print_job" ADD CONSTRAINT "print_job_reservation_id_fkey" FOREIGN KEY ("reservation_id") REFERENCES "reservation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sensor" ADD CONSTRAINT "sensor_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measurement" ADD CONSTRAINT "measurement_sensor_id_fkey" FOREIGN KEY ("sensor_id") REFERENCES "sensor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert_threshold" ADD CONSTRAINT "alert_threshold_sensor_id_fkey" FOREIGN KEY ("sensor_id") REFERENCES "sensor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "alert" ADD CONSTRAINT "alert_threshold_id_fkey" FOREIGN KEY ("threshold_id") REFERENCES "alert_threshold"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "relay_event" ADD CONSTRAINT "relay_event_machine_id_fkey" FOREIGN KEY ("machine_id") REFERENCES "machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dictated_rule" ADD CONSTRAINT "dictated_rule_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification" ADD CONSTRAINT "notification_rule_id_fkey" FOREIGN KEY ("rule_id") REFERENCES "dictated_rule"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_call" ADD CONSTRAINT "ai_call_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Contraintes non exprimables en Prisma.

-- Sécurité : le démarrage à distance est interdit pour tout autre type que l'imprimante 3D.
ALTER TABLE "machine" ADD CONSTRAINT "machine_remote_start_only_printer3d"
  CHECK ("remote_start_allowed" = false OR "kind" = 'printer3d');

-- Réservation : fin après début, et pas de chevauchement sur une même machine
-- (les réservations annulées ne comptent pas).
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_ends_after_starts"
  CHECK ("ends_at" > "starts_at");
ALTER TABLE "reservation" ADD CONSTRAINT "reservation_no_overlap"
  EXCLUDE USING gist (
    "machine_id" WITH =,
    tstzrange("starts_at", "ends_at") WITH &&
  ) WHERE ("status" = 'confirmed');

-- Seuils : comparateur limité à gt / lt.
ALTER TABLE "alert_threshold" ADD CONSTRAINT "alert_threshold_comparator"
  CHECK ("comparator" IN ('gt', 'lt'));
