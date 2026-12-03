import { FiscalService } from './fiscal.service';
import { CfopResolverService } from '../../fiscal-rules/services/cfop-resolver.service';
import {
  codigoDoItem,
  dadosIeDestinatario,
  descricaoDoItem,
  gtinParaNota,
  gtinValido,
  informacoesComplementares,
  montarPagamento,
} from './nfe-payload';

describe('montarPagamento (A1: meio real)', () => {
  const pag = (method: string, amountCents: number, status = 'APPROVED') => ({
    method,
    status,
    amountCents,
  });

  it('usa os meios reais agrupados (PIX + dinheiro) e fecha com o total do pedido', () => {
    const r = montarPagamento([pag('PIX', 82600), pag('CASH', 82600)], 165200);
    expect(r.formas).toEqual([
      { meio: 'PIX', valor: 826 },
      { meio: 'DINHEIRO', valor: 826 },
    ]);
    expect(r.fecha).toBe(true);
    expect(r.avisos).toEqual([]);
  });

  it('traduz cada método do ERP para o meio do serviço', () => {
    const r = montarPagamento(
      [
        pag('CREDIT_CARD', 100),
        pag('DEBIT_CARD', 100),
        pag('BOLETO', 100),
        pag('TRANSFER', 100),
      ],
      400,
    );
    expect(r.formas.map((f) => f.meio)).toEqual([
      'CARTAO_CREDITO',
      'CARTAO_DEBITO',
      'BOLETO',
      'TED',
    ]);
  });

  it('soma pagamentos do mesmo meio numa linha só', () => {
    const r = montarPagamento([pag('PIX', 1000), pag('PIX', 500)], 1500);
    expect(r.formas).toEqual([{ meio: 'PIX', valor: 15 }]);
  });

  it('ignora pagamento reembolsado, pendente ou cancelado', () => {
    const r = montarPagamento(
      [
        pag('PIX', 5700, 'REFUNDED'),
        pag('CASH', 5700, 'PENDING'),
        pag('PIX', 1000),
      ],
      1000,
    );
    expect(r.formas).toEqual([{ meio: 'PIX', valor: 10 }]);
    expect(r.fecha).toBe(true);
  });

  it('sem pagamento aprovado: SEM_PAGAMENTO com o valor total e aviso (nunca PIX inventado)', () => {
    const r = montarPagamento([], 7600);
    expect(r.formas).toEqual([{ meio: 'SEM_PAGAMENTO', valor: 76 }]);
    expect(r.fecha).toBe(false);
    expect(r.avisos[0]).toMatch(/sem pagamento/);
    expect(montarPagamento(undefined, 100).formas[0].meio).toBe(
      'SEM_PAGAMENTO',
    );
  });

  it('soma diferente do total: mantém os pagamentos e avisa', () => {
    const r = montarPagamento([pag('PIX', 5000)], 7600);
    expect(r.formas).toEqual([{ meio: 'PIX', valor: 50 }]);
    expect(r.fecha).toBe(false);
    expect(r.excede).toBe(false);
    expect(r.avisos[0]).toMatch(/somam R\$ 50\.00.*R\$ 76\.00/);
  });

  it('soma MAIOR que o total é marcada (o serviço fiscal recusa); tolerância de 1 centavo', () => {
    expect(montarPagamento([pag('PIX', 8000)], 7600).excede).toBe(true);
    expect(montarPagamento([pag('PIX', 7601)], 7600).excede).toBe(false);
    expect(montarPagamento([pag('PIX', 7602)], 7600).excede).toBe(true);
    expect(montarPagamento([pag('PIX', 7000)], 7600).excede).toBe(false);
  });
});

