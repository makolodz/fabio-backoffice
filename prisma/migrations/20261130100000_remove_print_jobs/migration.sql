-- Retrait du lancement d'impression à distance et de la CNC (changement de périmètre).
-- Le back-office ne commande plus aucune machine : plus de demandes d'impression ni de garde-fou R4.

-- Les règles dictées « fin d'impression » n'ont plus de déclencheur : on les désactive.
UPDATE "dictated_rule" SET "status" = 'disabled'
  WHERE "rule" -> 'trigger' ->> 'type' = 'print_finished';

-- Garde-fou R4 (colonne + contrainte) et table des demandes d'impression.
ALTER TABLE "machine" DROP CONSTRAINT "machine_remote_start_only_printer3d";
ALTER TABLE "machine" DROP COLUMN "remote_start_allowed";
DROP TABLE "print_job";
DROP TYPE "PrintJobStatus";

-- Type de machine « cnc » : les machines existantes passent en « autre ».
UPDATE "machine" SET "kind" = 'autre' WHERE "kind" = 'cnc';
ALTER TYPE "MachineKind" RENAME TO "MachineKind_old";
CREATE TYPE "MachineKind" AS ENUM ('printer3d', 'laser', 'autre');
ALTER TABLE "machine" ALTER COLUMN "kind" TYPE "MachineKind" USING ("kind"::text::"MachineKind");
DROP TYPE "MachineKind_old";
