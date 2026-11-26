import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../../core/prisma/prisma.service';
import {
  EncerrarRegraDto,
  RegraPisCofinsDto,
} from '../dto/regra-pis-cofins.dto';

const pct = (v: number) =>
  `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`;

/** Início do dia em Brasília (UTC-3) para uma data AAAA-MM-DD. */
export const inicioDoDia = (d: string) => new Date(`${d}T00:00:00-03:00`);
/** Último instante do dia em Brasília: a vigência vale o dia inteiro. */
export const fimDoDia = (d: string) => new Date(`${d}T23:59:59.999-03:00`);

/** Dois intervalos de vigência se sobrepõem (fim null = sem fim). */
export function sobrepoe(
  a: { inicio: Date; fim: Date | null },
  b: { inicio: Date; fim: Date | null },
): boolean {
  const fimA = a.fim?.getTime() ?? Infinity;
  const fimB = b.fim?.getTime() ?? Infinity;
  return a.inicio.getTime() <= fimB && b.inicio.getTime() <= fimA;
}

const vigenteEm = (
  r: { vigenciaInicio: Date; vigenciaFim: Date | null },
  agora: Date,
) => r.vigenciaInicio <= agora && (!r.vigenciaFim || r.vigenciaFim >= agora);

/**
 * Regras de PIS/COFINS da loja (tabela RegraPisCofins com clinicId). A regra da loja vigente tem prioridade sobre a
 * regra global do sistema no cálculo da nota (TaxCalculatorService). As regras globais só aparecem para consulta.
 */
@Injectable()
export class RegrasPisCofinsService {
  constructor(private prisma: PrismaService) {}

  async listar(clinicId: string) {
    const agora = new Date();
    const [daLoja, globais] = await Promise.all([
      this.prisma.regraPisCofins.findMany({
        where: { clinicId },
        orderBy: [{ regime: 'asc' }, { vigenciaInicio: 'desc' }],
      }),
      this.prisma.regraPisCofins.findMany({
        where: { clinicId: null },
        orderBy: { regime: 'asc' },
      }),
    ]);
    // o que vale hoje em cada regime: a da loja vigente; sem ela, a global vigente
    const emVigor = [1, 2, 3].map((regime) => {
      const loja = daLoja.find(
        (r) => r.regime === regime && vigenteEm(r, agora),
      );
      const global = globais.find(
        (r) => r.regime === regime && vigenteEm(r, agora),
      );
      const r = loja ?? global;
      return {
        regime,
        origem: loja ? 'loja' : global ? 'sistema' : null,
        regraId: r?.id ?? null,
        cst: r?.cst ?? null,
        aliquotaPis: r?.aliquotaPis ?? null,
        aliquotaCofins: r?.aliquotaCofins ?? null,
      };
    });
    return {
      daLoja: daLoja.map((r) => ({ ...r, vigente: vigenteEm(r, agora) })),
      doSistema: globais.map((r) => ({ ...r, vigente: vigenteEm(r, agora) })),
      emVigor,
    };
  }

  async criar(clinicId: string, dto: RegraPisCofinsDto) {
    const dados = this.dados(dto);
    await this.conferirSobreposicao(
      clinicId,
      dto.regime,
      dados.vigenciaInicio,
      dados.vigenciaFim,
    );
    return this.prisma.regraPisCofins.create({
      data: { clinicId, regime: dto.regime, ...dados },
    });
  }

  async editar(clinicId: string, id: string, dto: RegraPisCofinsDto) {
    await this.daLoja(clinicId, id);
    const dados = this.dados(dto);
    await this.conferirSobreposicao(
      clinicId,
      dto.regime,
      dados.vigenciaInicio,
      dados.vigenciaFim,
      id,
    );
    return this.prisma.regraPisCofins.update({
      where: { id },
      data: { regime: dto.regime, ...dados },
    });
  }

  async encerrar(clinicId: string, id: string, dto: EncerrarRegraDto) {
    const regra = await this.daLoja(clinicId, id);
    const fim = dto.vigenciaFim ? fimDoDia(dto.vigenciaFim) : new Date();
    if (fim < regra.vigenciaInicio) {
      throw new BadRequestException(
        'O fim da vigência não pode ser antes do início da regra.',
      );
    }
    return this.prisma.regraPisCofins.update({
      where: { id },
      data: { vigenciaFim: fim },
    });
  }

  private async daLoja(clinicId: string, id: string) {
    const regra = await this.prisma.regraPisCofins.findFirst({
      where: { id, clinicId },
    });
    if (!regra) {
      throw new NotFoundException(
        'Regra não encontrada nesta loja (as regras do sistema não podem ser alteradas aqui).',
      );
    }
    return regra;
  }

  private dados(dto: RegraPisCofinsDto) {
    const vigenciaInicio = dto.vigenciaInicio
      ? inicioDoDia(dto.vigenciaInicio)
      : new Date();
    const vigenciaFim = dto.vigenciaFim ? fimDoDia(dto.vigenciaFim) : null;
    if (vigenciaFim && vigenciaFim < vigenciaInicio) {
      throw new BadRequestException(
        'O fim da vigência não pode ser antes do início.',
      );
    }
    const observacao = dto.observacao?.trim() || null;
    return {
      cst: dto.cst,
      aliquotaPis: dto.aliquotaPis,
      aliquotaCofins: dto.aliquotaCofins,
      vigenciaInicio,
      vigenciaFim,
      observacao,
    };
  }

  /** Duas regras da loja vigentes ao mesmo tempo no mesmo regime deixariam em dúvida qual vale: recusa. */
  private async conferirSobreposicao(
    clinicId: string,
    regime: number,
    inicio: Date,
    fim: Date | null,
    ignorarId?: string,
  ) {
    const outras = await this.prisma.regraPisCofins.findMany({
      where: {
        clinicId,
        regime,
        ...(ignorarId ? { NOT: { id: ignorarId } } : {}),
      },
    });
    const conflito = outras.find((r) =>
      sobrepoe(
        { inicio, fim },
        { inicio: r.vigenciaInicio, fim: r.vigenciaFim },
      ),
    );
    if (conflito) {
      throw new ConflictException(
        `Já existe uma regra da loja para este regime vigente no mesmo período (CST ${conflito.cst}, PIS ${pct(conflito.aliquotaPis)}, COFINS ${pct(conflito.aliquotaCofins)}). Encerre a vigência dela antes ou ajuste as datas.`,
      );
    }
  }
}