describe('campos do cadastro (A1)', () => {
  it('GTIN só com 8, 12, 13 ou 14 dígitos e dígito verificador certo', () => {
    // válidos (EAN-13, EAN-8, UPC-A de 12 e GTIN-14)
    expect(gtinValido('7891234567895')).toBe(true);
    expect(gtinValido('96385074')).toBe(true);
    expect(gtinValido('036000291452')).toBe(true);
    expect(gtinValido('17891234567892')).toBe(true);
    // dígito verificador errado, tamanho errado, letras, zerado
    expect(gtinValido('7891234567896')).toBe(false);
    expect(gtinValido('78912345')).toBe(false);
    expect(gtinValido('123')).toBe(false);
    expect(gtinValido('789123456789X')).toBe(false);
    expect(gtinValido('0000000000000')).toBe(false);
    expect(gtinValido('')).toBe(false);
  });

  it('GTIN da nota: o primeiro válido entre GTIN fiscal e código de barras; nenhum válido, não envia', () => {
    expect(gtinParaNota('7891234567895')).toBe('7891234567895');
    expect(gtinParaNota('9638 5074')).toBe('96385074'); // espaços são só formatação
    expect(gtinParaNota('7891234567896', '7891234567895')).toBe(
      '7891234567895',
    );
    expect(gtinParaNota(null, '96385074')).toBe('96385074');
    expect(gtinParaNota('7891234567896', 'ABC123')).toBeUndefined();
    expect(gtinParaNota('123')).toBeUndefined();
    expect(gtinParaNota(null, null)).toBeUndefined();
  });

  it('código do item: o SKU do cadastro, nunca o UUID', () => {
    expect(
      codigoDoItem({
        id: '668d80f0-86f2-46df-baeb-10a0dbd5c7bd',
        sku: ' CMU-163632 ',
      }),
    ).toEqual({ codigo: 'CMU-163632', semSku: false });
    expect(
      codigoDoItem({ id: '668d80f0-86f2-46df-baeb-10a0dbd5c7bd', sku: null }),
    ).toEqual({ codigo: '668D80F0', semSku: true });
    expect(codigoDoItem({ id: 'x', sku: 'A'.repeat(70) }).codigo).toHaveLength(
      60,
    );
  });

  it('descrição: nome, marca, referência e lote/validade quando o lote é controlado', () => {
    expect(descricaoDoItem({ nome: 'PORCELANATO BIANCO 60X60' })).toBe(
      'PORCELANATO BIANCO 60X60',
    );
    expect(
      descricaoDoItem({
        nome: 'PORCELANATO BIANCO 60X60',
        marca: 'PORTOBELLO',
        referencia: '28012E',
        lote: { numero: 'L2345', validade: new Date('2027-03-31T00:00:00Z') },
      }),
    ).toBe(
      'PORCELANATO BIANCO 60X60 / MARCA: PORTOBELLO / REF.: 28012E / LOTE: L2345 / VAL.: 31/03/2027',
    );
    // lote padrão (produto que não controla lote) não aparece; sem validade, só o lote
    expect(
      descricaoDoItem({
        nome: 'ARGAMASSA AC-III',
        marca: 'QUARTZOLIT',
        lote: { numero: 'PADRAO', validade: new Date('2027-01-01') },
      }),
    ).toBe('ARGAMASSA AC-III / MARCA: QUARTZOLIT');
    expect(
      descricaoDoItem({
        nome: 'REJUNTE',
        lote: { numero: 'R-77', validade: null },
      }),
    ).toBe('REJUNTE / LOTE: R-77');
    // marca e referência vazias não deixam separador
    expect(descricaoDoItem({ nome: 'X', marca: '  ', referencia: '' })).toBe(
      'X',
    );
  });

  it('descrição: até 120 caracteres, cortando o final e nunca o começo do nome', () => {
    const nome = 'PORCELANATO ACETINADO RETIFICADO BIANCO CARRARA 120X120';
    const d = descricaoDoItem({
      nome,
      marca: 'PORTOBELLO',
      referencia: 'REF-MUITO-LONGA-0001',
      lote: {
        numero: 'LOTE-2026-11-ABC',
        validade: new Date('2028-12-31T00:00:00Z'),
      },
    });
    expect(d.length).toBeLessThanOrEqual(120);
    expect(d.startsWith(nome + ' / MARCA: PORTOBELLO')).toBe(true);
    expect(d).not.toMatch(/[\s/]$/);
    const enorme = 'N'.repeat(130);
    expect(descricaoDoItem({ nome: enorme, marca: 'M' })).toBe('N'.repeat(120));
  });

  it('informações complementares: pedido, vendedor (código-nome) e usuário, depois as observações', () => {
    expect(
      informacoesComplementares({
        numeroPedido: 65,
        vendedor: { codigo: '12', nome: 'JOÃO SILVA' },
        usuario: 'Maria Caixa',
        observacoes: '  Entregar   na obra \n bloco B ',
      }),
    ).toBe(
      'Pedido: 65 - Vendedor: 12-JOÃO SILVA - Usuário: Maria Caixa | Entregar na obra bloco B',
    );
    // vendedor sem código cadastrado: só o nome; sem observações: só o cabeçalho
    expect(
      informacoesComplementares({
        numeroPedido: 7,
        vendedor: { codigo: null, nome: 'Ana' },
        usuario: 'Ana',
      }),
    ).toBe('Pedido: 7 - Vendedor: Ana - Usuário: Ana');
    expect(informacoesComplementares({})).toBeUndefined();
    expect(informacoesComplementares({ observacoes: 'só obs' })).toBe('só obs');
  });

  it('informações complementares: limite de 2000 corta as observações, nunca o cabeçalho', () => {
    const t = informacoesComplementares({
      numeroPedido: 65,
      vendedor: { codigo: '12', nome: 'JOÃO' },
      usuario: 'Maria',
      observacoes: 'x'.repeat(2500),
    })!;
    expect(t).toHaveLength(2000);
    expect(
      t.startsWith('Pedido: 65 - Vendedor: 12-JOÃO - Usuário: Maria | x'),
    ).toBe(true);
  });

  it('IE do destinatário: indicador sempre que válido; IE só para contribuinte', () => {
    expect(
      dadosIeDestinatario({ indicadorIe: 1, stateRegistration: '123.456.789' }),
    ).toEqual({
      indicadorIe: 1,
      ie: '123456789',
    });
    expect(
      dadosIeDestinatario({ indicadorIe: 9, stateRegistration: '123456789' }),
    ).toEqual({ indicadorIe: 9 });
    expect(
      dadosIeDestinatario({ indicadorIe: 2, stateRegistration: 'ISENTO' }),
    ).toEqual({ indicadorIe: 2 });
    expect(
      dadosIeDestinatario({ indicadorIe: null, stateRegistration: null }),
    ).toEqual({});
    expect(dadosIeDestinatario({ indicadorIe: 7 as any })).toEqual({});
  });
});

