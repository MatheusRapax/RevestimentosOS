-- Código do usuário na loja (ex.: código do vendedor na NF-e)
ALTER TABLE "ClinicUser" ADD COLUMN     "codigo" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "ClinicUser_clinicId_codigo_key" ON "ClinicUser"("clinicId", "codigo");
