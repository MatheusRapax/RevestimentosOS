import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** Endereço de entrega diferente do cadastro do cliente (A23, `entrega` da NF-e). */
export class EnderecoEntregaDto {
  @IsString()
  @MaxLength(60, { message: 'Logradouro da entrega: até 60 caracteres.' })
  logradouro!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  numero?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60, { message: 'Complemento da entrega: até 60 caracteres.' })
  complemento?: string;

  @IsString()
  @MaxLength(60)
  bairro!: string;

  @IsString()
  @MaxLength(60)
  municipio!: string;

  @Matches(/^\d{7}$/, {
    message: 'Código IBGE do município da entrega: 7 dígitos.',
  })
  codigoMunicipio!: string;

  @Matches(/^[A-Za-z]{2}$/, { message: 'UF da entrega: 2 letras.' })
  uf!: string;

  @Matches(/^\d{5}-?\d{3}$/, { message: 'CEP da entrega: 8 dígitos.' })
  cep!: string;

  /** Recebedor: só quando a entrega é para outra pessoa. */
  @IsOptional()
  @Matches(/^(\d{11}|\d{14}|[\d./-]{14,18})?$/, {
    message: 'Documento do recebedor: CPF (11) ou CNPJ (14 dígitos).',
  })
  cnpjCpf?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60, { message: 'Nome do recebedor: até 60 caracteres.' })
  nome?: string;

  @IsOptional()
  @Matches(/^([\d.\-/]{2,20}|ISENTO|isento)?$/, {
    message: 'IE do recebedor: só dígitos ou ISENTO.',
  })
  ie?: string;
}

/** Dados do pedido que vão na NF-e além dos itens (A23): entrega e volumes. Campo ausente não muda; null apaga. */
export class DadosDaNotaDto {
  @IsOptional()
  @ValidateNested()
  @Type(() => EnderecoEntregaDto)
  entregaEndereco?: EnderecoEntregaDto | null;

  @IsOptional()
  @IsInt({ message: 'Quantidade de volumes: número inteiro.' })
  @Min(0)
  @Max(999999)
  volumesQuantidade?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(60, { message: 'Espécie dos volumes: até 60 caracteres.' })
  volumesEspecie?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(60, { message: 'Marca dos volumes: até 60 caracteres.' })
  volumesMarca?: string | null;

  @IsOptional()
  @IsNumber({}, { message: 'Peso bruto: número em kg.' })
  @Min(0)
  pesoBrutoKg?: number | null;

  @IsOptional()
  @IsNumber({}, { message: 'Peso líquido: número em kg.' })
  @Min(0)
  pesoLiquidoKg?: number | null;
}