// ── Payload completo ──
const tax = {
  icms: { cst: '102', aliquota: 0, vBC: 0 },
  pis: { cst: '49', aliquota: 0, vBC: 0 },
  cofins: { cst: '49', aliquota: 0, vBC: 0 },
  icmsSt: null,
  fcp: null,
  difal: null,
  ipi: null,
  avisos: [],
  regrasAplicadas: [],
};

function build() {
  const service = new FiscalService(
    {} as any,
    {} as any,
    { get: () => undefined } as any,
    new CfopResolverService(),
    { calcular: jest.fn().mockResolvedValue(tax) } as any,
  );
  return service as any;
}

const perfil = {
  cnpj: '42580788000100',
  ie: '123',
  crt: 1,
  uf: 'MA',
  municipioIbge: '2111300',
};

const pedido = (over: any = {}, customer: any = {}) => ({
  id: 'o1',
  clinicId: 'c1',
  status: 'PAGO',
  subtotalCents: 178000,
  discountCents: 17800,
  deliveryFee: 5000,
  totalCents: 165200,
  notes: ' Entregar   na obra ',
  customer: {
    name: 'CLIENTE LTDA',
    document: '11222333000181',
    indicadorIe: 1,
    stateRegistration: '111.222.333',
    consumidorFinal: false,
    state: 'MA',
    city: 'SAO LUIS',
    municipioIbge: '2111300',
    complement: 'Sala 2',
    ...customer,
  },
  items: [
    {
      quantityBoxes: 10,
      totalCents: 178000,
      product: {
        id: 'p1',
        name: 'Porcelanato',
        ncm: '69072100',
        origin: 2,
        unit: 'M2',
        boxCoverage: 1.5,
        gtin: '7891234567895',
      },
    },
  ],
  payments: [
    { method: 'PIX', status: 'APPROVED', amountCents: 82600 },
    { method: 'CASH', status: 'APPROVED', amountCents: 82600 },
  ],
  ...over,
});

