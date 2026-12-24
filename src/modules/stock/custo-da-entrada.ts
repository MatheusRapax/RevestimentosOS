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

// ---------------------------------------------------------------------------------------------------------
// Escolha do custo quando o custo da nota diverge do custo cadastrado (aprovação de gestor)
// ---------------------------------------------------------------------------------------------------------

/** O que fazer com o custo do produto: manter o do cadastro, usar o da nota ou a média ponderada. */
export type DecisaoDeCusto = 'SISTEMA' | 'NOTA' | 'MEDIA';
export const DECISOES_DE_CUSTO: DecisaoDeCusto[] = ['SISTEMA', 'NOTA', 'MEDIA'];

/** Diferença acima de 1% entre o custo da nota e o cadastrado exige a escolha do gestor. */
export const TOLERANCIA_DE_CUSTO = 0.01;

export interface ItemParaCusto {
  productId: string;
  quantity: number;
  unitCost: number | null | undefined;
}

export interface ProdutoParaCusto {
  id: string;
  name: string;
  boxCoverage: number | null;
  costCents: number | null;
  priceCents: number | null;
  manualPrice: boolean;
  markup: number | null;
  brandMarkup: number | null;
  categoryMarkup: number | null;
}

export interface PrecoDeVenda {
  /** Preço da caixa que o catálogo mostra com esse custo. */
  cents: number | null;
  /** true quando o preço é calculado pelo custo (sem preço gravado e sem Preço Manual). */
  segueOCusto: boolean;
}

export interface AnaliseDeCusto {
  productId: string;
  nome: string;
  cobertura: number | null;
  saldoAntes: number;
  quantidadeEntrando: number;
  custoAtualCents: number;
  custoNotaCents: number;
  custoMediaCents: number;
  divergente: boolean;
  manualPrice: boolean;
  preco: { atual: PrecoDeVenda; seNota: PrecoDeVenda; seMedia: PrecoDeVenda };
}

/** Média ponderada pelas quantidades: o saldo em estoque com o custo atual + o que entra com o custo da nota. */
export function custoMedioCents(
  saldo: number,
  custoAtualCents: number,
  quantidade: number,
  custoNotaCents: number,
): number {
  if (saldo <= 0 || custoAtualCents <= 0 || saldo + quantidade <= 0)
    return custoNotaCents;
  return Math.round(
    (saldo * custoAtualCents + quantidade * custoNotaCents) /
      (saldo + quantidade),
  );
}

export function custoDivergente(
  custoAtualCents: number,
  custoNotaCents: number,
  tolerancia = TOLERANCIA_DE_CUSTO,
): boolean {
  if (custoAtualCents <= 0 || custoNotaCents <= 0) return false;
  return (
    Math.abs(custoNotaCents - custoAtualCents) / custoAtualCents > tolerancia
  );
}

/** Mesmo cálculo do catálogo: preço gravado vale; sem ele, custo × (1 + markup), markup produto → marca → categoria → loja. */
export function precoDeVendaCents(
  produto: ProdutoParaCusto,
  custoCents: number,
  markupDaLoja: number,
): PrecoDeVenda {
  if (produto.priceCents && produto.priceCents > 0)
    return { cents: produto.priceCents, segueOCusto: false };
  if (produto.manualPrice || !custoCents)
    return { cents: null, segueOCusto: false };
  const markup =
    produto.markup ||
    produto.brandMarkup ||
    produto.categoryMarkup ||
    markupDaLoja;
  return {
    cents: Math.round(custoCents * (1 + markup / 100)),
    segueOCusto: true,
  };
}

/**
 * Para cada produto da entrada: custo atual, custo da nota (da caixa, média dos itens do mesmo produto),
 * a média ponderada e se a diferença passa da tolerância. Itens sem custo não entram na análise.
 */
export function analisarCustosDaEntrada(
  itens: ItemParaCusto[],
  produtos: Map<string, ProdutoParaCusto>,
  saldos: Map<string, number>,
  markupDaLoja: number,
): AnaliseDeCusto[] {
  const porProduto = new Map<string, { qtd: number; valor: number }>();
  for (const item of itens) {
    if (!item.unitCost) continue;
    const produto = produtos.get(item.productId);
    if (!produto) continue;
    const caixa = custoDaCaixaCents(item.unitCost, produto.boxCoverage);
    const acc = porProduto.get(item.productId) ?? { qtd: 0, valor: 0 };
    acc.qtd += item.quantity;
    acc.valor += item.quantity * caixa;
    porProduto.set(item.productId, acc);
  }

  const analises: AnaliseDeCusto[] = [];
  for (const [productId, acc] of porProduto) {
    const produto = produtos.get(productId)!;
    if (acc.qtd <= 0) continue;
    const custoNotaCents = Math.round(acc.valor / acc.qtd);
    const custoAtualCents = produto.costCents ?? 0;
    const saldoAntes = Math.max(0, saldos.get(productId) ?? 0);
    const custoMediaCents = custoMedioCents(
      saldoAntes,
      custoAtualCents,
      acc.qtd,
      custoNotaCents,
    );
    analises.push({
      productId,
      nome: produto.name,
      cobertura: produto.boxCoverage,
      saldoAntes,
      quantidadeEntrando: acc.qtd,
      custoAtualCents,
      custoNotaCents,
      custoMediaCents,
      divergente: custoDivergente(custoAtualCents, custoNotaCents),
      manualPrice: produto.manualPrice,
      preco: {
        atual: precoDeVendaCents(produto, custoAtualCents, markupDaLoja),
        seNota: precoDeVendaCents(produto, custoNotaCents, markupDaLoja),
        seMedia: precoDeVendaCents(produto, custoMediaCents, markupDaLoja),
      },
    });
  }
  return analises;
}

/** Custo final da caixa conforme a escolha. Sem divergência (ou sem escolha), vale a média ponderada de sempre. */
export function custoFinalCents(
  analise: AnaliseDeCusto,
  decisao: DecisaoDeCusto | undefined,
): number {
  if (decisao === 'SISTEMA' && analise.custoAtualCents > 0)
    return analise.custoAtualCents;
  if (decisao === 'NOTA') return analise.custoNotaCents;
  return analise.custoMediaCents;
}
