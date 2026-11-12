-- Une seule impression active (en attente ou en cours) par machine.
CREATE UNIQUE INDEX "print_job_one_active_per_machine"
  ON "print_job" ("machine_id")
  WHERE "status" IN ('queued', 'printing');
