import { Controller, Get, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../../core/auth/guards/jwt.guard';
import { TenantGuard } from '../../../core/tenant/guards/tenant.guard';
import { PrismaService } from '../../../core/prisma/prisma.service';

/**
 * Markup global da loja, para o formulário de produto calcular a prévia do preço com a mesma regra do
 * catálogo (produto → marca → categoria → global). Só leitura; quem edita é Administração › Catálogo.
 */
@Controller('catalogue/markup-padrao')
@UseGuards(JwtAuthGuard, TenantGuard)
export class MarkupController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async markupPadrao(@Request() req: any) {
    const clinic = await this.prisma.clinic.findUnique({
      where: { id: req.clinicId },
      select: { globalMarkup: true },
    });
    return { globalMarkup: clinic?.globalMarkup || 40 };
  }
}
