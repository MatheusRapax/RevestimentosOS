-- A22: a série do perfil era informativa (padrão 1, nunca enviada). Passa a ser opcional e só vai ao serviço
-- quando alguém a definir; os valores antigos não foram escolhidos e são limpos para não sobrescrever a do serviço.
ALTER TABLE "FiscalProfile" ALTER COLUMN "serieNfe" DROP NOT NULL,
ALTER COLUMN "serieNfe" DROP DEFAULT;
UPDATE "FiscalProfile" SET "serieNfe" = NULL;

-- A23: contatos da loja
ALTER TABLE "FiscalProfile" ADD COLUMN     "email" TEXT,
ADD COLUMN     "telefone" TEXT;

-- A23: entrega e volumes do pedido
ALTER TABLE "Order" ADD COLUMN     "entregaEndereco" JSONB,
ADD COLUMN     "pesoBrutoKg" DOUBLE PRECISION,
ADD COLUMN     "pesoLiquidoKg" DOUBLE PRECISION,
ADD COLUMN     "volumesEspecie" TEXT,
ADD COLUMN     "volumesMarca" TEXT,
ADD COLUMN     "volumesQuantidade" INTEGER;
