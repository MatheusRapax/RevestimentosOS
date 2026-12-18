import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMethod, Prisma } from '@prisma/client';
import { PrismaService } from '../../core/prisma/prisma.service';
import {
  calcularPagamento,
  parcelasDaTaxa,
  TaxaDaLoja,
  ValoresDoPagamento,
} from './taxas-pagamento';
import { TaxaPagamentoDto } from './dto/taxa-pagamento.dto';

type PrismaLike = Prisma.TransactionClient | PrismaService;

/** Taxas da maquininha da loja (por forma de pagamento e número de parcelas). */
@Injectable()
export class TaxasPagamentoService {
  constructor(private prisma: PrismaService) {}

  listar(clinicId: string) {
    return this.prisma.taxaPagamento.findMany({
      where: { clinicId },
      orderBy: [{ metodo: 'asc' }, { parcelas: 'asc' }],
    });
  }

  async criar(clinicId: string, dto: TaxaPagamentoDto) {
    const dados = this.dados(dto);
    try {
      return await this.prisma.taxaPagamento.create({
        data: { clinicId, ...dados },
      });
    } catch (e: any) {
      if (e?.code === 'P2002') {
        throw new ConflictException(
          'Já existe uma taxa para essa forma de pagamento e esse número de parcelas. Edite a que existe.',
        );
      }
      throw e;
    }
  }

  async editar(clinicId: string, id: string, dto: TaxaPagamentoDto) {
    await this.daLoja(clinicId, id);
    const dados = this.dados(dto);
    try {
      return await this.prisma.taxaPagamento.update({
        where: { id },
        data: dados,
      });
    } catch (e: any) {
      if (e?.code === 'P2002') {
        throw new ConflictException(
          'Já existe uma taxa para essa forma de pagamento e esse número de parcelas.',
        );
      }
      throw e;
    }
  }

  async remover(clinicId: string, id: string) {
    await this.daLoja(clinicId, id);
    await this.prisma.taxaPagamento.delete({ where: { id } });
    return { removido: true };
  }

  /** Taxa ativa da loja para a forma e o número de parcelas (débito, PIX etc. sempre na de 1 parcela). */
  async taxaPara(
    clinicId: string,
    metodo: string,
    parcelas?: number | null,
    db: PrismaLike = this.prisma,
  ): Promise<TaxaDaLoja | null> {
    const t = await db.taxaPagamento.findFirst({
      where: {
        clinicId,
        metodo: metodo as PaymentMethod,
        parcelas: parcelasDaTaxa(metodo, parcelas),
        ativo: true,
      },
    });
    return t
      ? {
          percentual: t.percentual,
          tarifaFixaCents: t.tarifaFixaCents,
          repassar: t.repassar,
        }
      : null;
  }

  /** Valores de cada pagamento (base → cobrado, taxa, acréscimo, líquido) e os totais. */
  async simular(
    clinicId: string,
    pagamentos: { metodo: string; parcelas?: number; valorCents: number }[],
    db: PrismaLike = this.prisma,
  ): Promise<{
    pagamentos: (ValoresDoPagamento & { metodo: string; parcelas: number })[];
    totais: {
      baseCents: number;
      cobradoCents: number;
      taxaCents: number;
      acrescimoCents: number;
      liquidoCents: number;
    };
  }> {
    const lista: (ValoresDoPagamento & { metodo: string; parcelas: number })[] =
      [];
    for (const p of pagamentos) {
      const parcelas = Math.max(1, p.parcelas || 1);
      const taxa = await this.taxaPara(clinicId, p.metodo, parcelas, db);
      lista.push({
        metodo: p.metodo,
        parcelas,
        ...calcularPagamento(p.valorCents, taxa),
      });
    }
    const soma = (k: keyof ValoresDoPagamento) =>
      lista.reduce((s, p) => s + (p[k] as number), 0);
    return {
      pagamentos: lista,
      totais: {
        baseCents: soma('baseCents'),
        cobradoCents: soma('cobradoCents'),
        taxaCents: soma('taxaCents'),
        acrescimoCents: soma('acrescimoCents'),
        liquidoCents: soma('liquidoCents'),
      },
    };
  }

  private async daLoja(clinicId: string, id: string) {
    const t = await this.prisma.taxaPagamento.findFirst({
      where: { id, clinicId },
    });
    if (!t) throw new NotFoundException('Taxa não encontrada nesta loja.');
    return t;
  }

  private dados(dto: TaxaPagamentoDto) {
    const parcelas = parcelasDaTaxa(dto.metodo, dto.parcelas);
    if (dto.parcelas && dto.parcelas > 1 && parcelas === 1) {
      throw new BadRequestException(
        'Só o cartão de crédito tem taxa por número de parcelas.',
      );
    }
    if (dto.repassar && dto.percentual >= 100) {
      throw new BadRequestException(
        'Uma taxa de 100% ou mais não pode ser repassada ao cliente.',
      );
    }
    return {
      metodo: dto.metodo,
      parcelas,
      percentual: dto.percentual,
      tarifaFixaCents: dto.tarifaFixaCents ?? 0,
      repassar: dto.repassar,
      ativo: dto.ativo ?? true,
      observacao: dto.observacao?.trim() || null,
    };
  }
}
