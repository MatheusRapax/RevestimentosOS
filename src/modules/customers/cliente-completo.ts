import { BadRequestException } from '@nestjs/common';

/** Dados do cliente que um orçamento precisa ter para ser aprovado e virar pedido (base da nota e da entrega). */
export interface ClienteParaConferir {
  id?: string;
  name?: string | null;
  document?: string | null;
  zipCode?: string | null;
  address?: string | null;
  addressNumber?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
}

export interface FaltaDoCliente {
  /** Campo do cadastro (mesmo nome do formulário de clientes). */
  campo:
    | 'document'
    | 'zipCode'
    | 'address'
    | 'addressNumber'
    | 'neighborhood'
    | 'city'
    | 'state';
  rotulo: string;
}

const UFS = new Set(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
    ' ',
  ),
);

const texto = (v?: string | null) => (v ?? '').trim();
const digitos = (v?: string | null) => (v ?? '').replace(/\D/g, '');

/**
 * O que falta no cadastro do cliente. O número aceita "S/N" e também o formato antigo "Rua X, 123" no endereço
 * (o mesmo que a nota usa quando o campo número está vazio).
 */
export function faltasDoCliente(
  c: ClienteParaConferir | null | undefined,
): FaltaDoCliente[] {
  if (!c) return [{ campo: 'document', rotulo: 'Cliente' }];
  const faltas: FaltaDoCliente[] = [];
  const doc = digitos(c.document);
  if (doc.length !== 11 && doc.length !== 14)
    faltas.push({ campo: 'document', rotulo: 'CPF/CNPJ' });
  if (digitos(c.zipCode).length !== 8)
    faltas.push({ campo: 'zipCode', rotulo: 'CEP' });
  const [rua, numeroNoEndereco] = texto(c.address)
    .split(',')
    .map((s) => s.trim());
  if (!rua) faltas.push({ campo: 'address', rotulo: 'Endereço (rua)' });
  if (!texto(c.addressNumber) && !numeroNoEndereco)
    faltas.push({ campo: 'addressNumber', rotulo: 'Número (ou S/N)' });
  if (!texto(c.neighborhood))
    faltas.push({ campo: 'neighborhood', rotulo: 'Bairro' });
  if (!texto(c.city)) faltas.push({ campo: 'city', rotulo: 'Cidade' });
  if (!UFS.has(texto(c.state).toUpperCase()))
    faltas.push({ campo: 'state', rotulo: 'Estado (UF)' });
  return faltas;
}

/** Recusa a ação (400, code CLIENTE_INCOMPLETO) se o cadastro do cliente estiver incompleto. */
export function exigirClienteCompleto(
  c: ClienteParaConferir | null | undefined,
  acao: string,
) {
  const faltas = faltasDoCliente(c);
  if (faltas.length === 0) return;
  throw new BadRequestException({
    statusCode: 400,
    code: 'CLIENTE_INCOMPLETO',
    message: `Para ${acao}, complete o cadastro do cliente${c?.name ? ` ${c.name}` : ''} ou associe o orçamento a um cliente já cadastrado. Falta: ${faltas.map((f) => f.rotulo).join(', ')}.`,
    customerId: c?.id ?? null,
    customerName: c?.name ?? null,
    faltas,
  });
}
