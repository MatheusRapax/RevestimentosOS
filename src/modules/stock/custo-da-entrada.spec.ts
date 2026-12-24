import {
  analisarCustosDaEntrada,
  custoDivergente,
  custoFinalCents,
  custoMedioCents,
  precoDeVendaCents,
  ProdutoParaCusto,
  custoDaCaixaCents,
  custoTotalDoItem,
  fiscalParaOProduto,
} from './custo-da-entrada';

// Nota real de compra: porcelanato 100x100, 213,84 m² em 72 caixas (2,97 m²/cx), R$ 39,90/m²
const COBERTURA = 213.84 / 72;

describe('custo da entrada de nota de compra', () => {
  it('produto de área: custo do item é por m²; a caixa custa m² × cobertura', () => {
    expect(custoDaCaixaCents(39.9000187056, COBERTURA)).toBe(11850); // R$ 118,50 a caixa
    expect(custoTotalDoItem(72, 39.9000187056, COBERTURA)).toBe(8532.22); // = vProd da nota
  });

  it('produto sem cobertura: custo já é da caixa/unidade', () => {
    expect(custoDaCaixaCents(12.5, null)).toBe(1250);
    expect(custoTotalDoItem(4, 12.5, 0)).toBe(50);
    expect(custoTotalDoItem(4, null, COBERTURA)).toBeNull();
  });

  it('o custo por m² não é multiplicado duas vezes (bug: a caixa saía 2,97× mais cara)', () => {
    const errado = custoDaCaixaCents(39.9 * COBERTURA, COBERTURA);
    expect(errado).toBeGreaterThan(30000);
    expect(custoDaCaixaCents(39.9, COBERTURA)).toBe(11850);
  });
});

describe('dados fiscais da nota para o produto', () => {
  const daNota = { ncm: '69072100', cest: '1003000', origin: 0 };

  it('produto sem NCM/CEST/origem recebe os da nota, mesmo sem marcar "substituir"', () => {
    expect(fiscalParaOProduto({}, daNota, false)).toEqual(daNota);
  });

  it('sem "substituir", o que o produto já tem é mantido; com "substituir", troca', () => {
    const produto = { ncm: '69089000', cest: null, origin: 1 };
    expect(fiscalParaOProduto(produto, daNota, false)).toEqual({
      cest: '1003000',
    });
    expect(fiscalParaOProduto(produto, daNota, true)).toEqual(daNota);
  });

  it('ignora valores inválidos e o que já é igual', () => {
    expect(
      fiscalParaOProduto({}, { ncm: '6907', cest: '12', origin: 9 }, true),
    ).toEqual({});
    expect(fiscalParaOProduto(daNota, daNota, true)).toEqual({});
    expect(
      fiscalParaOProduto({}, { ncm: '6907.21.00', cest: '10.030.00' }, false),
    ).toEqual({ ncm: '69072100', cest: '1003000' });
  });
});

describe('escolha do custo quando a nota diverge do cadastro', () => {
  const berlin: ProdutoParaCusto = {
    id: 'p1',
    name: 'PORC BERLIN OFF WHITE',
    boxCoverage: COBERTURA,
    costCents: 11850, // R$ 118,50 a caixa (R$ 39,90/m²)
    priceCents: null,
    manualPrice: false,
    markup: null,
    brandMarkup: null,
    categoryMarkup: null,
  };
  const produtos = new Map([[berlin.id, berlin]]);

  it('diferença de até 1% não pergunta; acima disso pergunta', () => {
    expect(custoDivergente(11850, 11960)).toBe(false); // +0,9%
    expect(custoDivergente(11850, 11980)).toBe(true); // +1,1%
    expect(custoDivergente(0, 11850)).toBe(false); // produto sem custo: a nota define
  });

  it('a média é ponderada pelas quantidades (saldo + entrada)', () => {
    // 10 caixas a R$ 118,50 + 72 caixas a R$ 124,74 → R$ 123,98
    expect(custoMedioCents(10, 11850, 72, 12474)).toBe(12398);
    // sem saldo, vale o custo da nota
    expect(custoMedioCents(0, 11850, 72, 12474)).toBe(12474);
  });

  it('analisa a nota em m²: custo da nota vira custo da caixa antes de comparar', () => {
    const [a] = analisarCustosDaEntrada(
      [{ productId: 'p1', quantity: 72, unitCost: 42 }], // R$ 42,00/m²
      produtos,
      new Map([['p1', 10]]),
      140,
    );
    expect(a.custoNotaCents).toBe(12474); // 42 × 2,97
    expect(a.custoAtualCents).toBe(11850);
    expect(a.custoMediaCents).toBe(12398);
    expect(a.divergente).toBe(true);
    // preço automático acompanha o custo (markup 140%)
    expect(a.preco.atual).toEqual({ cents: 28440, segueOCusto: true });
    expect(a.preco.seNota).toEqual({ cents: 29938, segueOCusto: true });
  });

  it('mesmo custo em m² e na caixa não é divergência (não confunde m² com caixa)', () => {
    const [a] = analisarCustosDaEntrada(
      [{ productId: 'p1', quantity: 72, unitCost: 39.9000187056 }],
      produtos,
      new Map([['p1', 10]]),
      40,
    );
    expect(a.custoNotaCents).toBe(11850);
    expect(a.divergente).toBe(false);
  });

  it('aplica a escolha: sistema, nota ou média', () => {
    const [a] = analisarCustosDaEntrada(
      [{ productId: 'p1', quantity: 72, unitCost: 42 }],
      produtos,
      new Map([['p1', 10]]),
      40,
    );
    expect(custoFinalCents(a, 'SISTEMA')).toBe(11850);
    expect(custoFinalCents(a, 'NOTA')).toBe(12474);
    expect(custoFinalCents(a, 'MEDIA')).toBe(12398);
    expect(custoFinalCents(a, undefined)).toBe(12398); // sem divergência: média de sempre
  });

  it('preço gravado ou Preço Manual não acompanham o custo', () => {
    expect(
      precoDeVendaCents({ ...berlin, priceCents: 24900 }, 12474, 40),
    ).toEqual({ cents: 24900, segueOCusto: false });
    expect(
      precoDeVendaCents({ ...berlin, manualPrice: true }, 12474, 40),
    ).toEqual({ cents: null, segueOCusto: false });
  });
});
