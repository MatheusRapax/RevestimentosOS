import {
  IsString,
  IsInt,
  IsPositive,
  IsOptional,
  IsDateString,
  IsIn,
  IsUUID,
  IsArray,
  ArrayMaxSize,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateServiceInvoiceDto {
  // Só o valor é obrigatório — os demais campos têm default no service
  // (não endurecer além do comportamento anterior).
  @IsInt()
  @IsPositive()
  amountCents: number;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsDateString()
  dueDate?: string;

  @IsOptional()
  @IsString()
  invoiceNumber?: string;

  @IsOptional()
  @IsString()
  providerDocument?: string;

  @IsOptional()
  @IsString()
  providerName?: string;

  @IsOptional()
  @IsDateString()
  issueDate?: string;

  @IsOptional()
  @IsString()
  documentUrl?: string;

  @IsOptional()
  @IsString()
  status?: string;
}

/** Uma parcela do boleto (venda a prazo): vira duplicata na NF-e (A23). */
export class ParcelaBoletoDto {
  @IsDateString({}, { message: 'Vencimento da parcela: data inválida.' })
  dueDate: string;

  @IsInt({ message: 'Valor da parcela em centavos (número inteiro).' })
  @Min(1, { message: 'Valor da parcela deve ser maior que zero.' })
  amountCents: number;
}

export class GenerateInvoiceDto {
  @IsUUID()
  orderId: string;

  /** Boleto único no valor do pedido (comportamento antigo). Ignorado quando há `parcelas`. */
  @IsOptional()
  @IsDateString()
  dueDate?: string;

  /** Venda a prazo em parcelas: soma = total do pedido, vencimentos em ordem e a partir de hoje. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(24, { message: 'No máximo 24 parcelas.' })
  @ValidateNested({ each: true })
  @Type(() => ParcelaBoletoDto)
  parcelas?: ParcelaBoletoDto[];
}

export class UpdateInvoiceStatusDto {
  @IsIn(['PAID', 'CANCELLED'])
  status: 'PAID' | 'CANCELLED';
}
