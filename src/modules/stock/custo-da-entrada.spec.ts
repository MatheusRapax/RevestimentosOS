import {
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
