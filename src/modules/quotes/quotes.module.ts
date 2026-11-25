import { Module } from '@nestjs/common';
import { QuotesService } from './quotes.service';
import { QuotesController } from './quotes.controller';
import { QuotePdfService } from './pdf/quote-pdf.service';
import { QuoteTemplatesService } from './quote-templates.service';
import { QuoteTemplatesController } from './quote-templates.controller';
import { StockModule } from '../stock/stock.module';
import { StockReservationsModule } from '../stock-reservations/stock-reservations.module';
import { FiscalModule } from '../fiscal/fiscal.module';

@Module({
  imports: [StockModule, StockReservationsModule, FiscalModule],
  controllers: [QuoteTemplatesController, QuotesController],
  providers: [QuotesService, QuotePdfService, QuoteTemplatesService],
  exports: [QuotesService, QuoteTemplatesService],
})
export class QuotesModule {}
