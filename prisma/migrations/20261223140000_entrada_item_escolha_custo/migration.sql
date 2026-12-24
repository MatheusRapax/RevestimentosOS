-- Escolha de custo na entrada (aditivo, sem alterar dados existentes)
ALTER TABLE "StockEntryItem" ADD COLUMN "costDecision" TEXT;
ALTER TABLE "StockEntryItem" ADD COLUMN "previousCostCents" INTEGER;