describe('FiscalService.buildEmitPayload — campos novos (A1)', () => {
  it('envia indicadorIe/ie, origem, gtin, desconto, complementares, complemento e pagamento real', async () => {
    const service = build();
    const p = await service.buildEmitPayload(pedido(), {}, perfil);

    expect(p.destinatario).toMatchObject({ indicadorIe: 1, ie: '111222333' });
    expect(p.destinatario.endereco.complemento).toBe('Sala 2');
    const item = p.itens[0];
    expect(item.gtin).toBe('7891234567895');
    expect(item.impostos.icms.origem).toBe(2);
    expect(item.impostos.pis.origem).toBe(2);
    expect(item.impostos.cofins.origem).toBe(2);
    expect(p.desconto).toBe(178);
    expect(p.informacoesComplementares).toBe('Entregar na obra');
    expect(p.frete.valorFrete).toBe(50);
    expect(p.pagamento.formas).toEqual([
      { meio: 'PIX', valor: 826 },
      { meio: 'DINHEIRO', valor: 826 },
    ]);
  });

  it('total pago = total do pedido (o frete NÃO é somado de novo)', async () => {
    const service = build();
    const p = await service.buildEmitPayload(pedido(), {}, perfil);
    const pago = p.pagamento.formas.reduce(
      (s: number, f: any) => s + f.valor,
      0,
    );
    const itens = p.itens.reduce((s: number, i: any) => s + i.valorTotal, 0);
    expect(Number(pago.toFixed(2))).toBe(
      Number((itens + p.frete.valorFrete - p.desconto).toFixed(2)),
    );
  });

  it('sem desconto/observação não manda os campos; sem IE do contribuinte não inventa', async () => {
    const service = build();
    const p = await service.buildEmitPayload(
      pedido(
        { discountCents: 0, notes: null, totalCents: 183000 },
        { indicadorIe: 9, stateRegistration: null },
      ),
      {},
      perfil,
    );
    expect(p).not.toHaveProperty('desconto');
    expect(p).not.toHaveProperty('informacoesComplementares');
    expect(p.destinatario).toMatchObject({ indicadorIe: 9 });
    expect(p.destinatario).not.toHaveProperty('ie');
  });

  it('dados da nota: código SKU, descrição com marca/ref./lote, GTIN válido e cabeçalho nas complementares', async () => {
    const service = build();
    const p = await service.buildEmitPayload(
      pedido({
        number: 65,
        seller: {
          name: 'JOÃO SILVA',
          email: 'joao@loja.com',
          clinicUsers: [{ codigo: '12' }],
        },
        items: [
          {
            quantityBoxes: 10,
            totalCents: 178000,
            lot: {
              lotNumber: 'L2345',
              expirationDate: new Date('2027-03-31T00:00:00Z'),
            },
            product: {
              id: '668d80f0-86f2-46df-baeb-10a0dbd5c7bd',
              sku: 'CMU-163632',
              name: 'PORCELANATO BIANCO 60X60',
              brand: { name: 'PORTOBELLO' },
              supplierCode: '28012E',
              ncm: '69072100',
              origin: 0,
              unit: 'M2',
              boxCoverage: 1.5,
              gtin: '7891234567896', // dígito verificador errado
              barcode: '96385074', // válido
            },
          },
          {
            quantityBoxes: 2,
            totalCents: 0,
            lot: { lotNumber: 'PADRAO', expirationDate: null },
            product: {
              id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
              sku: null,
              name: 'ARGAMASSA AC-III',
              ncm: '32141010',
              origin: 0,
              unit: 'UN',
              gtin: 'SEM GTIN',
              barcode: '123',
            },
          },
        ],
      }),
      {},
      perfil,
      { name: 'Maria Caixa', email: 'maria@loja.com' },
    );
    const [a, b] = p.itens;
    expect(a.codigo).toBe('CMU-163632');
    expect(a.descricao).toBe(
      'PORCELANATO BIANCO 60X60 / MARCA: PORTOBELLO / REF.: 28012E / LOTE: L2345 / VAL.: 31/03/2027',
    );
    expect(a.gtin).toBe('96385074');
    expect(b.codigo).toBe('AAAAAAAA');
    expect(b.descricao).toBe('ARGAMASSA AC-III');
    expect(b.gtin).toBeUndefined();
    expect(p.avisosFiscais.join(' ')).toMatch(
      /ARGAMASSA AC-III: sem código \(SKU\)/,
    );
    expect(p.informacoesComplementares).toBe(
      'Pedido: 65 - Vendedor: 12-JOÃO SILVA - Usuário: Maria Caixa | Entregar na obra',
    );
    // o GTIN ausente não vai como campo na transmissão
    expect(service.toTransmissionPayload(p).itens[1].gtin).toBeUndefined();
  });

  it('metadados locais não são transmitidos', async () => {
    const service = build();
    const p = await service.buildEmitPayload(pedido(), {}, perfil);
    const t = service.toTransmissionPayload(p);
    expect(t).not.toHaveProperty('_pagamento');
    expect(t).not.toHaveProperty('_operacao');
    expect(t).not.toHaveProperty('avisosFiscais');
    expect(t.itens[0]).not.toHaveProperty('_fiscalCalculado');
  });
});

