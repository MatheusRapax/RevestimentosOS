import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { exigirClienteCompleto } from '../customers/cliente-completo';
import { SalesScope, filtroDoVendedor } from '../../core/rbac/sales-scope';
import { CreateQuoteDto, CreateQuoteItemDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { QuoteStatus, OrderStatus, ReservationType } from '@prisma/client';

import { StockService } from '../stock/stock.service';

import { StockReservationsService } from '../stock-reservations/stock-reservations.service';

@Injectable()
export class QuotesService {
  constructor(
    private prisma: PrismaService,
    private stockService: StockService,
    private stockReservationsService: StockReservationsService,
  ) {}

  /**
   * Calcula a quantidade de caixas necessárias para cobrir uma área.
   * Arredonda PARA CIMA (ceil) pois caixas são vendidas inteiras.
   */
  calculateBoxesFromArea(areaSqm: number, boxCoverage: number): number {
    if (boxCoverage <= 0) {
      throw new BadRequestException(
        'Cobertura da caixa deve ser maior que zero',
      );
    }
    return Math.ceil(areaSqm / boxCoverage);
  }

  /**
   * Processa um item do orçamento calculando quantidades e totais
   */
  async processQuoteItem(
    clinicId: string,
    item: CreateQuoteItemDto,
    globalMarginPercent?: number,
  ): Promise<{
    productId: string;
    inputArea: number | null;
    marginPercent: number | null;
    areaWithMargin: number | null;
    quantityBoxes: number;
    resultingArea: number | null;
    unitPriceCents: number;
    discountCents: number;
    discountPercent: number | null;
    totalCents: number;
    hideDiscount: boolean;
    environmentId: string | null;
    preferredLotId: string | null;
    notes: string | null;
    sequence: number;
  }> {
    // Busca o produto para obter boxCoverage
    const product = await this.prisma.product.findFirst({
      where: { id: item.productId, clinicId },
    });

    if (!product) {
      throw new NotFoundException(`Produto ${item.productId} não encontrado`);
    }

    let quantityBoxes: number;
    let inputArea: number | null = null;
    let resultingArea: number | null = null;
    let marginPercent: number | null = null;
    let areaWithMargin: number | null = null;

    // Se informou área, calcula caixas com base na margem
    if (item.inputArea && item.inputArea > 0) {
      if (!product.boxCoverage || product.boxCoverage <= 0) {
        throw new BadRequestException(
          `Produto ${product.name} não possui cobertura por caixa configurada`,
        );
      }
      inputArea = item.inputArea;

      // Aplicar margem de perda (item > global)
      marginPercent = item.marginPercent ?? globalMarginPercent ?? null;
      if (marginPercent && marginPercent > 0) {
        // L5: arredonda a 4 casas para não persistir lixo de ponto flutuante (ex.: 49.50000000000001).
        areaWithMargin =
          Math.round(inputArea * (1 + marginPercent / 100) * 10000) / 10000;
      } else {
        areaWithMargin = inputArea;
      }

      quantityBoxes = this.calculateBoxesFromArea(
        areaWithMargin,
        product.boxCoverage,
      );
      resultingArea = quantityBoxes * product.boxCoverage;
    } else if (item.quantityBoxes && item.quantityBoxes > 0) {
      // Usou quantidade de caixas diretamente
      quantityBoxes = item.quantityBoxes;
      if (product.boxCoverage && product.boxCoverage > 0) {
        resultingArea = quantityBoxes * product.boxCoverage;
      }
    } else {
      throw new BadRequestException(
        'Informe inputArea (m²) ou quantityBoxes para cada item',
      );
    }

    // Calcula desconto
    let discountCents = item.discountCents || 0;
    if (item.discountPercent && item.discountPercent > 0) {
      const subtotal = quantityBoxes * item.unitPriceCents;
      discountCents = Math.round(subtotal * (item.discountPercent / 100));
    }

    // Total do item
    const totalCents = quantityBoxes * item.unitPriceCents - discountCents;

    return {
      productId: item.productId,
      inputArea,
      marginPercent,
      areaWithMargin,
      quantityBoxes,
      resultingArea,
      unitPriceCents: item.unitPriceCents,
      discountCents,
      discountPercent: item.discountPercent ?? null,
      totalCents: Math.max(0, totalCents),
      hideDiscount: item.hideDiscount ?? false,
      environmentId: item.environmentId !== undefined ? item.environmentId : null,
      preferredLotId: item.preferredLotId !== undefined ? item.preferredLotId : null,
      notes: item.notes !== undefined ? item.notes : null,
      sequence: item.sequence || 0,
    };
  }

  async create(
    clinicId: string,
    sellerId: string,
    createQuoteDto: CreateQuoteDto,
  ) {
    // Valida o cliente antes de qualquer coisa (evita vazar violação de FK como 500)
    const customer = await this.prisma.customer.findFirst({
      where: { id: createQuoteDto.customerId, clinicId },
      select: { id: true },
    });
    if (!customer) {
      throw new NotFoundException('Cliente não encontrado');
    }
    if (createQuoteDto.architectId) {
      const architect = await this.prisma.architect.findFirst({
        where: { id: createQuoteDto.architectId, clinicId },
        select: { id: true },
      });
      if (!architect) {
        throw new NotFoundException('Arquiteto não encontrado');
      }
    }

    // Gera número sequencial do orçamento
    const lastQuote = await this.prisma.quote.findFirst({
      where: { clinicId },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const nextNumber = (lastQuote?.number || 0) + 1;

    // Processa todos os items
    const processedItems = await Promise.all(
      createQuoteDto.items.map((item) =>
        this.processQuoteItem(
          clinicId,
          item,
          createQuoteDto.globalMarginPercent,
        ),
      ),
    );

    // Calcula subtotal
    const subtotalCents = processedItems.reduce(
      (sum, item) => sum + item.totalCents,
      0,
    );

    // Calcula desconto global
    let discountCents = createQuoteDto.discountCents || 0;
    if (createQuoteDto.discountPercent && createQuoteDto.discountPercent > 0) {
      discountCents = Math.round(
        subtotalCents * (createQuoteDto.discountPercent / 100),
      );
    }

    const deliveryFee =
      createQuoteDto.deliveryFeeCents || createQuoteDto.deliveryFee || 0;
    const totalCents = Math.max(0, subtotalCents - discountCents + deliveryFee);

    // Cria orçamento com items
    const quote = await this.prisma.quote.create({
      data: {
        clinicId,
        number: nextNumber,
        customerId: createQuoteDto.customerId,
        architectId: createQuoteDto.architectId,
        sellerId,
        validUntil: createQuoteDto.validUntil
          ? new Date(createQuoteDto.validUntil)
          : null,
        subtotalCents,
        discountCents,
        discountPercent: createQuoteDto.discountPercent,
        globalMarginPercent: createQuoteDto.globalMarginPercent,
        deliveryFee,
        totalCents,
        notes: createQuoteDto.notes,
        internalNotes: createQuoteDto.internalNotes,
        items: {
          create: processedItems,
        },
        history: {
          create: {
            userId: sellerId,
            action: 'CRIADO',
            notes: 'Orçamento criado',
          },
        },
      },
      include: {
        customer: true,
        architect: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true } },
        items: {
          orderBy: { sequence: 'asc' },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                boxCoverage: true,
                format: true,
                unit: true,
                saleType: true,
              },
            },
            environment: true,
          },
        },
      },
    });

    return quote;
  }

  async findAll(clinicId: string, status?: QuoteStatus, scope?: SalesScope) {
    // quem não vê as vendas de todos enxerga só os orçamentos que ele mesmo fez
    const where: any = { clinicId, ...filtroDoVendedor(scope) };
    if (status) {
      where.status = status;
    }

    return this.prisma.quote.findMany({
      where,
      include: {
        customer: true,
        architect: { select: { id: true, name: true } },
        seller: { select: { id: true, name: true } },
        items: { select: { id: true, discountCents: true, environment: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, clinicId: string) {
    const quote = await this.prisma.quote.findFirst({
      where: { id, clinicId },
      include: {
        customer: true,
        architect: true,
        seller: { select: { id: true, name: true } },
        items: {
          orderBy: { sequence: 'asc' },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
                boxCoverage: true,
                unit: true,
                saleType: true,
                format: true,
              },
            },
            preferredLot: {
              select: { id: true, lotNumber: true, shade: true, caliber: true },
            },
            reservations: {
              where: { status: 'ACTIVE' },
              select: { id: true, quantity: true, lotId: true, lot: true },
            },
            environment: true,
          },
        },
        history: {
          include: {
            user: { select: { name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!quote) {
      throw new NotFoundException('Orçamento não encontrado');
    }

    return quote;
  }

  async checkAvailability(id: string, clinicId: string) {
    const quote = await this.findOne(id, clinicId);

    const itemsWithAvailability = await Promise.all(
      quote.items.map(async (item) => {
        // Get product stock info (uses the refactored logic with reservations)
        const productStock = await this.stockService.findOne(
          item.productId,
          clinicId,
        );

        const required = item.quantityBoxes;
        const available = productStock.availableStock ?? 0;
        const missing = Math.max(0, required - available);

        let status: 'AVAILABLE' | 'PARTIAL' | 'NONE' = 'NONE';
        if (available >= required) {
          status = 'AVAILABLE';
        } else if (available > 0) {
          status = 'PARTIAL';
        }

        return {
          itemId: item.id,
          productId: item.productId,
          productName: productStock.name,
          sku: productStock.sku,
          required,
          available,
          missing,
          status,
          lots: (productStock as any).lots, // Useful for frontend to pick lots
        };
      }),
    );

    // Summary status
    const allAvailable = itemsWithAvailability.every(
      (i) => i.status === 'AVAILABLE',
    );
    const anyPartial = itemsWithAvailability.some(
      (i) => i.status === 'PARTIAL',
    );
    const globalStatus = allAvailable
      ? 'FULL'
      : anyPartial ||
          itemsWithAvailability.some((i) => i.status === 'AVAILABLE')
        ? 'PARTIAL'
        : 'NONE';

    return {
      quoteId: id,
      status: globalStatus,
      items: itemsWithAvailability,
    };
  }

  /**
   * Puxa o preço ATUAL do catálogo (produto + promoção ativa, mesma lógica
   * de `StockService.findOne`) para cada item do orçamento. Ação explícita
   * do vendedor — nada recalcula sozinho ao abrir o orçamento, porque
   * `unitPriceCents` pode ser um preço negociado manualmente com o cliente,
   * não necessariamente o preço de tabela.
   *
   * Só disponível em orçamentos ainda em rascunho (mesma trava de `update`/
   * `updateItem`) — depois de enviado/aprovado o preço já foi comunicado ao
   * cliente e não deve mudar sozinho.
   */
  async refreshPrices(id: string, clinicId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ter os preços atualizados',
      );
    }

    const changes: {
      itemId: string;
      productId: string;
      productName: string;
      oldUnitPriceCents: number;
      newUnitPriceCents: number;
    }[] = [];

    for (const item of quote.items) {
      let product: any;
      try {
        product = await this.stockService.findOne(item.productId, clinicId);
      } catch {
        // Produto excluído/inativo desde que entrou no orçamento — mantém
        // o preço do item como estava, não quebra a atualização dos outros.
        continue;
      }

      const newUnitPriceCents: number =
        product.promotionalPriceCents ?? product.priceCents ?? item.unitPriceCents;

      if (newUnitPriceCents === item.unitPriceCents) continue;

      const subtotal = item.quantityBoxes * newUnitPriceCents;
      const discountCents = item.discountPercent
        ? Math.round(subtotal * (item.discountPercent / 100))
        : Math.min(item.discountCents || 0, subtotal);
      const totalCents = Math.max(0, subtotal - discountCents);

      await this.prisma.quoteItem.update({
        where: { id: item.id },
        data: { unitPriceCents: newUnitPriceCents, discountCents, totalCents },
      });

      changes.push({
        itemId: item.id,
        productId: item.productId,
        productName: item.product?.name ?? product.name,
        oldUnitPriceCents: item.unitPriceCents,
        newUnitPriceCents,
      });
    }

    if (changes.length > 0) {
      await this.recalculateQuoteTotals(id);
    }

    return {
      updatedCount: changes.length,
      changes,
      quote: await this.findOne(id, clinicId),
    };
  }

  async update(id: string, clinicId: string, updateQuoteDto: UpdateQuoteDto) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ser editados',
      );
    }

    const {
      customerId,
      architectId,
      deliveryFeeCents,
      deliveryFee,
      globalMarginPercent,
      ...rest
    } = updateQuoteDto;

    const data: any = {
      ...rest,
      deliveryFee: deliveryFeeCents ?? deliveryFee,
      validUntil: rest.validUntil ? new Date(rest.validUntil) : undefined,
    };

    if (customerId) {
      data.customer = { connect: { id: customerId } };
    }

    if (architectId !== undefined) {
      if (architectId === null || architectId === '') {
        data.architect = { disconnect: true };
      } else {
        data.architect = { connect: { id: architectId } };
      }
    }

    return this.prisma.quote.update({
      where: { id },
      data,
      include: {
        customer: true,
        items: true,
      },
    });
  }

  async sendQuote(id: string, clinicId: string, userId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ser enviados',
      );
    }

    return this.prisma.quote.update({
      where: { id },
      data: {
        status: QuoteStatus.AGUARDANDO_APROVACAO,
        sentAt: new Date(),
        history: {
          create: {
            userId,
            action: 'ENVIADO',
            notes: 'Orçamento enviado para avaliação do cliente',
          },
        },
      },
    });
  }

  async approveQuote(id: string, clinicId: string, userId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.AGUARDANDO_APROVACAO) {
      throw new BadRequestException(
        'Apenas orçamentos enviados podem ser aprovados',
      );
    }
    // Nenhum pedido nasce com cliente sem dados: completa o cadastro ou troca pelo cliente já cadastrado
    exigirClienteCompleto(quote.customer, 'aprovar o orçamento');

    return this.prisma.quote.update({
      where: { id },
      data: {
        status: QuoteStatus.APROVADO,
        approvedAt: new Date(),
        history: {
          create: {
            userId,
            action: 'APROVADO',
            notes: 'Orçamento aprovado pelo cliente',
          },
        },
      },
    });
  }

  /**
   * Associa o orçamento a outro cliente já cadastrado (ex.: o cliente rápido do balcão já existia completo).
   * Vale enquanto o orçamento não virou pedido nem foi rejeitado.
   */
  async trocarCliente(
    id: string,
    clinicId: string,
    userId: string,
    customerId: string,
  ) {
    const quote = await this.findOne(id, clinicId);
    const abertos: QuoteStatus[] = [
      QuoteStatus.EM_ORCAMENTO,
      QuoteStatus.AGUARDANDO_APROVACAO,
      QuoteStatus.APROVADO,
    ];
    if (!abertos.includes(quote.status)) {
      throw new BadRequestException(
        'Só dá para trocar o cliente de orçamento que ainda não virou pedido nem foi rejeitado.',
      );
    }
    if (quote.customerId === customerId) return this.findOne(id, clinicId);
    const novo = await this.prisma.customer.findFirst({
      where: { id: customerId, clinicId },
      select: { id: true, name: true, isActive: true },
    });
    if (!novo)
      throw new NotFoundException('Cliente não encontrado nesta loja.');
    if (!novo.isActive)
      throw new BadRequestException('Este cliente está inativo.');
    await this.prisma.quote.update({
      where: { id },
      data: {
        customerId: novo.id,
        history: {
          create: {
            userId,
            action: 'ALTERADO',
            notes: `Cliente trocado: ${quote.customer?.name ?? '-'} → ${novo.name}`,
          },
        },
      },
    });
    return this.findOne(id, clinicId);
  }

  async rejectQuote(
    id: string,
    clinicId: string,
    userId: string,
    reason: string,
  ) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.AGUARDANDO_APROVACAO) {
      throw new BadRequestException(
        'Apenas orçamentos enviados podem ser rejeitados',
      );
    }

    if (!reason || reason.trim() === '') {
      throw new BadRequestException(
        'A justificativa é obrigatória para rejeitar um orçamento',
      );
    }

    // SYNC: Cancel linked reservations if any
    await this.prisma.stockReservation.updateMany({
      where: {
        quoteId: id,
        status: 'ACTIVE',
      },
      data: {
        status: 'CANCELLED',
      },
    });

    return this.prisma.quote.update({
      where: { id },
      data: {
        status: QuoteStatus.REJEITADO,
        history: {
          create: {
            userId,
            action: 'REJEITADO',
            notes: reason,
          },
        },
      },
    });
  }

  async reopenQuote(id: string, clinicId: string, userId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.AGUARDANDO_APROVACAO) {
      throw new BadRequestException(
        'Apenas orçamentos enviados podem ser reabertos para edição',
      );
    }

    return this.prisma.quote.update({
      where: { id },
      data: {
        status: QuoteStatus.EM_ORCAMENTO,
        history: {
          create: {
            userId,
            action: 'REABERTO',
            notes: 'Orçamento reaberto para edição',
          },
        },
      },
    });
  }

  async convertToOrder(id: string, clinicId: string, sellerId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.APROVADO) {
      throw new BadRequestException(
        'Apenas orçamentos aprovados podem ser convertidos em pedido',
      );
    }
    // aprovado antes da regra (ou cadastro mexido depois): confere de novo antes de gerar o pedido
    exigirClienteCompleto(quote.customer, 'converter em pedido');

    // Gera número do pedido
    const lastOrder = await this.prisma.order.findFirst({
      where: { clinicId },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const nextOrderNumber = (lastOrder?.number || 0) + 1;

    // Cria o pedido baseado no orçamento
    const order = await this.prisma.$transaction(async (tx) => {
      // Atualiza status do orçamento
      await tx.quote.update({
        where: { id },
        data: {
          status: QuoteStatus.CONVERTIDO,
          history: {
            create: {
              userId: sellerId,
              action: 'CONVERTIDO',
              notes: 'Orçamento convertido em pedido de venda',
            },
          },
        },
      });

      // Cria o pedido
      const newOrder = await tx.order.create({
        data: {
          clinicId,
          number: nextOrderNumber,
          quoteId: id,
          customerId: quote.customerId,
          // o vendedor do pedido é o do orçamento: se o gerente converte, a venda continua do vendedor
          sellerId: quote.sellerId,
          status: OrderStatus.CRIADO,
          subtotalCents: quote.subtotalCents,
          discountCents: quote.discountCents,
          deliveryFee: quote.deliveryFee,
          totalCents: quote.totalCents,
          notes: quote.notes,
          items: {
            create: quote.items.map((item) => ({
              productId: item.productId,
              inputArea: item.inputArea,
              marginPercent: item.marginPercent,
              areaWithMargin: item.areaWithMargin,
              quantityBoxes: item.quantityBoxes,
              resultingArea: item.resultingArea,
              unitPriceCents: item.unitPriceCents,
              discountCents: item.discountCents,
              totalCents: item.totalCents,
              environmentId: item.environmentId,
              lotId: item.preferredLotId,
              notes: item.notes,
            })),
          },
        },
        include: {
          customer: { select: { id: true, name: true } },
          items: true,
        },
      });

      // TRANSFER RESERVATIONS: Quote -> Order
      // Match each reservation to its corresponding order item via productId + lotId
      const quoteReservations = await tx.stockReservation.findMany({
        where: { quoteId: id, status: 'ACTIVE' },
        include: { lot: true },
      });

      for (const res of quoteReservations) {
        // Find the order item that matches this reservation's product
        const resProductId = res.productId || res.lot?.productId;
        const matchingOrderItem = newOrder.items.find(
          (oi) =>
            oi.productId === resProductId &&
            (!oi.lotId || oi.lotId === res.lotId), // Prefer exact lot match
        );

        await tx.stockReservation.update({
          where: { id: res.id },
          data: {
            orderId: newOrder.id,
            orderItemId: matchingOrderItem?.id || null,
            productId: resProductId || null,
            type: ReservationType.PEDIDO,
          },
        });
      }

      return newOrder;
    });

    return order;
  }

  async reserveStock(id: string, clinicId: string) {
    const quote = await this.findOne(id, clinicId);

    if (
      quote.status !== QuoteStatus.EM_ORCAMENTO &&
      quote.status !== QuoteStatus.AGUARDANDO_APROVACAO
    ) {
      throw new BadRequestException(
        'Apenas orçamentos em Rascunho ou Enviados podem ter estoque reservado',
      );
    }

    // Check availability first
    const availability = await this.checkAvailability(id, clinicId);

    // Find existing reservations for this quote
    const existingReservations =
      await this.stockReservationsService.findByQuote(clinicId, id);

    const results = [];

    for (const item of quote.items) {
      // Check what is already reserved for this specific item
      const itemReservations = existingReservations.filter(
        (r: any) => r.quoteItemId === item.id,
      );
      const alreadyReserved = itemReservations.reduce(
        (sum: number, r: any) => sum + r.quantity,
        0,
      );

      let remainingToReserve = item.quantityBoxes - alreadyReserved;

      if (remainingToReserve <= 0) {
        results.push({
          itemId: item.id,
          reserved: alreadyReserved,
          requested: item.quantityBoxes,
          message: 'Already fully reserved',
        });
        continue;
      }

      const productStock = await this.stockService.findOne(
        item.productId,
        clinicId,
      );
      const lots = (productStock as any).lots || [];

      if (item.preferredLotId) {
        const manualLot = lots.find((l: any) => l.id === item.preferredLotId);
        if (manualLot) {
          const lotReserved =
            manualLot.reservations?.reduce(
              (sum: number, r: any) => sum + r.quantity,
              0,
            ) || 0;
          const available = manualLot.quantity - lotReserved;
          const toTake = Math.min(available, remainingToReserve);

          if (toTake > 0) {
            await this.stockReservationsService.create(clinicId, {
              quoteId: id,
              quoteItemId: item.id,
              lotId: manualLot.id,
              quantity: toTake,
            });
            remainingToReserve -= toTake;
          }
        }
      }

      if (remainingToReserve > 0 && !item.preferredLotId) {
        // Greedy
        lots.sort((a: any, b: any) => {
          const availA =
            a.quantity -
            (a.reservations?.reduce(
              (sum: number, r: any) => sum + r.quantity,
              0,
            ) || 0);
          const availB =
            b.quantity -
            (b.reservations?.reduce(
              (sum: number, r: any) => sum + r.quantity,
              0,
            ) || 0);
          return availB - availA;
        });

        for (const lot of lots) {
          if (remainingToReserve <= 0) break;

          const reserved =
            lot.reservations?.reduce(
              (sum: number, r: any) => sum + r.quantity,
              0,
            ) || 0;
          const available = lot.quantity - reserved;

          if (available > 0) {
            const toTake = Math.min(available, remainingToReserve);
            await this.stockReservationsService.create(clinicId, {
              quoteId: id,
              quoteItemId: item.id,
              lotId: lot.id,
              quantity: toTake,
            });
            remainingToReserve -= toTake;
          }
        }
      }

      results.push({
        itemId: item.id,
        reserved: item.quantityBoxes - remainingToReserve,
        requested: item.quantityBoxes,
        newlyReserved:
          item.quantityBoxes - alreadyReserved - remainingToReserve,
      });
    }

    return { message: 'Reserva processada', results };
  }

  async deleteQuote(id: string, clinicId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ser excluídos',
      );
    }

    return this.prisma.quote.delete({
      where: { id },
    });
  }

  // ========== ITEM MANAGEMENT ==========

  private async recalculateQuoteTotals(quoteId: string) {
    const quote = await this.prisma.quote.findUnique({
      where: { id: quoteId },
      include: { items: true },
    });

    if (!quote) return;

    const subtotalCents = quote.items.reduce(
      (sum, item) => sum + item.totalCents,
      0,
    );
    let discountCents = quote.discountCents;

    // Re-apply percent discount if it exists
    if (quote.discountPercent && quote.discountPercent > 0) {
      discountCents = Math.round(subtotalCents * (quote.discountPercent / 100));
    }

    // Integrity check: Header discount cents cannot be > subtotal (unless negative total allowed? No)
    // If fixed discount was used, it stays constant, but cap it at subtotal
    if (!quote.discountPercent) {
      discountCents = Math.min(discountCents, subtotalCents);
    }

    const totalCents = Math.max(
      0,
      subtotalCents - discountCents + quote.deliveryFee,
    );

    await this.prisma.quote.update({
      where: { id: quoteId },
      data: {
        subtotalCents,
        discountCents,
        totalCents,
      },
    });
  }

  async addItem(id: string, clinicId: string, dto: CreateQuoteItemDto) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem receber novos itens',
      );
    }

    const processedItem = await this.processQuoteItem(
      clinicId,
      dto,
      quote.globalMarginPercent ?? undefined,
    );

    await this.prisma.quote.update({
      where: { id },
      data: {
        items: {
          create: {
            ...processedItem,
            marginPercent: processedItem.marginPercent ?? undefined,
            areaWithMargin: processedItem.areaWithMargin ?? undefined,
            // Ensure optional nulls are handled
            environmentId: processedItem.environmentId,
            preferredLotId: processedItem.preferredLotId,
            notes: processedItem.notes,
            sequence: processedItem.sequence,
          },
        },
      },
    });

    await this.recalculateQuoteTotals(id);

    return this.findOne(id, clinicId);
  }

  async removeItem(id: string, itemId: string, clinicId: string) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ter itens removidos',
      );
    }

    const item = quote.items.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException('Item não encontrado');
    }

    // SYNC: Cancel linked reservations
    await this.prisma.stockReservation.updateMany({
      where: {
        quoteItemId: itemId,
        status: 'ACTIVE',
      },
      data: {
        status: 'CANCELLED',
      },
    });

    // Delete item
    await this.prisma.quoteItem.delete({
      where: { id: itemId },
    });

    await this.recalculateQuoteTotals(id);

    return this.findOne(id, clinicId);
  }

  async updateItem(
    id: string,
    itemId: string,
    clinicId: string,
    dto: import('./dto/update-quote-item.dto').UpdateQuoteItemDto,
  ) {
    const quote = await this.findOne(id, clinicId);

    if (quote.status !== QuoteStatus.EM_ORCAMENTO) {
      throw new BadRequestException(
        'Apenas orçamentos em rascunho podem ter itens editados',
      );
    }

    const currentItem = quote.items.find((i) => i.id === itemId);
    if (!currentItem) {
      throw new NotFoundException('Item não encontrado');
    }

    // Merge DTO with current values to re-process (need product info etc)
    // We need to re-fetch product to be safe inside processQuoteItem?
    // processQuoteItem expects CreateQuoteItemDto which has specific shape.
    // Let's reconstruct the input for processQuoteItem
    const inputForCalc: CreateQuoteItemDto = {
      productId: currentItem.productId,
      inputArea: dto.inputArea ?? currentItem.inputArea ?? undefined,
      marginPercent:
        dto.marginPercent ?? currentItem.marginPercent ?? undefined,
      quantityBoxes: dto.quantityBoxes ?? currentItem.quantityBoxes,
      unitPriceCents: dto.unitPriceCents ?? currentItem.unitPriceCents,
      discountCents: dto.discountCents ?? currentItem.discountCents,
      discountPercent:
        dto.discountPercent ?? currentItem.discountPercent ?? undefined,
      hideDiscount:
        dto.hideDiscount ?? currentItem.hideDiscount ?? undefined,
      environmentId:
        dto.environmentId !== undefined ? dto.environmentId : currentItem.environmentId,
      preferredLotId:
        dto.preferredLotId !== undefined ? dto.preferredLotId : currentItem.preferredLotId,
      notes: dto.notes !== undefined ? dto.notes : currentItem.notes,
      sequence: dto.sequence !== undefined ? dto.sequence : currentItem.sequence,
    };

    const processed = await this.processQuoteItem(
      clinicId,
      inputForCalc,
      quote.globalMarginPercent ?? undefined,
    );

    // SYNC RESERVATIONS
    // If quantity decreased, we might need to release some reserved stock
    if (processed.quantityBoxes < currentItem.quantityBoxes) {
      const activeReservations = await this.prisma.stockReservation.findMany({
        where: { quoteItemId: itemId, status: 'ACTIVE' },
        orderBy: { quantity: 'asc' }, // Release smaller chunks first or irrelevant?
      });

      const currentlyReserved = activeReservations.reduce(
        (sum, r) => sum + r.quantity,
        0,
      );

      // Our target is to have AT MOST processed.quantityBoxes reserved
      // (We don't want to hold 10 boxes if user now only wants 5)
      if (currentlyReserved > processed.quantityBoxes) {
        let toRelease = currentlyReserved - processed.quantityBoxes;

        for (const res of activeReservations) {
          if (toRelease <= 0) break;

          const canRelease = Math.min(res.quantity, toRelease);

          if (canRelease === res.quantity) {
            // Cancel entire reservation
            await this.prisma.stockReservation.update({
              where: { id: res.id },
              data: { status: 'CANCELLED' },
            });
          } else {
            // Reduce quantity
            await this.prisma.stockReservation.update({
              where: { id: res.id },
              data: { quantity: res.quantity - canRelease },
            });
          }

          toRelease -= canRelease;
        }
      }
    }

    // Update Quote Item
    await this.prisma.quoteItem.update({
      where: { id: itemId },
      data: {
        inputArea: processed.inputArea,
        marginPercent: processed.marginPercent,
        areaWithMargin: processed.areaWithMargin,
        quantityBoxes: processed.quantityBoxes,
        resultingArea: processed.resultingArea,
        unitPriceCents: processed.unitPriceCents,
        discountCents: processed.discountCents,
        discountPercent: processed.discountPercent,
        hideDiscount: processed.hideDiscount,
        totalCents: processed.totalCents,
        preferredLotId: processed.preferredLotId,
        environmentId: processed.environmentId,
        sequence: processed.sequence,
        notes: processed.notes,
      },
    });

    await this.recalculateQuoteTotals(id);

    return this.findOne(id, clinicId);
  }

  async duplicateQuote(id: string, clinicId: string, userId: string) {
    const originalQuote = await this.findOne(id, clinicId);

    // Generate next sequential number
    const lastQuote = await this.prisma.quote.findFirst({
      where: { clinicId },
      orderBy: { number: 'desc' },
      select: { number: true },
    });
    const nextNumber = (lastQuote?.number || 0) + 1;

    // Fetch all current products for the items to update prices
    const productIds = originalQuote.items.map((i) => i.productId);
    const currentProducts = await this.prisma.product.findMany({
      where: { id: { in: productIds }, clinicId },
    });

    const productsMap = new Map(currentProducts.map((p) => [p.id, p]));

    // Re-process items with current prices
    const processedItems = await Promise.all(
      originalQuote.items.map(async (item) => {
        const product = productsMap.get(item.productId);
        if (!product) {
          throw new BadRequestException(
            `Produto ${item.productId} não está mais disponível.`,
          );
        }

        const itemDto: CreateQuoteItemDto = {
          productId: item.productId,
          inputArea: item.inputArea ?? undefined,
          marginPercent: item.marginPercent ?? undefined,
          quantityBoxes: item.quantityBoxes,
          unitPriceCents: product.priceCents ?? item.unitPriceCents,
          discountCents: item.discountCents,
          discountPercent: item.discountPercent ?? undefined,
          hideDiscount: item.hideDiscount ?? undefined,
          environmentId: item.environmentId ?? undefined,
          notes: item.notes ?? undefined,
        };

        return this.processQuoteItem(
          clinicId,
          itemDto,
          originalQuote.globalMarginPercent ?? undefined,
        );
      }),
    );

    const subtotalCents = processedItems.reduce(
      (sum, item) => sum + item.totalCents,
      0,
    );

    let discountCents = originalQuote.discountCents || 0;
    if (originalQuote.discountPercent && originalQuote.discountPercent > 0) {
      discountCents = Math.round(
        subtotalCents * (originalQuote.discountPercent / 100),
      );
    } else {
      discountCents = Math.min(discountCents, subtotalCents);
    }

    const deliveryFee = originalQuote.deliveryFee;
    const totalCents = Math.max(0, subtotalCents - discountCents + deliveryFee);

    const newQuote = await this.prisma.quote.create({
      data: {
        clinicId,
        number: nextNumber,
        customerId: originalQuote.customerId,
        architectId: originalQuote.architectId,
        sellerId: userId,
        status: QuoteStatus.EM_ORCAMENTO,
        validUntil: null,
        subtotalCents,
        discountCents,
        discountPercent: originalQuote.discountPercent,
        globalMarginPercent: originalQuote.globalMarginPercent,
        deliveryFee,
        totalCents,
        notes: originalQuote.notes,
        internalNotes: originalQuote.internalNotes,
        items: {
          create: processedItems.map((pi, index) => ({
            ...pi,
            discountPercent: originalQuote.items[index].discountPercent,
            preferredLotId: null, // explicitamente removemos a reserva de lote
          })),
        },
      },
    });

    return newQuote;
  }
}
