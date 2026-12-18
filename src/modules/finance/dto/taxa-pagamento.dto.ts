import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaymentMethod } from '@prisma/client';

/** Taxa da maquininha da loja para uma forma de pagamento e um número de parcelas. */
export class TaxaPagamentoDto {
  @IsEnum(PaymentMethod, { message: 'Forma de pagamento inválida.' })
  metodo!: PaymentMethod;

  /** Só o cartão de crédito tem taxa por parcelas (1 a 24); nas demais formas vale 1. */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Parcelas: número inteiro.' })
  @Min(1, { message: 'Parcelas: de 1 a 24.' })
  @Max(24, { message: 'Parcelas: de 1 a 24.' })
  parcelas?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 4 }, { message: 'Taxa: número (até 4 casas).' })
  @Min(0, { message: 'Taxa entre 0% e 100%.' })
  @Max(100, { message: 'Taxa entre 0% e 100%.' })
  percentual!: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'Tarifa fixa em centavos (número inteiro).' })
  @Min(0, { message: 'Tarifa fixa não pode ser negativa.' })
  tarifaFixaCents?: number;

  /** true: o cliente paga o acréscimo; false: a loja absorve a taxa. */
  @IsBoolean({ message: 'Informe se a taxa é repassada ao cliente.' })
  repassar!: boolean;

  @IsOptional()
  @IsBoolean()
  ativo?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200, { message: 'Observação: até 200 caracteres.' })
  observacao?: string | null;
}

export class PagamentoSimuladoDto {
  @IsEnum(PaymentMethod, { message: 'Forma de pagamento inválida.' })
  metodo!: PaymentMethod;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(24)
  parcelas?: number;

  /** Parte do valor do pedido que esse pagamento quita, em centavos. */
  @Type(() => Number)
  @IsInt({ message: 'Valor em centavos (número inteiro).' })
  @Min(1, { message: 'Valor deve ser maior que zero.' })
  valorCents!: number;
}

export class SimularPagamentosDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PagamentoSimuladoDto)
  pagamentos!: PagamentoSimuladoDto[];
}
