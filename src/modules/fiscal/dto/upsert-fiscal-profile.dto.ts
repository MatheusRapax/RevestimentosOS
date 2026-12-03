import {
  IsOptional,
  IsString,
  IsInt,
  Min,
  Max,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform } from 'class-transformer';

/**
 * Perfil fiscal do emitente (a loja). Todos os campos opcionais no upsert —
 * o pré-flight de emissão é quem exige o conjunto completo.
 */
export class UpsertFiscalProfileDto {
  @IsOptional()
  @Matches(/^\d{14}$/, { message: 'CNPJ deve ter 14 dígitos.' })
  cnpj?: string;

  @IsOptional()
  @IsString()
  ie?: string;

  @IsOptional()
  @IsString()
  im?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  crt?: number;

  @IsOptional()
  @IsString()
  cnae?: string;

  @IsOptional()
  @IsString()
  logradouro?: string;

  @IsOptional()
  @IsString()
  numero?: string;

  @IsOptional()
  @IsString()
  complemento?: string;

  @IsOptional()
  @IsString()
  bairro?: string;

  @IsOptional()
  @Matches(/^\d{7}$/, {
    message: 'Código IBGE do município deve ter 7 dígitos.',
  })
  municipioIbge?: string;

  @IsOptional()
  @IsString()
  municipioNome?: string;

  @IsOptional()
  @Length(2, 2, { message: 'UF deve ter 2 letras.' })
  uf?: string;

  @IsOptional()
  @Matches(/^\d{8}$/, { message: 'CEP deve ter 8 dígitos.' })
  cep?: string;

  /** Série da NF-e da loja (A22): 0 a 889, como a SEFAZ aceita para emissão normal. */
  @IsOptional()
  @IsInt({ message: 'Série da NF-e deve ser um número inteiro.' })
  @Min(0, { message: 'Série da NF-e deve estar entre 0 e 889.' })
  @Max(889, { message: 'Série da NF-e deve estar entre 0 e 889.' })
  serieNfe?: number;

  /** Telefone da loja (A23): 10 ou 11 dígitos (com DDD). Vai no XML do emitente. "" apaga. */
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/\D/g, '') : value,
  )
  @Matches(/^(\d{10,11})?$/, {
    message: 'Telefone da loja: 10 ou 11 dígitos, com DDD.',
  })
  telefone?: string;

  /** E-mail da loja (A23): sai no DANFE. "" apaga. */
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(60, { message: 'E-mail da loja: até 60 caracteres.' })
  @Matches(/^([^\s@]+@[^\s@]+\.[^\s@]+)?$/, {
    message: 'Informe um e-mail válido para a loja.',
  })
  email?: string;

  /** Texto padrão das informações complementares (A22). "" limpa o texto no serviço. */
  @IsOptional()
  @IsString()
  @MaxLength(1000, {
    message:
      'O texto padrão das informações complementares deve ter até 1000 caracteres.',
  })
  informacoesComplementaresPadrao?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  serieNfce?: number;

  @IsOptional()
  @IsString()
  cscId?: string;

  @IsOptional()
  @IsString()
  cscToken?: string;
}
