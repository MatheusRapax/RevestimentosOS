import { IsIn, IsInt, Max, Min } from 'class-validator';

/** A22: "Próximo número da NF-e" de uma série, num ambiente (PUT /tenants/{id}/numeracao no serviço). */
export class DefinirNumeracaoDto {
  @IsIn(['homologacao', 'producao'], {
    message: 'Ambiente: homologacao ou producao.',
  })
  environment!: 'homologacao' | 'producao';

  @IsInt({ message: 'Série da NF-e deve ser um número inteiro.' })
  @Min(0, { message: 'Série da NF-e deve estar entre 0 e 889.' })
  @Max(889, { message: 'Série da NF-e deve estar entre 0 e 889.' })
  serie!: number;

  @IsInt({ message: 'Próximo número deve ser um número inteiro.' })
  @Min(1, { message: 'Próximo número deve estar entre 1 e 999999999.' })
  @Max(999999999, {
    message: 'Próximo número deve estar entre 1 e 999999999.',
  })
  proximoNumero!: number;
}
