import { BadRequestException, NotFoundException } from '@nestjs/common';
import { QuoteStatus } from '@prisma/client';
import { QuotesService } from './quotes.service';

const clienteCompleto = {
  id: 'c-ok',
  name: 'Maria',
  document: '12345678909',
  zipCode: '65000000',
  address: 'Rua das Flores',
  addressNumber: '10',
  neighborhood: 'Centro',
  city: 'São Luís',
  state: 'MA',
};
const clienteRapido = { id: 'c-rapido', name: 'João', phone: '98999999999' };

describe('Orçamento: cliente completo antes de aprovar/converter', () => {
  let prisma: any;
  let service: QuotesService;
  const quote = (status: QuoteStatus, customer: any) => ({
    id: 'q1',
    number: 7,
    status,
    customerId: customer?.id,
    customer,
    items: [],
  });

  beforeEach(() => {
    prisma = {
      quote: { findFirst: jest.fn(), update: jest.fn() },
      customer: { findFirst: jest.fn() },
      order: { findFirst: jest.fn(), create: jest.fn() },
      $transaction: jest.fn(),
    };
    service = new QuotesService(prisma, {} as any, {} as any);
  });

  it('aprovar com cliente incompleto é recusado e não muda o orçamento', async () => {
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.AGUARDANDO_APROVACAO, clienteRapido),
    );
    await expect(
      service.approveQuote('q1', 'loja', 'u1'),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'CLIENTE_INCOMPLETO',
        customerId: 'c-rapido',
      }),
    });
    expect(prisma.quote.update).not.toHaveBeenCalled();
  });

  it('aprovar com cliente completo segue normal', async () => {
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.AGUARDANDO_APROVACAO, clienteCompleto),
    );
    prisma.quote.update.mockResolvedValue({ id: 'q1' });
    await service.approveQuote('q1', 'loja', 'u1');
    expect(prisma.quote.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: QuoteStatus.APROVADO }),
      }),
    );
  });

  it('converter orçamento aprovado com cliente incompleto é recusado antes de criar o pedido', async () => {
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.APROVADO, clienteRapido),
    );
    await expect(
      service.convertToOrder('q1', 'loja', 'u1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.order.findFirst).not.toHaveBeenCalled();
  });

  it('trocar o cliente: associa a um cliente da loja e registra no histórico', async () => {
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.APROVADO, clienteRapido),
    );
    prisma.customer.findFirst.mockResolvedValue({
      id: 'c-ok',
      name: 'Maria',
      isActive: true,
    });
    await service.trocarCliente('q1', 'loja', 'u1', 'c-ok');
    expect(prisma.customer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'c-ok', clinicId: 'loja' } }),
    );
    const data = prisma.quote.update.mock.calls[0][0].data;
    expect(data.customerId).toBe('c-ok');
    expect(data.history.create.notes).toContain('João → Maria');
  });

  it('trocar o cliente: recusa cliente de outra loja, inativo, ou orçamento já convertido', async () => {
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.APROVADO, clienteRapido),
    );
    prisma.customer.findFirst.mockResolvedValueOnce(null);
    await expect(
      service.trocarCliente('q1', 'loja', 'u1', 'c-outra'),
    ).rejects.toBeInstanceOf(NotFoundException);
    prisma.customer.findFirst.mockResolvedValueOnce({
      id: 'c-x',
      name: 'X',
      isActive: false,
    });
    await expect(
      service.trocarCliente('q1', 'loja', 'u1', 'c-x'),
    ).rejects.toBeInstanceOf(BadRequestException);
    prisma.quote.findFirst.mockResolvedValue(
      quote(QuoteStatus.CONVERTIDO, clienteRapido),
    );
    await expect(
      service.trocarCliente('q1', 'loja', 'u1', 'c-ok'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.quote.update).not.toHaveBeenCalled();
  });
});
