// Mesma regra de src/modules/finance/taxas-pagamento.ts (backend), para a tela mostrar a taxa antes de gravar.
// Quem grava os valores é o backend, com a taxa vigente na hora do pagamento.

export interface TaxaMaquininha {
    metodo: string;
    parcelas: number;
    percentual: number;
    tarifaFixaCents: number;
    repassar: boolean;
    ativo: boolean;
}

export interface ValoresPagamento {
    cobradoCents: number;
    taxaCents: number;
    acrescimoCents: number;
    liquidoCents: number;
    taxa: TaxaMaquininha | null;
}

export const parcelasDaTaxa = (metodo: string, parcelas?: number) => (metodo === 'CREDIT_CARD' ? Math.max(1, parcelas || 1) : 1);

export function taxaDoPagamento(taxas: TaxaMaquininha[], metodo: string, parcelas?: number): TaxaMaquininha | null {
    const n = parcelasDaTaxa(metodo, parcelas);
    return taxas.find((t) => t.ativo && t.metodo === metodo && t.parcelas === n) ?? null;
}

export function calcularPagamento(baseCents: number, taxa: { percentual: number; tarifaFixaCents: number; repassar: boolean } | null): Omit<ValoresPagamento, 'taxa'> {
    const fixa = taxa?.tarifaFixaCents || 0;
    if (!taxa || (!taxa.percentual && !fixa)) {
        return { cobradoCents: baseCents, taxaCents: 0, acrescimoCents: 0, liquidoCents: baseCents };
    }
    const taxaSobre = (c: number) => Math.round((c * taxa.percentual) / 100) + fixa;
    if (!taxa.repassar || taxa.percentual >= 100) {
        const t = Math.min(baseCents, taxaSobre(baseCents));
        return { cobradoCents: baseCents, taxaCents: t, acrescimoCents: 0, liquidoCents: baseCents - t };
    }
    let cobrado = Math.floor((baseCents + fixa) / (1 - taxa.percentual / 100));
    while (cobrado - taxaSobre(cobrado) < baseCents) cobrado++;
    const t = taxaSobre(cobrado);
    return { cobradoCents: cobrado, taxaCents: t, acrescimoCents: cobrado - baseCents, liquidoCents: cobrado - t };
}

export function valoresDoPagamento(taxas: TaxaMaquininha[], metodo: string, parcelas: number, baseCents: number): ValoresPagamento {
    const taxa = taxaDoPagamento(taxas, metodo, parcelas);
    return { ...calcularPagamento(baseCents, taxa), taxa };
}
