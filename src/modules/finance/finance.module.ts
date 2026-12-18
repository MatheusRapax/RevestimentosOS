import { Module } from '@nestjs/common';
import { FinanceService } from './finance.service';
import { FinanceController } from './finance.controller';
import { TaxasPagamentoController } from './taxas-pagamento.controller';
import { TaxasPagamentoService } from './taxas-pagamento.service';
import { PrismaModule } from '../../core/prisma/prisma.module';
import { AuditModule } from '../../core/audit/audit.module';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [FinanceController, TaxasPagamentoController],
  providers: [FinanceService, TaxasPagamentoService],
  exports: [FinanceService, TaxasPagamentoService],
})
export class FinanceModule {}
