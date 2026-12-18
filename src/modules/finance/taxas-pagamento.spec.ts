import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { calcularPagamento, parcelasDaTaxa } from './taxas-pagamento';
import { TaxasPagamentoService } from './taxas-pagamento.service';
import { TaxaPagamentoDto } from './dto/taxa-pagamento.dto';
import { FinanceService } from './finance.service';
import { montarPagamento } from '../fiscal/services/nfe-payload';

const credito3x = { percentual: 4.99, tarifaFixaCents: 0, repassar: true };
const debito = { percentual: 1.37, tarifaFixaCents: 0, repassar: false };

describe('taxa da maquininha: cálculo', () => {
  it('sem taxa cadastrada: cliente paga e loja recebe o valor cheio', () => {
    expect(calcularPagamento(100000, null)).toMatchObject({
      cobradoCents: 100000,
      taxaCents: 0,
      acrescimoCents: 0,
      liquidoCents: 100000,
      taxaRepassada: false,
    });
  });

  it('taxa absorvida: cliente paga o valor do pedido, loja recebe menos', () => {
    expect(calcularPagamento(100000, debito)).toEqual({
      baseCents: 100000,
      cobradoCents: 100000,
      taxaCents: 1370,
      acrescimoCents: 0,
      liquidoCents: 98630,
      taxaPercentual: 1.37,
      taxaRepassada: false,
    });
  });

  it('taxa repassada: acréscimo calculado para a loja receber o valor cheio', () => {
    const v = calcularPagamento(100000, credito3x);
    // 1000 / (1 - 0,0499) = 1052,52 → cobrado R$ 1.052,52
    expect(v.cobradoCents).toBe(105252);
    expect(v.acrescimoCents).toBe(5252);
    expect(v.taxaCents).toBe(5252);
    expect(v.liquidoCents).toBeGreaterThanOrEqual(100000);
    expect(v.liquidoCents - 100000).toBeLessThanOrEqual(1);
    expect(v.taxaRepassada).toBe(true);
  });

  it('repassada nunca deixa a loja abaixo do valor do pedido, em qualquer valor', () => {
    for (const base of [1, 7, 99, 1234, 7600, 99999, 1234567]) {
      for (const pct of [0.99, 2.39, 3.15, 4.99, 12.5, 21.9]) {
        const v = calcularPagamento(base, {
          percentual: pct,
          tarifaFixaCents: 50,
          repassar: true,
        });
        expect(v.liquidoCents).toBeGreaterThanOrEqual(base);
        expect(v.cobradoCents - v.taxaCents).toBe(v.liquidoCents);
        expect(v.cobradoCents - v.acrescimoCents).toBe(base);
      }
    }
  });

  it('tarifa fixa por transação entra na taxa', () => {
    expect(
      calcularPagamento(10000, {
        percentual: 0,
        tarifaFixaCents: 50,
        repassar: false,
      }),
    ).toMatchObject({
      taxaCents: 50,
      liquidoCents: 9950,
    });
  });

  it('só o crédito usa a taxa por número de parcelas', () => {
    expect(parcelasDaTaxa('CREDIT_CARD', 6)).toBe(6);
    expect(parcelasDaTaxa('DEBIT_CARD', 6)).toBe(1);
    expect(parcelasDaTaxa('PIX', undefined)).toBe(1);
  });
});

