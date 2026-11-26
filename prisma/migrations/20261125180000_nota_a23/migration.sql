-- A22/A23: a série do perfil só vai ao serviço fiscal quando alguém a define (o padrão 1 nunca foi escolhido e
-- sobrescreveria a série que a loja usa no serviço). Só aditivo: nenhuma linha existente é alterada.
ALTER TABLE "FiscalProfile" ADD COLUMN     "serieNfeDefinida" BOOLEAN NOT NULL DEFAULT false;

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
