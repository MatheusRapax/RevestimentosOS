import { conferirParcelas, hojeIso } from './parcelas-boleto';
import { FinanceService } from './finance.service';

const HOJE = '2026-11-25';

describe('boletos em parcelas (venda a prazo, A23)', () => {
  it('aceita parcelas em ordem, a partir de hoje, somando o total do pedido', () => {
    expect(
      conferirParcelas(
        [
          { dueDate: '2026-11-25', amountCents: 30000 },
          { dueDate: '2026-12-25T03:00:00.000Z', amountCents: 30050 },
        ],
        60050,
        HOJE,
      ),
    ).toEqual([
      { dueDate: '2026-11-25', amountCents: 30000 },
      { dueDate: '2026-12-25', amountCents: 30050 },
    ]);
  });

  it('recusa soma diferente do total, vencimento passado, fora de ordem e valor zerado', () => {
    expect(() =>
      conferirParcelas(
        [{ dueDate: '2026-12-01', amountCents: 100 }],
        200,
        HOJE,
      ),
    ).toThrow(
      'As parcelas somam R$ 1,00, mas o pedido é de R$ 2,00. Ajuste os valores.',
    );
    expect(() =>
      conferirParcelas(
        [{ dueDate: '2026-11-24', amountCents: 200 }],
        200,
        HOJE,
      ),
    ).toThrow('Parcela 1: o vencimento 24/11/2026 já passou.');
    expect(() =>
      conferirParcelas(
        [
          { dueDate: '2026-12-30', amountCents: 100 },
          { dueDate: '2026-12-01', amountCents: 100 },
        ],
        200,
        HOJE,
      ),
    ).toThrow(/precisam estar em ordem/);
    expect(() =>
      conferirParcelas([{ dueDate: '2026-12-01', amountCents: 0 }], 0, HOJE),
    ).toThrow(/maior que zero/);
  });

  it('hoje no fuso de Brasília', () => {
    expect(hojeIso(new Date('2026-11-26T02:59:00Z'))).toBe('2026-11-25');
  });

  it('gera um boleto por parcela, de uma vez', async () => {
    const amanha = new Date(`${hojeIso()}T12:00:00Z`);
    amanha.setUTCDate(amanha.getUTCDate() + 30);
    const d1 = amanha.toISOString().slice(0, 10);
    amanha.setUTCDate(amanha.getUTCDate() + 30);
    const d2 = amanha.toISOString().slice(0, 10);
    const prisma: any = {
      order: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ id: 'o1', status: 'CRIADO', totalCents: 1000 }),
      },
      payment: { count: jest.fn().mockResolvedValue(0) },
      invoice: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => data),
      },
      $transaction: jest
        .fn()
        .mockImplementation((ops: any[]) => Promise.all(ops)),
    };
    const service = new FinanceService(prisma, {} as any);
    const r: any = await service.generateInvoice('c1', 'o1', undefined, [
      { dueDate: d1, amountCents: 500 },
      { dueDate: d2, amountCents: 500 },
    ]);
    expect(r).toHaveLength(2);
    expect(
      prisma.invoice.create.mock.calls.map((c: any) => c[0].data.amountCents),
    ).toEqual([500, 500]);
    expect(
      prisma.invoice.create.mock.calls[1][0].data.dueDate
        .toISOString()
        .slice(0, 10),
    ).toBe(d2);
  });
});
