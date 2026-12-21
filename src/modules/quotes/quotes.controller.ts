import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Query,
  UseGuards,
  Request,
  Res,
} from '@nestjs/common';
import { Response } from 'express';
import { QuotesService } from './quotes.service';
import { QuotePdfService } from './pdf/quote-pdf.service';
import { nomeDoPdfDoOrcamento } from './pdf/nome-do-pdf';
import { CreateQuoteDto, CreateQuoteItemDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { TrocarClienteDto } from './dto/trocar-cliente.dto';
import { UpdateQuoteItemDto } from './dto/update-quote-item.dto';
import { JwtAuthGuard } from '../../core/auth/guards/jwt.guard';
import { TenantGuard } from '../../core/tenant/guards/tenant.guard';
import { PermissionsGuard } from '../../core/rbac/guards/permissions.guard';
import { Permissions } from '../../core/rbac/decorators/permissions.decorator';
import { PERMISSIONS } from '../../core/rbac/permissions';
import {
  SalesOwnerGuard,
  SalesScopeService,
} from '../../core/rbac/sales-scope';
import { QuoteStatus } from '@prisma/client';

const DonoDoOrcamento = SalesOwnerGuard('quote');

@Controller('quotes')
@UseGuards(JwtAuthGuard, TenantGuard, PermissionsGuard, DonoDoOrcamento)
export class QuotesController {
  constructor(
    private readonly quotesService: QuotesService,
    private readonly quotePdfService: QuotePdfService,
    private readonly escopoDeVendas: SalesScopeService,
  ) {}

  @Get(':id/pdf')
  @Permissions(PERMISSIONS.QUOTE_READ)
  async generatePdf(
    @Request() req: any,
    @Param('id') id: string,
    @Query('templateId') templateId: string,
    @Res() res: Response,
  ) {
    const quote = await this.quotesService.findOne(id, req.clinicId);
    const buffer = await this.quotePdfService.generatePdf(
      quote as any,
      templateId,
    );

    const { nome, ascii } = nomeDoPdfDoOrcamento(
      quote.number,
      (quote as any).customer?.name,
    );
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(nome)}`,
      'Content-Length': buffer.length,
    });

    res.end(buffer);
  }

  @Post()
  @Permissions(PERMISSIONS.QUOTE_CREATE)
  create(@Request() req: any, @Body() createQuoteDto: CreateQuoteDto) {
    return this.quotesService.create(req.clinicId, req.user.id, createQuoteDto);
  }

  @Get()
  @Permissions(PERMISSIONS.QUOTE_READ)
  async findAll(@Request() req: any, @Query('status') status?: QuoteStatus) {
    const escopo = await this.escopoDeVendas.daRequisicao(req);
    return this.quotesService.findAll(req.clinicId, status, escopo);
  }

  @Get(':id/availability')
  @Permissions(PERMISSIONS.QUOTE_READ)
  checkAvailability(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.checkAvailability(id, req.clinicId);
  }

  @Get(':id')
  @Permissions(PERMISSIONS.QUOTE_READ)
  findOne(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.findOne(id, req.clinicId);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  update(
    @Request() req: any,
    @Param('id') id: string,
    @Body() updateQuoteDto: UpdateQuoteDto,
  ) {
    return this.quotesService.update(id, req.clinicId, updateQuoteDto);
  }

  @Post(':id/refresh-prices')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  refreshPrices(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.refreshPrices(id, req.clinicId);
  }

  @Post(':id/send')
  @Permissions(PERMISSIONS.QUOTE_SEND)
  sendQuote(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.sendQuote(id, req.clinicId, req.user.id);
  }

  @Post(':id/approve')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  approveQuote(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.approveQuote(id, req.clinicId, req.user.id);
  }

  // Associa o orçamento a um cliente já cadastrado (quando o cliente do orçamento está incompleto ou duplicado)
  @Patch(':id/cliente')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  trocarCliente(
    @Request() req: any,
    @Param('id') id: string,
    @Body() dto: TrocarClienteDto,
  ) {
    return this.quotesService.trocarCliente(
      id,
      req.clinicId,
      req.user.id,
      dto.customerId,
    );
  }

  @Post(':id/convert')
  @Permissions(PERMISSIONS.QUOTE_CONVERT)
  convertToOrder(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.convertToOrder(id, req.clinicId, req.user.id);
  }

  @Post(':id/reserve')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  reserveStock(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.reserveStock(id, req.clinicId);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.QUOTE_DELETE)
  remove(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.deleteQuote(id, req.clinicId);
  }

  @Post(':id/reject')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  rejectQuote(
    @Request() req: any,
    @Param('id') id: string,
    @Body('reason') reason: string,
  ) {
    return this.quotesService.rejectQuote(
      id,
      req.clinicId,
      req.user.id,
      reason,
    );
  }

  @Post(':id/reopen')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  reopenQuote(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.reopenQuote(id, req.clinicId, req.user.id);
  }

  // ========== ITEM MANAGEMENT ENDPOINTS ==========

  @Post(':id/items')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  addItem(
    @Request() req: any,
    @Param('id') id: string,
    @Body() createItemDto: CreateQuoteItemDto, // Reusing existing DTO
  ) {
    return this.quotesService.addItem(id, req.clinicId, createItemDto);
  }

  @Patch(':id/items/:itemId')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  updateItem(
    @Request() req: any,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() updateItemDto: UpdateQuoteItemDto,
  ) {
    return this.quotesService.updateItem(
      id,
      itemId,
      req.clinicId,
      updateItemDto,
    );
  }

  @Delete(':id/items/:itemId')
  @Permissions(PERMISSIONS.QUOTE_UPDATE)
  removeItem(
    @Request() req: any,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ) {
    return this.quotesService.removeItem(id, itemId, req.clinicId);
  }

  @Post(':id/duplicate')
  @Permissions(PERMISSIONS.QUOTE_CREATE)
  duplicateQuote(@Request() req: any, @Param('id') id: string) {
    return this.quotesService.duplicateQuote(id, req.clinicId, req.user.id);
  }
}
