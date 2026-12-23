// Custo do item da entrada de mercadoria (sem imports, testado com `node --test`).
//
// O servidor guarda o custo do item POR M² quando o produto é vendido por área (tem m²/caixa) e por
// caixa/unidade nos demais. Na tela, o custo digitado vale para a mesma unidade da quantidade (m², caixa ou
// unidade) — igual ao XML, em que vUnCom é o valor de uma uCom.

export type UnidadeDaEntrada = 'M2' | 'CX' | 'UN';

/** Custo que vai para o servidor: por m² em produto de área, senão o próprio custo informado. */
export function custoParaOServidor(
    custoInformado: number | undefined,
    unidade: UnidadeDaEntrada,
    cobertura: number | null | undefined,
): number | undefined {
    if (custoInformado == null || Number.isNaN(custoInformado)) return undefined;
    if (cobertura && cobertura > 0 && unidade === 'CX') return custoInformado / cobertura;
    return custoInformado;
}

/** Unidade do XML (uCom) para a unidade da tela. */
export function unidadeDoXml(uCom: string | undefined): UnidadeDaEntrada {
    const u = (uCom ?? '').trim().toUpperCase();
    if (['M2', 'M²', 'MT2', 'M 2'].includes(u)) return 'M2';
    if (['UN', 'UND', 'UNID', 'PC', 'PÇ', 'PCS', 'PÇS', 'PEÇA', 'PECA'].includes(u)) return 'UN';
    return 'CX';
}
