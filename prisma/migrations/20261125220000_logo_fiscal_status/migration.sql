-- Resultado do envio do logo da loja ao serviço fiscal (A23). O logo em si continua em Clinic.logoUrl ou no modelo de orçamento.
ALTER TABLE "ClinicFiscalConfig" ADD COLUMN     "logoEnviadoEm" TIMESTAMP(3),
ADD COLUMN     "logoErro" TEXT,
ADD COLUMN     "logoHash" TEXT;