describe('FiscalService.runLocalPreflight — A1', () => {
  it('não avisa mais que o desconto "não é enviado"; erra se o desconto passar dos itens', async () => {
    const service = build();
    const ok = pedido();
    const p = await service.buildEmitPayload(ok, {}, perfil);
    const erros = service.runLocalPreflight(ok, p, perfil);
    expect(
      erros.find((e: any) => e.campo === 'totais.desconto'),
    ).toBeUndefined();

    const absurdo = pedido({ discountCents: 999999 });
    const p2 = await service.buildEmitPayload(absurdo, {}, perfil);
    const e2 = service
      .runLocalPreflight(absurdo, p2, perfil)
      .find((e: any) => e.campo === 'totais.desconto');
    expect(e2.severidade).toBe('error');
  });

  it('pedido sem pagamento aprovado gera aviso (não bloqueia)', async () => {
    const service = build();
    const o = pedido({ payments: [] });
    const p = await service.buildEmitPayload(o, {}, perfil);
    expect(p.pagamento.formas).toEqual([
      { meio: 'SEM_PAGAMENTO', valor: 1652 },
    ]);
    const aviso = service
      .runLocalPreflight(o, p, perfil)
      .find((e: any) => e.campo === 'pagamento');
    expect(aviso.severidade).toBe('warning');
  });

  it('pagamento MENOR que o total só avisa; MAIOR bloqueia com instrução (A1, resposta do serviço)', async () => {
    const service = build();
    const menor = pedido({
      payments: [{ method: 'PIX', status: 'APPROVED', amountCents: 5000 }],
    });
    const p1 = await service.buildEmitPayload(menor, {}, perfil);
    const e1 = service
      .runLocalPreflight(menor, p1, perfil)
      .find((e: any) => e.campo === 'pagamento');
    expect(e1.severidade).toBe('warning');

    const maior = pedido({
      payments: [{ method: 'PIX', status: 'APPROVED', amountCents: 200000 }],
    });
    const p2 = await service.buildEmitPayload(maior, {}, perfil);
    const e2 = service
      .runLocalPreflight(maior, p2, perfil)
      .find((e: any) => e.campo === 'pagamento');
    expect(e2.severidade).toBe('error');
    expect(e2.mensagem).toMatch(/Corrija os pagamentos do pedido/);
  });

  it('CPF como contribuinte é erro local', async () => {
    const service = build();
    const o = pedido({}, { document: '12345678909', indicadorIe: 1 });
    const p = await service.buildEmitPayload(o, {}, perfil);
    const e = service
      .runLocalPreflight(o, p, perfil)
      .find(
        (x: any) => x.campo === 'cliente.indicadorIe' && /CPF/.test(x.mensagem),
      );
    expect(e?.severidade).toBe('error');
  });
});
