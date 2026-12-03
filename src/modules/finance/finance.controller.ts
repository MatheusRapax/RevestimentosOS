import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
  Request,
  Query,
} from '@nestjs/common';
import { FinanceService } from './finance.service';
import {
  CreateServiceInvoiceDto,
  GenerateInvoiceDto,
  UpdateInvoiceStatusDto,
} from './dto/finance.dto';
import { JwtAuthGuard } from '../../core/auth/guards/jwt.guard';
import { TenantGuard } from '../../core/tenant/guards/tenant.guard';
import { PermissionsGuard } from '../../core/rbac/guards/permissions.guard';
import { Permissions } from '../../core/rbac/decorators/permissions.decorator';
import { PERMISSIONS } from '../../core/rbac/permissions';

import { ModuleGuard } from '../../core/auth/guards/module.guard';
import { RequireModules } from '../../core/auth/decorators/module.decorator';

@Controller('finance')
@UseGuards(JwtAuthGuard, TenantGuard, PermissionsGuard, ModuleGuard)
@RequireModules('FINANCE')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  /**
   * GET /finance/patients/:patientId/account
   * Get patient account with transactions
   */
  @Get('dashboard')
  @Permissions(PERMISSIONS.FINANCE_READ)
  async getDashboardStats(
    @Request() req: any,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    const now = new Date();
    const m = month ? parseInt(month) : now.getMonth() + 1;
    const y = year ? parseInt(year) : now.getFullYear();
    return this.financeService.getDashboardStats(req.clinicId, m, y);
  }

  /**
   * GET /finance/patients/:patientId/account
   * Get patient account with transactions
   */
  @Get('patients/:patientId/account')
  @Permissions(PERMISSIONS.FINANCE_READ)
  getPatientAccount(
    @Request() req: any,
    @Param('patientId') patientId: string,
  ) {
    return this.financeService.getPatientAccount(req.clinicId, patientId);
  }

  /**
   * GET /finance/customers/:customerId/account
   * Conta-corrente de um cliente de venda (B2B). Espelha a rota de paciente.
   */
  @Get('customers/:customerId/account')
  @Permissions(PERMISSIONS.FINANCE_READ)
  getCustomerAccount(
    @Request() req: any,
    @Param('customerId') customerId: string,
  ) {
    return this.financeService.getCustomerAccount(req.clinicId, customerId);
  }

  /**
   * POST /finance/patients/:patientId/charge
   * Create a charge for patient
   */
  @Post('patients/:patientId/charge')
  @Permissions(PERMISSIONS.FINANCE_CHARGE)
  createCharge(
    @Request() req: any,
    @Param('patientId') patientId: string,
    @Body() body: { amountCents: number; description: string },
  ) {
    return this.financeService.createCharge(
      req.clinicId,
      patientId,
      body.amountCents,
      body.description,
      undefined,
      req.user?.id,
    );
  }

  /**
   * POST /finance/patients/:patientId/payment
   * Register a payment from patient
   */
  @Post('patients/:patientId/payment')
  @Permissions(PERMISSIONS.FINANCE_PAYMENT)
  createPayment(
    @Request() req: any,
    @Param('patientId') patientId: string,
    @Body() body: { amountCents: number; description: string },
  ) {
    return this.financeService.createPayment(
      req.clinicId,
      patientId,
      body.amountCents,
      body.description,
      req.user?.id,
    );
  }

  /**
   * GET /finance/encounters/:encounterId/total
   * Calculate encounter total
   */
  @Get('encounters/:encounterId/total')
  @Permissions(PERMISSIONS.FINANCE_READ)
  calculateEncounterTotal(@Param('encounterId') encounterId: string) {
    return this.financeService.calculateEncounterTotal(encounterId);
  }

  /**
   * POST /finance/encounters/:encounterId/charge
   * Charge encounter to patient account
   */
  @Post('encounters/:encounterId/charge')
  @Permissions(PERMISSIONS.FINANCE_CHARGE)
  chargeEncounter(
    @Request() req: any,
    @Param('encounterId') encounterId: string,
  ) {
    return this.financeService.chargeEncounter(
      req.clinicId,
      encounterId,
      req.user?.id,
    );
  }

  /**
   * POST /finance/patients/:patientId/register-payment
   * Register a payment with method (PIX, CARD, etc)
   */
  @Post('patients/:patientId/register-payment')
  @Permissions(PERMISSIONS.FINANCE_PAYMENT)
  registerPayment(
    @Request() req: any,
    @Param('patientId') patientId: string,
    @Body()
    body: {
      amountCents: number;
      method: string;
      description?: string;
      installments?: number;
    },
  ) {
    return this.financeService.registerPayment(
      req.clinicId,
      patientId,
      body.amountCents,
      body.method,
      body.description,
      body.installments || 1,
      req.user?.id,
    );
  }

  /**
   * GET /finance/patients/:patientId/payments
   * List payments for a patient
   */
  @Get('patients/:patientId/payments')
  @Permissions(PERMISSIONS.FINANCE_READ)
  listPayments(@Request() req: any, @Param('patientId') patientId: string) {
    return this.financeService.listPayments(req.clinicId, patientId);
  }

  // =====================================================
  // FINANCIAL REPORTS
  // =====================================================

  @Get('reports/revenue')
  @Permissions(PERMISSIONS.FINANCE_READ)
  async getRevenueReport(
    @Request() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.getRevenueReport(
      req.clinicId,
      startDate,
      endDate,
    );
  }

  @Get('reports/inventory-valuation')
  @Permissions(PERMISSIONS.FINANCE_READ)
  async getInventoryValuation(@Request() req: any) {
    return this.financeService.getInventoryValuation(req.clinicId);
  }

  // =====================================================
  // SERVICE INVOICES (NFS-E)
  // =====================================================

  @Get('service-invoices')
  @Permissions(PERMISSIONS.FINANCE_READ)
  async getServiceInvoices(
    @Request() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.financeService.listServiceInvoices(
      req.clinicId,
      startDate,
      endDate,
    );
  }

  @Post('service-invoices')
  @Permissions(PERMISSIONS.FINANCE_PAYMENT)
  async createServiceInvoice(
    @Request() req: any,
    @Body() data: CreateServiceInvoiceDto,
  ) {
    return this.financeService.createServiceInvoice(req.clinicId, data);
  }

  // =====================================================
  // BOLETOS / INVOICES (ERP Revestimentos)
  // =====================================================

  @Post('invoices')
  @Permissions(PERMISSIONS.FINANCE_CHARGE)
  async generateInvoice(@Request() req: any, @Body() body: GenerateInvoiceDto) {
    return this.financeService.generateInvoice(
      req.clinicId,
      body.orderId,
      body.dueDate,
      body.parcelas,
    );
  }

  @Get('orders/:orderId/invoices')
  @Permissions(PERMISSIONS.FINANCE_READ)
  async listInvoices(@Request() req: any, @Param('orderId') orderId: string) {
    return this.financeService.listInvoices(req.clinicId, orderId);
  }

  @Patch('invoices/:id/status')
  @Permissions(PERMISSIONS.FINANCE_PAYMENT)
  async updateStatus(
    @Request() req: any,
    @Param('id') id: string,
    @Body() body: UpdateInvoiceStatusDto,
  ) {
    return this.financeService.updateInvoiceStatus(
      req.clinicId,
      id,
      body.status,
    );
  }
}
