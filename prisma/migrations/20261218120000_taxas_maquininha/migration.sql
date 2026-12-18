-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "acrescimoPagamentoCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "acrescimoCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "liquidoCents" INTEGER,
ADD COLUMN     "taxaCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "taxaPercentual" DOUBLE PRECISION,
ADD COLUMN     "taxaRepassada" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "TaxaPagamento" (
    "id" TEXT NOT NULL,
    "clinicId" TEXT NOT NULL,
    "metodo" "PaymentMethod" NOT NULL,
    "parcelas" INTEGER NOT NULL DEFAULT 1,
    "percentual" DOUBLE PRECISION NOT NULL,
    "tarifaFixaCents" INTEGER NOT NULL DEFAULT 0,
    "repassar" BOOLEAN NOT NULL DEFAULT false,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "observacao" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TaxaPagamento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TaxaPagamento_clinicId_idx" ON "TaxaPagamento"("clinicId");

-- CreateIndex
CREATE UNIQUE INDEX "TaxaPagamento_clinicId_metodo_parcelas_key" ON "TaxaPagamento"("clinicId", "metodo", "parcelas");

-- AddForeignKey
ALTER TABLE "TaxaPagamento" ADD CONSTRAINT "TaxaPagamento_clinicId_fkey" FOREIGN KEY ("clinicId") REFERENCES "Clinic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

