import { IsUUID } from 'class-validator';

export class TrocarClienteDto {
  @IsUUID('4', { message: 'Escolha um cliente válido.' })
  customerId: string;
}
