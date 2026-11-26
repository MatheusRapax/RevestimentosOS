import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../../core/auth/guards/jwt.guard';
import { TenantGuard } from '../../../core/tenant/guards/tenant.guard';
import { PermissionsGuard } from '../../../core/rbac/guards/permissions.guard';
import { Permissions } from '../../../core/rbac/decorators/permissions.decorator';
import { PERMISSIONS } from '../../../core/rbac/permissions';
import { RegrasPisCofinsService } from '../services/regras-pis-cofins.service';
import {
  EncerrarRegraDto,
  RegraPisCofinsDto,
} from '../dto/regra-pis-cofins.dto';

/** Regras de PIS/COFINS da loja (Configuração Fiscal). Os valores vêm do contador; nada fixo no código. */
@Controller('fiscal/regras-pis-cofins')
@UseGuards(JwtAuthGuard, TenantGuard, PermissionsGuard)
@Permissions(PERMISSIONS.FISCAL_CONFIG)
export class RegrasPisCofinsController {
  constructor(private readonly regras: RegrasPisCofinsService) {}

  @Get()
  listar(@Req() req: any) {
    return this.regras.listar(req.clinicId);
  }

  @Post()
  criar(@Req() req: any, @Body() dto: RegraPisCofinsDto) {
    return this.regras.criar(req.clinicId, dto);
  }

  @Patch(':id')
  editar(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: RegraPisCofinsDto,
  ) {
    return this.regras.editar(req.clinicId, id, dto);
  }

  @Post(':id/encerrar')
  encerrar(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: EncerrarRegraDto,
  ) {
    return this.regras.encerrar(req.clinicId, id, dto);
  }
}
