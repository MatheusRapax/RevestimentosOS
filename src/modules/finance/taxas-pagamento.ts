// Taxas da maquininha: regra de cálculo, sem Prisma nem HTTP. Os percentuais vêm da tabela TaxaPagamento da loja.

export interface TaxaDaLoja {
  percentual: number;
  tarifaFixaCents: number;
  repassar: boolean;
}

export interface ValoresDoPagamento {
  /** Parte do valor do pedido que este pagamento quita. */
  baseCents: number;
  /** O que o cliente paga (bruto). */
  cobradoCents: number;
  /** O que a operadora da maquininha fica. */
  taxaCents: number;
  /** Repassado ao cliente: cobrado - base. Zero quando a loja absorve. */
  acrescimoCents: number;
  /** O que a loja recebe: cobrado - taxa. */
  liquidoCents: number;
  taxaPercentual: number | null;
  taxaRepassada: boolean;
}

const taxaSobre = (cents: number, t: TaxaDaLoja) =>
  Math.round((cents * t.percentual) / 100) + (t.tarifaFixaCents || 0);

/**
 * Valores de um pagamento com a taxa da loja.
 * - Sem taxa cadastrada: cobrado = líquido = base.
 * - Taxa absorvida: o cliente paga a base; a loja recebe base - taxa.
 * - Taxa repassada: o acréscimo é calculado para a loja receber a base inteira depois da taxa
 *   (cobrado = (base + tarifa fixa) / (1 - percentual), arredondado para cima no centavo).
 */
export function calcularPagamento(
  baseCents: number,
  taxa: TaxaDaLoja | null | undefined,
): ValoresDoPagamento {
  if (!taxa || (!taxa.percentual && !taxa.tarifaFixaCents)) {
    return {
      baseCents,
      cobradoCents: baseCents,
      taxaCents: 0,
      acrescimoCents: 0,
      liquidoCents: baseCents,
      taxaPercentual: taxa ? taxa.percentual : null,
      taxaRepassada: false,
    };
  }
  if (!taxa.repassar) {
    const taxaCents = Math.min(baseCents, taxaSobre(baseCents, taxa));
    return {
      baseCents,
      cobradoCents: baseCents,
      taxaCents,
      acrescimoCents: 0,
      liquidoCents: baseCents - taxaCents,
      taxaPercentual: taxa.percentual,
      taxaRepassada: false,
    };
  }
  if (taxa.percentual >= 100) {
    throw new Error('Taxa de 100% ou mais não pode ser repassada.');
  }
  // menor valor cobrado que deixa a loja com a base inteira depois da taxa
  let cobrado = Math.floor(
    (baseCents + (taxa.tarifaFixaCents || 0)) / (1 - taxa.percentual / 100),
  );
  // o arredondamento da taxa pode deixar a loja um centavo abaixo da base: sobe até fechar
  while (cobrado - taxaSobre(cobrado, taxa) < baseCents) cobrado++;
  const taxaCents = taxaSobre(cobrado, taxa);
  return {
    baseCents,
    cobradoCents: cobrado,
    taxaCents,
    acrescimoCents: cobrado - baseCents,
    liquidoCents: cobrado - taxaCents,
    taxaPercentual: taxa.percentual,
    taxaRepassada: true,
  };
}

/** Métodos em que o número de parcelas importa; nos demais a taxa é sempre a de 1 parcela. */
export const METODOS_PARCELADOS = ['CREDIT_CARD'];

export const parcelasDaTaxa = (metodo: string, parcelas?: number | null) =>
  METODOS_PARCELADOS.includes(metodo) ? Math.max(1, parcelas || 1) : 1;
