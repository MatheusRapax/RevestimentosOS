import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { FiscalService } from '../fiscal/services/fiscal.service';
import {
  CreateQuoteTemplateDto,
  UpdateQuoteTemplateDto,
} from './dto/quote-template.dto';

@Injectable()
export class QuoteTemplatesService {
  constructor(
    private prisma: PrismaService,
    private fiscal: FiscalService,
  ) {}

  /**
   * O modelo de orçamento padrão é a reserva do logo, do telefone e do e-mail da loja no serviço fiscal (A23):
   * depois de qualquer mudança, reenvia. Recusa do serviço volta como `avisoFiscal` para a tela.
   */
  private async comAvisoFiscal<T extends object>(
    clinicId: string,
    resultado: T,
  ) {
    const avisoFiscal = await this.fiscal.avisoAoMudarDadosDaLoja(clinicId);
    return avisoFiscal ? { ...resultado, avisoFiscal } : resultado;
  }

  async findAll(clinicId: string) {
    return this.prisma.quoteTemplate.findMany({
      where: { clinicId },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
    });
  }

  async findOne(id: string, clinicId: string) {
    const template = await this.prisma.quoteTemplate.findFirst({
      where: { id, clinicId },
    });

    if (!template) {
      throw new NotFoundException('Template não encontrado');
    }

    return template;
  }

  async findDefault(clinicId: string) {
    return this.prisma.quoteTemplate.findFirst({
      where: { clinicId, isDefault: true },
    });
  }

  async create(clinicId: string, dto: CreateQuoteTemplateDto) {
    // Se for marcado como default, remove o default dos outros
    if (dto.isDefault) {
      await this.prisma.quoteTemplate.updateMany({
        where: { clinicId, isDefault: true },
        data: { isDefault: false },
      });
    }

    // Se é o primeiro template, marca como default
    const count = await this.prisma.quoteTemplate.count({
      where: { clinicId },
    });
    const shouldBeDefault = count === 0 || dto.isDefault;

    const criado = await this.prisma.quoteTemplate.create({
      data: {
        clinicId,
        ...dto,
        isDefault: shouldBeDefault,
      },
    });
    return this.comAvisoFiscal(clinicId, criado);
  }

  async update(id: string, clinicId: string, dto: UpdateQuoteTemplateDto) {
    const existing = await this.findOne(id, clinicId);

    // Se marcar como default, remove o default dos outros
    if (dto.isDefault && !existing.isDefault) {
      await this.prisma.quoteTemplate.updateMany({
        where: { clinicId, isDefault: true, id: { not: id } },
        data: { isDefault: false },
      });
    }

    const atualizado = await this.prisma.quoteTemplate.update({
      where: { id },
      data: dto,
    });
    return this.comAvisoFiscal(clinicId, atualizado);
  }

  async setDefault(id: string, clinicId: string) {
    await this.findOne(id, clinicId);

    // Remove default de todos
    await this.prisma.quoteTemplate.updateMany({
      where: { clinicId, isDefault: true },
      data: { isDefault: false },
    });

    // Marca este como default
    const padrao = await this.prisma.quoteTemplate.update({
      where: { id },
      data: { isDefault: true },
    });
    return this.comAvisoFiscal(clinicId, padrao);
  }

  async remove(id: string, clinicId: string) {
    const template = await this.findOne(id, clinicId);

    await this.prisma.quoteTemplate.delete({ where: { id } });

    // Se era default, marca outro como default
    if (template.isDefault) {
      const next = await this.prisma.quoteTemplate.findFirst({
        where: { clinicId },
        orderBy: { createdAt: 'asc' },
      });
      if (next) {
        await this.prisma.quoteTemplate.update({
          where: { id: next.id },
          data: { isDefault: true },
        });
      }
    }

    return this.comAvisoFiscal(clinicId, { deleted: true });
  }
}
