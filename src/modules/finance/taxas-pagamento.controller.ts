import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../core/auth/guards/jwt.guard';
import { TenantGuard } from '../../core/tenant/guards/tenant.guard';
import { PermissionsGuard } from '../../core/rbac/guards/permissions.guard';
import { Permissions } from '../../core/rbac/decorators/permissions.decorator';
import { PERMISSIONS } from '../../core/rbac/permissions';
import { TaxasPagamentoService } from './taxas-pagamento.service';
import {
  SimularPagamentosDto,
  TaxaPagamentoDto,
} from './dto/taxa-pagamento.dto';

/**
 * Taxas da maquininha. Ler e simular: qualquer usuário da loja (quem registra o pagamento do pedido precisa
 * ver a taxa). Alterar: permissão de configurações da loja.
 */
@Controller('pagamentos/taxas')
@UseGuards(JwtAuthGuard, TenantGuard, PermissionsGuard)
export class TaxasPagamentoController {
  constructor(private readonly taxas: TaxasPagamentoService) {}

  @Get()
  listar(@Req() req: any) {
    return this.taxas.listar(req.clinicId);
  }

  @Post('simular')
  simular(@Req() req: any, @Body() dto: SimularPagamentosDto) {
    return this.taxas.simular(req.clinicId, dto.pagamentos);
  }

  @Post()
  @Permissions(PERMISSIONS.CLINIC_SETTINGS_MANAGE)
  criar(@Req() req: any, @Body() dto: TaxaPagamentoDto) {
    return this.taxas.criar(req.clinicId, dto);
  }

  @Patch(':id')
  @Permissions(PERMISSIONS.CLINIC_SETTINGS_MANAGE)
  editar(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: TaxaPagamentoDto,
  ) {
    return this.taxas.editar(req.clinicId, id, dto);
  }

  @Delete(':id')
  @Permissions(PERMISSIONS.CLINIC_SETTINGS_MANAGE)
  remover(@Req() req: any, @Param('id') id: string) {
    return this.taxas.remover(req.clinicId, id);
  }
}