describe('taxa da maquininha: cadastro', () => {
  const erros = async (o: any) =>
    (await validate(plainToInstance(TaxaPagamentoDto, o))).map(
      (e) => e.property,
    );

  it('valida forma, parcelas de 1 a 24, taxa de 0 a 100 e repasse', async () => {
    expect(
      await erros({
        metodo: 'CREDIT_CARD',
        parcelas: 3,
        percentual: 4.99,
        repassar: true,
      }),
    ).toEqual([]);
    expect(
      await erros({ metodo: 'BOLETO_X', percentual: 1, repassar: false }),
    ).toEqual(['metodo']);
    expect(
      await erros({
        metodo: 'CREDIT_CARD',
        parcelas: 25,
        percentual: 1,
        repassar: false,
      }),
    ).toEqual(['parcelas']);
    expect(
      await erros({ metodo: 'DEBIT_CARD', percentual: 101, repassar: false }),
    ).toEqual(['percentual']);
    expect(await erros({ metodo: 'DEBIT_CARD', percentual: 1 })).toEqual([
      'repassar',
    ]);
  });

  function servico(taxas: any[] = []) {
    const prisma: any = {
      taxaPagamento: {
        findFirst: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              taxas.find(
                (t) =>
                  (!where.id || t.id === where.id) &&
                  t.clinicId === where.clinicId &&
                  (!where.metodo ||
                    (t.metodo === where.metodo &&
                      t.parcelas === where.parcelas &&
                      t.ativo)),
              ) ?? null,
            ),
          ),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'n', ...data }),
          ),
      },
    };
    return { service: new TaxasPagamentoService(prisma), prisma };
  }

  it('débito com parcelas é recusado; taxa repassada de 100% é recusada', async () => {
    const { service } = servico();
    await expect(
      service.criar('c1', {
        metodo: 'DEBIT_CARD',
        parcelas: 3,
        percentual: 1,
        repassar: false,
      } as any),
    ).rejects.toThrow(/Só o cartão de crédito/);
    await expect(
      service.criar('c1', {
        metodo: 'CREDIT_CARD',
        percentual: 100,
        repassar: true,
      } as any),
    ).rejects.toThrow(/não pode ser repassada/);
  });

  it('simula com a taxa da loja certa para cada forma e parcelas (inativa não vale)', async () => {
    const { service } = servico([
      {
        id: 't1',
        clinicId: 'c1',
        metodo: 'CREDIT_CARD',
        parcelas: 3,
        percentual: 4.99,
        tarifaFixaCents: 0,
        repassar: true,
        ativo: true,
      },
      {
        id: 't2',
        clinicId: 'c1',
        metodo: 'DEBIT_CARD',
        parcelas: 1,
        percentual: 1.37,
        tarifaFixaCents: 0,
        repassar: false,
        ativo: true,
      },
      {
        id: 't3',
        clinicId: 'c1',
        metodo: 'CREDIT_CARD',
        parcelas: 1,
        percentual: 3,
        tarifaFixaCents: 0,
        repassar: true,
        ativo: false,
      },
      {
        id: 't4',
        clinicId: 'outra',
        metodo: 'PIX',
        parcelas: 1,
        percentual: 9,
        tarifaFixaCents: 0,
        repassar: true,
        ativo: true,
      },
    ]);
    const r = await service.simular('c1', [
      { metodo: 'CREDIT_CARD', parcelas: 3, valorCents: 100000 },
      { metodo: 'DEBIT_CARD', parcelas: 1, valorCents: 50000 },
      { metodo: 'CREDIT_CARD', parcelas: 1, valorCents: 10000 },
      { metodo: 'PIX', valorCents: 10000 },
    ]);
    expect(
      r.pagamentos.map((p) => [p.cobradoCents, p.taxaCents, p.liquidoCents]),
    ).toEqual([
      [105252, 5252, 100000],
      [50000, 685, 49315],
      [10000, 0, 10000],
      [10000, 0, 10000],
    ]);
    expect(r.totais).toEqual({
      baseCents: 170000,
      cobradoCents: 175252,
      taxaCents: 5937,
      acrescimoCents: 5252,
      liquidoCents: 169315,
    });
  });
});

