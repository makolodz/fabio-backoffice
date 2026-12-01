-- Machines identiques regroupées par modèle (réservation d'une unité libre du groupe).
ALTER TABLE "machine" ADD COLUMN "model" TEXT;
CREATE INDEX "machine_model_idx" ON "machine" ("model");

-- Inventaire des matières premières : catégorie et unité de chaque article.
ALTER TABLE "stock_item" ADD COLUMN "category" TEXT;
ALTER TABLE "stock_item" ADD COLUMN "unit" TEXT;
