import { Transform } from 'class-transformer';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

/** Código do usuário nesta loja (ex.: código do vendedor que sai na NF-e). Vazio apaga. */
export class DefinirCodigoDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @MaxLength(10, { message: 'O código pode ter até 10 caracteres.' })
  @Matches(/^[A-Z0-9]*$/, {
    message: 'O código só pode ter letras e números, sem espaços.',
  })
  codigo?: string | null;
}