describe('pagamento do pedido com taxa: conta do cliente e nota fiscal', () => {
  function financeiro(taxa: any) {
    const transacoes: any[] = [];
    let saldo = 0;
    const prisma: any = {
      taxaPagamento: { findFirst: jest.fn().mockResolvedValue(taxa) },
      patientAccount: {
        findFirst: jest.fn().mockResolvedValue({ id: 'acc', balanceCents: 0 }),
        findUnique: jest.fn().mockResolvedValue({ id: 'acc', balanceCents: 0 }),
        create: jest.fn().mockResolvedValue({ id: 'acc', balanceCents: 0 }),
        update: jest.fn().mockImplementation(({ data }) => {
          const b = data.balanceCents;
          saldo += b.increment ?? -(b.decrement ?? 0);
          return Promise.resolve({});
        }),
      },
      payment: {
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'p' + transacoes.length, ...data }),
          ),
      },
      transaction: {
        create: jest.fn().mockImplementation(({ data }) => {
          transacoes.push(data);
          return Promise.resolve(data);
        }),
      },
      order: { update: jest.fn().mockResolvedValue({}) },
    };
    const audit: any = { log: jest.fn() };
    const service = new FinanceService(prisma, audit);
    return { service, prisma, transacoes, saldo: () => saldo };
  }

  it('taxa repassada: pagamento guarda bruto/taxa/acréscimo/líquido e o acréscimo é cobrado na conta (saldo fecha)', async () => {
    const { service, prisma, transacoes, saldo } = financeiro({
      percentual: 4.99,
      tarifaFixaCents: 0,
      repassar: true,
      ativo: true,
    });
    await service.registrarPagamentosDoPedido(
      'c1',
      { id: 'o1', number: 70, customerId: 'cli' },
      [{ method: 'CREDIT_CARD', amountCents: 100000, installments: 3 }],
    );
    const pag = prisma.payment.create.mock.calls[0][0].data;
    expect(pag).toMatchObject({
      amountCents: 105252,
      installments: 3,
      taxaCents: 5252,
      acrescimoCents: 5252,
      liquidoCents: 100000,
      taxaPercentual: 4.99,
      taxaRepassada: true,
      orderId: 'o1',
    });
    expect(transacoes.find((t) => t.type === 'CHARGE')).toMatchObject({
      amountCents: 5252,
      description: 'Acréscimo da maquininha - Pedido #70',
    });
    // cobrança do pedido (100000, lançada antes por chargeOrder) + acréscimo − pagamento = 0
    expect(-100000 + saldo()).toBe(0);
    expect(prisma.order.update).toHaveBeenCalledWith({
      where: { id: 'o1' },
      data: { acrescimoPagamentoCents: { increment: 5252 } },
    });
  });

  it('taxa absorvida: cliente paga o valor do pedido, sem acréscimo na conta; líquido menor', async () => {
    const { service, prisma, transacoes } = financeiro({
      percentual: 1.37,
      tarifaFixaCents: 0,
      repassar: false,
      ativo: true,
    });
    await service.registrarPagamentosDoPedido(
      'c1',
      { id: 'o1', number: 70, customerId: 'cli' },
      [{ method: 'DEBIT_CARD', amountCents: 100000 }],
    );
    expect(prisma.payment.create.mock.calls[0][0].data).toMatchObject({
      amountCents: 100000,
      taxaCents: 1370,
      acrescimoCents: 0,
      liquidoCents: 98630,
    });
    expect(transacoes.some((t) => t.type === 'CHARGE')).toBe(false);
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it('nota fiscal: o acréscimo da maquininha não entra nas formas de pagamento', () => {
    const p = montarPagamento(
      [
        {
          method: 'CREDIT_CARD',
          status: 'APPROVED',
          amountCents: 105252 - 5252,
        },
      ],
      100000,
    );
    expect(p.formas).toEqual([{ meio: 'CARTAO_CREDITO', valor: 1000 }]);
    expect(p.fecha).toBe(true);
  });
});

describe('cancelamento de pedido pago com acréscimo da maquininha', () => {
  it('estorna cobrança, acréscimo e pagamento: a conta do cliente volta a zero', async () => {
    // estado depois do pagamento: cobrança 100000 + acréscimo 5252 − pagamento 105252 = 0
    let saldo = 0;
    const criadas: any[] = [];
    const prisma: any = {
      order: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'o1',
          number: 70,
          customerId: 'cli',
          acrescimoPagamentoCents: 5252,
        }),
      },
      patientAccount: {
        findUnique: jest.fn().mockResolvedValue({ id: 'acc', balanceCents: 0 }),
        update: jest.fn().mockImplementation(({ data }) => {
          const b = data.balanceCents;
          saldo += b.increment ?? -(b.decrement ?? 0);
          return Promise.resolve({});
        }),
      },
      transaction: {
        findFirst: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              where.type === 'CHARGE'
                ? { id: 'ch', amountCents: 100000 }
                : null,
            ),
          ),
        create: jest.fn().mockImplementation(({ data }) => {
          criadas.push(data);
          return Promise.resolve(data);
        }),
      },
      payment: {
        aggregate: jest
          .fn()
          .mockResolvedValue({ _sum: { amountCents: 105252 } }),
        updateMany: jest.fn().mockResolvedValue({}),
      },
    };
    const service = new FinanceService(prisma, { log: jest.fn() } as any);
    await service.refundOrder('c1', 'o1');
    expect(saldo).toBe(0);
    expect(criadas.map((t) => [t.type, t.amountCents])).toEqual([
      ['ADJUSTMENT', 100000],
      ['ADJUSTMENT', 5252],
      ['REFUND', 105252],
    ]);
  });
});
