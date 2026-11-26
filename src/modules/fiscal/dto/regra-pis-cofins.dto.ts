import { Type } from 'class-transformer';
import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { CST_PIS_COFINS_SUPORTADOS } from '../services/cst-suportados';

const DATA = /^\d{4}-\d{2}-\d{2}$/;

/** Regra de PIS/COFINS da loja (dado do contador; nada fixo no código). */
export class RegraPisCofinsDto {
  /** CRT do emitente: 1 = Simples Nacional, 2 = Simples (excesso de sublimite), 3 = Regime Normal. */
  @Type(() => Number)
  @IsIn([1, 2, 3], {
    message:
      'Regime: 1 (Simples), 2 (Simples, excesso de sublimite) ou 3 (Normal).',
  })
  regime!: number;

  @IsIn(CST_PIS_COFINS_SUPORTADOS, {
    message: `CST de PIS/COFINS aceitos pelo serviço fiscal: ${CST_PIS_COFINS_SUPORTADOS.join(', ')}.`,
  })
  cst!: string;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 4 },
    { message: 'Alíquota de PIS: número (até 4 casas).' },
  )
  @Min(0, { message: 'Alíquota de PIS entre 0 e 100.' })
  @Max(100, { message: 'Alíquota de PIS entre 0 e 100.' })
  aliquotaPis!: number;

  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 4 },
    { message: 'Alíquota de COFINS: número (até 4 casas).' },
  )
  @Min(0, { message: 'Alíquota de COFINS entre 0 e 100.' })
  @Max(100, { message: 'Alíquota de COFINS entre 0 e 100.' })
  aliquotaCofins!: number;

  /** Início da vigência (AAAA-MM-DD). Sem data: hoje. */
  @IsOptional()
  @Matches(DATA, { message: 'Início da vigência: data no formato AAAA-MM-DD.' })
  vigenciaInicio?: string;

  /** Fim da vigência (AAAA-MM-DD, inclusive). Sem data: vale até ser encerrada. */
  @IsOptional()
  @Matches(DATA, { message: 'Fim da vigência: data no formato AAAA-MM-DD.' })
  vigenciaFim?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: 'Observação: até 500 caracteres.' })
  observacao?: string | null;
}

export class EncerrarRegraDto {
  /** Último dia em que a regra vale (AAAA-MM-DD). Sem data: encerra agora. */
  @IsOptional()
  @Matches(DATA, { message: 'Fim da vigência: data no formato AAAA-MM-DD.' })
  vigenciaFim?: string;
}
