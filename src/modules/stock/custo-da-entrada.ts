/**
 * Regras de custo e de dados fiscais da entrada de mercadoria (nota de compra).
 *
 * Convenção do item da entrada: `quantity` é em CAIXAS (ou unidades) e `unitCost` é o custo POR M² quando o
 * produto é vendido por área (tem `boxCoverage`), senão é o custo da caixa/unidade. É o que o confirmEntry
 * usa para atualizar o custo do produto (Product.costCents, sempre o custo da caixa).
 */

/** Custo total do item (R$): caixas × m²/caixa × custo do m², ou quantidade × custo unitário. */
export function custoTotalDoItem(
  quantidade: number,
  custoUnitario: number | null | undefined,
  cobertura: number | null | undefined,
): number | null {
  if (custoUnitario == null) return null;
  const total =
    cobertura && cobertura > 0
      ? quantidade * cobertura * custoUnitario
      : quantidade * custoUnitario;
  return Math.round(total * 100) / 100;
}

/** Custo da caixa em centavos a partir do custo do item (por m² em produto de área). */
export function custoDaCaixaCents(
  custoUnitario: number,
  cobertura: number | null | undefined,
): number {
  return cobertura && cobertura > 0
    ? Math.round(custoUnitario * cobertura * 100)
    : Math.round(custoUnitario * 100);
}

export interface FiscalDoProduto {
  ncm?: string | null;
  cest?: string | null;
  origin?: number | null;
}

/**
 * Dados fiscais da nota que vão para o cadastro do produto. Campo vazio no produto é preenchido sempre; com
 * `substituir`, o da nota substitui o que já estava. Valores inválidos da nota são ignorados.
 */
export function fiscalParaOProduto(
  produto: FiscalDoProduto,
  daNota: FiscalDoProduto,
  substituir: boolean,
): FiscalDoProduto {
  const r: FiscalDoProduto = {};
  const ncm = (daNota.ncm ?? '').replace(/\D/g, '');
  const cest = (daNota.cest ?? '').replace(/\D/g, '');
  const origem = daNota.origin;
  if (ncm.length === 8 && (substituir || !produto.ncm) && produto.ncm !== ncm)
    r.ncm = ncm;
  if (
    cest.length === 7 &&
    (substituir || !produto.cest) &&
    produto.cest !== cest
  )
    r.cest = cest;
  if (
    origem != null &&
    Number.isInteger(origem) &&
    origem >= 0 &&
    origem <= 8 &&
    (substituir || produto.origin == null) &&
    produto.origin !== origem
  )
    r.origin = origem;
  return r;
}
