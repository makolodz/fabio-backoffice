-- Retour d'état de la prise.
ALTER TABLE "machine_state" ADD COLUMN "plug_on" BOOLEAN;

-- Ordres pour le terminal (prise marche/arrêt, appairage).
CREATE TABLE "command" (
    "id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "machine_id" UUID,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "result" TEXT,
    "requested_by" UUID,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "done_at" TIMESTAMPTZ,
    CONSTRAINT "command_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "command_status_created_at_idx" ON "command"("status", "created_at");

-- Réglages (fermeture planifiée, battement du terminal).
CREATE TABLE "app_setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "app_setting_pkey" PRIMARY KEY ("key")
);

-- Jetons Expo Push.
CREATE TABLE "push_token" (
    "token" TEXT NOT NULL,
    "member_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "push_token_pkey" PRIMARY KEY ("token")
);
CREATE INDEX "push_token_member_id_idx" ON "push_token"("member_id");
