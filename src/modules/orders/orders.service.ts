import {
  Injectable,
  BadRequestException,
  InternalServerErrorException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../core/prisma/prisma.service';
import { SalesScope, filtroDoVendedor } from '../../core/rbac/sales-scope';
import { FinanceService } from '../finance/finance.service';
import {
  OrderStatus,
  PurchaseOrderStatus,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import { DadosDaNotaDto } from './dto/dados-da-nota.dto';
import { situacaoFiscalDoPedido } from '../fiscal/services/nota-do-pedido';
import { normalizarAmbiente } from '../fiscal/services/nexos-status';

import { StockAllocationService } from '../stock/services/stock-allocation.service';
import { StockExitService } from '../stock/stock-exit.service';
import * as xlsx from 'xlsx';

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private financeService: FinanceService,
    private stockAllocationService: StockAllocationService,
    private stockExitService: StockExitService,
  ) {}

  async findAll(
    clinicId: string,
    filters?: { status?: string; customerId?: string },
    scope?: SalesScope,
  ) {
    // quem não vê as vendas de todos enxerga só os pedidos que ele mesmo vendeu
    const where: any = { clinicId, ...filtroDoVendedor(scope) };

    if (filters?.status && filters.status !== 'all') {
      where.status = filters.status;
    }

    if (filters?.customerId) {
      where.customerId = filters.customerId;
    }

    return this.prisma.order.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            name: true,
            phone: true,
          },
        },
        seller: {
          select: {
            id: true,
            name: true,
          },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
          },
        },
        delivery: {
          select: {
            id: true,
            status: true,
            scheduledDate: true,
          },
        },
        stockReservations: {
          include: {
            lot: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(clinicId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, clinicId },
      include: {
        customer: true,
        seller: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        items: {
          include: {
            product: true,
            lot: true,
            reservations: {
              where: { status: 'ACTIVE' },
              include: { lot: true },
            },
          },
        },
        quote: {
          select: {
            id: true,
            number: true,
          },
        },
        delivery: true,
        invoices: true,
        // mais recente primeiro: a nota viva aparece antes da de homologação/recusadas
        fiscalDocuments: { orderBy: { createdAt: 'desc' } },
        payments: true,
        purchaseOrders: {
          select: {
            id: true,
            number: true,
            status: true,
            expectedDate: true,
            supplierName: true,
          },
        },
      },
    });
    if (!order) return order;

    // Situação fiscal no ambiente atual da loja: a tela só oferece "Emitir NF-e" se não houver nota
    // viva nesse ambiente (a de homologação não impede a oficial depois de passar para produção).
    const config = await this.prisma.clinicFiscalConfig.findUnique({
      where: { clinicId },
      select: { environment: true },
    });
    const situacaoFiscal = situacaoFiscalDoPedido(
      order.fiscalDocuments,
      normalizarAmbiente(config?.environment) ?? 'homologacao',
    );
    return { ...order, situacaoFiscal };
  }

  async updateStatus(
    clinicId: string,
    id: string,
    status: OrderStatus,
    userId?: string,
    paymentMethod?: PaymentMethod,
    payments?: Array<{
      method: PaymentMethod;
      amountCents: number;
      installments?: number;
    }>,
  ) {
    const updateData: any = { status };

    // ... truncated by tool instructions, keeping same body till auto-payment
    if (status === OrderStatus.SAIU_PARA_ENTREGA) {
      updateData.fulfillmentStatus = 'OUT_FOR_DELIVERY';
    } else if (status === OrderStatus.PRONTO_PARA_ENTREGA) {
      updateData.fulfillmentStatus = 'READY_FOR_PICKUP';
    } else if (status === OrderStatus.ENTREGUE) {
      updateData.fulfillmentStatus = 'DELIVERED';
      updateData.deliveredAt = new Date();
    } else if (status === OrderStatus.PAGO) {
      updateData.confirmedAt = new Date(); // Semantic mapping: PAGO = confirmed
    }

    // Capture previous status before transaction
    const prevOrder = await this.prisma.order.findUnique({ where: { id } });
    if (!prevOrder) throw new BadRequestException('Pedido não encontrado');
    const previousStatus = prevOrder.status;

    // ---- Guarda de transições (F3) --------------------------------------
    // Não bloqueia o fluxo normal; barra apenas os saltos perigosos.
    if (previousStatus !== status) {
      const paidStates: OrderStatus[] = [
        OrderStatus.PAGO,
        OrderStatus.AGUARDANDO_COMPRA,
        OrderStatus.AGUARDANDO_CHEGADA,
        OrderStatus.AGUARDANDO_REPOSICAO,
        OrderStatus.MATERIAL_RECEBIDO,
        OrderStatus.AGUARDANDO_MATERIAL,
        OrderStatus.EM_SEPARACAO,
        OrderStatus.PRONTO_PARA_RETIRA,
        OrderStatus.PRONTO_PARA_ENTREGA,
        OrderStatus.SAIU_PARA_ENTREGA,
        OrderStatus.ENTREGUE,
      ];
      const deliveryStates: OrderStatus[] = [
        OrderStatus.SAIU_PARA_ENTREGA,
        OrderStatus.ENTREGUE,
      ];

      // 1. Só entrega/despacha pedido que já passou pelo pagamento.
      if (
        deliveryStates.includes(status) &&
        !paidStates.includes(previousStatus)
      ) {
        throw new BadRequestException(
          'O pedido precisa estar pago antes de ser despachado ou entregue.',
        );
      }

      // 2. Pedido já entregue não volta atrás (só pode ser cancelado).
      if (
        previousStatus === OrderStatus.ENTREGUE &&
        status !== OrderStatus.CANCELADO
      ) {
        throw new BadRequestException(
          'Um pedido já entregue não pode voltar para um status anterior.',
        );
      }

      // 3. Pedido cancelado não é reativado por mudança de status.
      if (
        previousStatus === OrderStatus.CANCELADO &&
        status !== OrderStatus.CANCELADO
      ) {
        throw new BadRequestException(
          'Um pedido cancelado não pode ser reativado por mudança de status.',
        );
      }
    }
    // -------------------------------------------------------------------

    // Validação de pagamentos antes de qualquer escrita (F2/F8)
    if (status === OrderStatus.PAGO && payments && payments.length > 0) {
      const sum = payments.reduce((s, p) => s + (p.amountCents || 0), 0);
      const total = prevOrder.totalCents;
      // Bloqueia pagamento acima do total (tolerância de arredondamento).
      // Pagamento parcial é permitido (adiantamento).
      if (sum > total + 2) {
        throw new BadRequestException(
          `A soma dos pagamentos (${sum}) excede o total do pedido (${total}).`,
        );
      }
    }

    // Validation for PRONTO_PARA_ENTREGA
    if (status === OrderStatus.PRONTO_PARA_ENTREGA) {
      if (previousStatus === OrderStatus.CRIADO) {
        throw new BadRequestException(
          'Não é possível marcar como Pronto para Entrega um pedido em Rascunho. Confirme o pedido primeiro.',
        );
      }
      if (previousStatus === OrderStatus.CANCELADO) {
        throw new BadRequestException(
          'Não é possível reativar um pedido Cancelado diretamente para Pronto para Entrega.',
        );
      }

      // Check for pending Purchase Orders
      const pendingPO = await this.prisma.purchaseOrder.findFirst({
        where: {
          salesOrderId: id,
          status: {
            notIn: [
              PurchaseOrderStatus.RECEIVED,
              PurchaseOrderStatus.CANCELLED,
            ],
          },
        },
      });

      if (pendingPO) {
        throw new BadRequestException(
          `Existe um Pedido de Compra (#${pendingPO.number}) vinculado pendente de recebimento completo.`,
        );
      }

      // Check if all items are fully reserved in physical stock
      const checkItems = await this.prisma.orderItem.findMany({
        where: { orderId: id },
        include: {
          product: true,
          reservations: { where: { status: 'ACTIVE' } },
        },
      });

      const unfulfilledItems = checkItems.filter((item) => {
        const reservedQty = item.reservations.reduce(
          (sum, res) => sum + res.quantity,
          0,
        );
        return reservedQty < item.quantityBoxes;
      });

      if (unfulfilledItems.length > 0) {
        const names = unfulfilledItems.map((i) => i.product.name).join(', ');
        throw new BadRequestException(
          `Não é possível marcar como Pronto. Os seguintes itens não possuem estoque reservado suficiente: ${names}`,
        );
      }
    }

    // Transaction to handle cancellations and finance integration
    let result;
    try {
      result = await this.prisma.$transaction(async (tx) => {
        const currentOrder = await tx.order.findUnique({
          where: { id },
          include: { customer: true },
        });

        if (!currentOrder) throw new Error('Pedido não encontrado');

        // 1. Update Order Status
        const order = await tx.order.update({
          where: { id },
          data: updateData,
        });

        // 2. Cancellation Logic
        if (status === OrderStatus.CANCELADO) {
          await tx.stockReservation.updateMany({
            where: { orderId: id, status: 'ACTIVE' },
            data: { status: 'CANCELLED' },
          });
          // Reverte a conta-corrente do cliente (estorna cobrança e pagamentos).
          if (currentOrder.status !== OrderStatus.CANCELADO) {
            await this.financeService.refundOrder(clinicId, id, userId, tx);
          }
        }

        // 3. Finance Integration (Auto-Payment)
        if (
          status === OrderStatus.PAGO &&
          currentOrder.status !== OrderStatus.PAGO
        ) {
          // Lança a COBRANÇA do pedido na conta do cliente ANTES do pagamento,
          // para o saldo fechar em zero (bug A7). Idempotente.
          // Passa `tx`: se qualquer pagamento abaixo falhar, cobrança e
          // pagamentos já criados são desfeitos junto com o status (F1).
          await this.financeService.chargeOrder(clinicId, id, userId, tx);

          // Taxa da maquininha da loja: repassada (cliente paga o acréscimo) ou absorvida (loja recebe menos)
          const pagamentosDoPedido =
            payments && payments.length > 0
              ? payments
              : currentOrder.totalCents > 0
                ? [
                    {
                      method: paymentMethod || 'CASH',
                      amountCents: currentOrder.totalCents,
                      installments: 1,
                    },
                  ]
                : [];
          if (pagamentosDoPedido.length > 0) {
            await this.financeService.registrarPagamentosDoPedido(
              clinicId,
              {
                id,
                number: currentOrder.number,
                customerId: currentOrder.customerId,
              },
              pagamentosDoPedido,
              userId,
              tx,
            );
          }
        }

        return order;
      }, { timeout: 15000 });
    } catch (error: any) {
      console.error('[OrdersService] Error updating order status:', error);
      // Preserva erros de validação/negócio (400/404/...) em vez de mascarar como 500
      if (error instanceof HttpException) {
        throw error;
      }
      throw new InternalServerErrorException(
        `Erro ao atualizar status: ${error.message || error}`,
      );
    }

    // 4. Fulfillment Automation (Auto-Allocation) - MOVED OUTSIDE TRANSACTION
    if (status === OrderStatus.PAGO && previousStatus !== OrderStatus.PAGO) {
      try {
        // Run allocation asynchronously to not block response? No, we want to await but outside transaction.
        await this.stockAllocationService.autoAllocateOrder(
          clinicId,
          id,
          userId,
        );
      } catch (error) {
        console.error('Failed to auto-allocate stock:', error);
        // Non-blocking error for UI flow
      }
    }

    // 5. Stock Exit Automation (Outside Transaction)
    // When order is marked as delivered
    const stockExitTriggerStatuses: OrderStatus[] = [OrderStatus.ENTREGUE];

    const shouldTriggerStockExit =
      stockExitTriggerStatuses.includes(status) &&
      !stockExitTriggerStatuses.includes(previousStatus as OrderStatus);

    if (shouldTriggerStockExit) {
      try {
        const exitDraft = await this.stockExitService.createFromOrder(
          clinicId,
          id,
          userId!,
        );
        await this.stockExitService.confirmExit(
          clinicId,
          exitDraft.id,
          userId!,
        );
        // A saída baixou o estoque físico — as reservas do pedido foram
        // efetivamente consumidas (antes ficavam ACTIVE eternamente,
        // deixando o disponível negativo). Bug A6.
        await this.prisma.stockReservation.updateMany({
          where: { orderId: id, status: 'ACTIVE' },
          data: { status: 'CONSUMED' },
        });
        console.log(
          `[Fulfillment] Auto stock exit created and confirmed for order ${id}`,
        );
      } catch (error) {
        console.error(
          `[Fulfillment] Failed to auto-create stock exit for order ${id}:`,
          error,
        );
      }
    }

    // 6. Finalization Automation (When Delivered)
    if (
      status === OrderStatus.ENTREGUE &&
      previousStatus !== OrderStatus.ENTREGUE
    ) {
      try {
        // 6a. Ensure Fulfillment Status is FULFILLED
        await this.prisma.order.update({
          where: { id },
          data: { fulfillmentStatus: 'DELIVERED' },
        });

        // 6b. Close linked Quote (if any)
        const orderWithQuote = await this.prisma.order.findUnique({
          where: { id },
          select: { quoteId: true },
        });

        if (orderWithQuote?.quoteId) {
          await this.prisma.quote.updateMany({
            where: {
              id: orderWithQuote.quoteId,
              status: { not: 'CONVERTIDO' },
            }, // Use correct enum value
            data: { status: 'CONVERTIDO' },
          });
        }

        // 6c. Close linked Purchase Orders (if strictly linked)
        await this.prisma.purchaseOrder.updateMany({
          where: {
            salesOrderId: id,
            status: { in: ['SENT', 'CONFIRMED', 'PARTIAL'] },
          },
          data: { status: 'RECEIVED', receivedAt: new Date() },
        });
      } catch (error) {
        console.error('Failed to auto-finalize linked documents:', error);
      }
    }

    return result;
  }

  async updateDeliveryInfo(
    clinicId: string,
    id: string,
    data: { deliveryAddress?: string; deliveryDate?: string },
  ) {
    return this.prisma.order.update({
      where: { id },
      data: {
        deliveryAddress: data.deliveryAddress,
        deliveryDate: data.deliveryDate
          ? new Date(data.deliveryDate)
          : undefined,
      },
    });
  }

  /**
   * Dados que vão na NF-e além dos itens (A23): endereço de entrega diferente do cadastro do cliente e volumes.
   * Campo ausente não muda; null apaga. Com entrega, o resumo em `deliveryAddress` acompanha.
   */
  async salvarDadosDaNota(clinicId: string, id: string, dto: DadosDaNotaDto) {
    const pedido = await this.prisma.order.findFirst({
      where: { id, clinicId },
      select: { id: true },
    });
    if (!pedido) throw new NotFoundException('Pedido não encontrado');

    const texto = (v: string | null | undefined) =>
      v === undefined ? undefined : v?.trim() ? v.trim() : null;
    const data: Prisma.OrderUpdateInput = {};
    if (dto.entregaEndereco !== undefined) {
      const e = dto.entregaEndereco;
      if (e === null) {
        data.entregaEndereco = Prisma.DbNull;
      } else {
        const endereco = {
          logradouro: e.logradouro.trim(),
          numero: e.numero?.trim() || 'S/N',
          ...(e.complemento?.trim()
            ? { complemento: e.complemento.trim() }
            : {}),
          bairro: e.bairro.trim(),
          municipio: e.municipio.trim(),
          codigoMunicipio: e.codigoMunicipio,
          uf: e.uf.toUpperCase(),
          cep: e.cep.replace(/\D/g, ''),
          ...(e.cnpjCpf?.replace(/\D/g, '')
            ? { cnpjCpf: e.cnpjCpf.replace(/\D/g, '') }
            : {}),
          ...(e.nome?.trim() ? { nome: e.nome.trim() } : {}),
          ...(e.ie?.trim()
            ? {
                ie:
                  e.ie.trim().toUpperCase() === 'ISENTO'
                    ? 'ISENTO'
                    : e.ie.replace(/\D/g, ''),
              }
            : {}),
        };
        data.entregaEndereco = endereco;
        data.deliveryAddress =
          `${endereco.logradouro}, ${endereco.numero}` +
          (endereco.complemento ? ` - ${endereco.complemento}` : '') +
          ` - ${endereco.bairro}, ${endereco.municipio}/${endereco.uf} - CEP ${endereco.cep}`;
      }
    }
    if (dto.volumesQuantidade !== undefined)
      data.volumesQuantidade = dto.volumesQuantidade || null;
    if (dto.volumesEspecie !== undefined)
      data.volumesEspecie = texto(dto.volumesEspecie);
    if (dto.volumesMarca !== undefined)
      data.volumesMarca = texto(dto.volumesMarca);
    if (dto.pesoBrutoKg !== undefined)
      data.pesoBrutoKg = dto.pesoBrutoKg || null;
    if (dto.pesoLiquidoKg !== undefined)
      data.pesoLiquidoKg = dto.pesoLiquidoKg || null;

    return this.prisma.order.update({
      where: { id },
      data,
      select: {
        id: true,
        deliveryAddress: true,
        entregaEndereco: true,
        volumesQuantidade: true,
        volumesEspecie: true,
        volumesMarca: true,
        pesoBrutoKg: true,
        pesoLiquidoKg: true,
      },
    });
  }

  async getStats(clinicId: string, scope?: SalesScope) {
    const base = { clinicId, ...filtroDoVendedor(scope) };
    const [pending, awaitingStock, ready, delivered, cancelled] =
      await Promise.all([
        this.prisma.order.count({
          where: { ...base, status: OrderStatus.CRIADO },
        }),
        this.prisma.order.count({
          where: {
            ...base,
            status: {
              in: [
                OrderStatus.AGUARDANDO_COMPRA,
                OrderStatus.AGUARDANDO_MATERIAL, // legado/deprecado
                OrderStatus.AGUARDANDO_CHEGADA,
                OrderStatus.MATERIAL_RECEBIDO,
              ],
            },
          },
        }),
        this.prisma.order.count({
          where: { ...base, status: OrderStatus.PRONTO_PARA_ENTREGA },
        }),
        this.prisma.order.count({
          where: { ...base, status: OrderStatus.ENTREGUE },
        }),
        this.prisma.order.count({
          where: { ...base, status: OrderStatus.CANCELADO },
        }),
      ]);

    return {
      pending,
      awaitingStock,
      ready,
      delivered,
      cancelled,
      inProgress: awaitingStock + ready, // Aggregated metric
    };
  }

  async swapReservationLot(
    clinicId: string,
    orderId: string,
    reservationId: string,
    newLotId: string,
    userId?: string,
  ) {
    const reservation = await this.prisma.stockReservation.findFirst({
      where: { id: reservationId, orderId, clinicId, status: 'ACTIVE' },
      include: { lot: true },
    });

    if (!reservation) {
      throw new BadRequestException('Reserva não encontrada ou já inativa');
    }

    // Validate new lot exists and belongs to the same product
    const newLot = await this.prisma.stockLot.findFirst({
      where: { id: newLotId, clinicId },
      include: { reservations: { where: { status: 'ACTIVE' } } },
    });

    if (!newLot) {
      throw new BadRequestException('Lote destino não encontrado');
    }

    if (newLot.productId !== reservation.lot.productId) {
      throw new BadRequestException('O lote destino deve ser do mesmo produto');
    }

    // Check availability in new lot
    const reservedInNewLot = newLot.reservations.reduce(
      (sum: number, r: any) => sum + r.quantity,
      0,
    );
    const availableInNewLot = newLot.quantity - reservedInNewLot;

    if (availableInNewLot < reservation.quantity) {
      throw new BadRequestException(
        `Lote destino só tem ${availableInNewLot} unidades disponíveis (necessário: ${reservation.quantity})`,
      );
    }

    // Execute swap in transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // Cancel old reservation
      await tx.stockReservation.update({
        where: { id: reservationId },
        data: { status: 'CANCELLED' },
      });

      // Create new reservation on the new lot
      const newReservation = await tx.stockReservation.create({
        data: {
          clinicId,
          orderId,
          orderItemId: reservation.orderItemId,
          lotId: newLotId,
          productId: reservation.productId,
          quantity: reservation.quantity,
          status: 'ACTIVE',
          expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        },
        include: { lot: true },
      });

      return newReservation;
    });

    return result;
  }

  async calculateOrderCommissions(clinicId: string, orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId, clinicId },
      include: {
        seller: {
          include: {
            commissionRule: {
              include: { tiers: { orderBy: { minGoalAmount: 'desc' } } },
            },
          },
        },
        quote: {
          include: {
            architect: {
              include: {
                commissionRule: {
                  include: { tiers: { orderBy: { minGoalAmount: 'desc' } } },
                },
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new BadRequestException('Pedido não encontrado');
    }

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    // Define helper to get active rule
    const getActiveRule = async (
      targetType: 'SELLER' | 'ARCHITECT',
      specificRule: any,
    ) => {
      if (specificRule) return specificRule;
      return this.prisma.commissionRule.findFirst({
        where: { clinicId, targetType, isGlobal: true, isActive: true },
        include: { tiers: { orderBy: { minGoalAmount: 'desc' } } },
      });
    };

    // Calculate Seller Commission
    const sellerRule = await getActiveRule(
      'SELLER',
      order.seller?.commissionRule,
    );
    let sellerInfo = null;

    if (sellerRule && order.sellerId) {
      // Get total sales for the month
      const totalSalesAgg = await this.prisma.order.aggregate({
        where: {
          clinicId,
          sellerId: order.sellerId,
          status: {
            in: [
              'PAGO',
              'PRONTO_PARA_ENTREGA',
              'ENTREGUE',
              'SAIU_PARA_ENTREGA',
            ],
          },
          createdAt: { gte: startOfMonth },
        },
        _sum: { totalCents: true },
      });
      const totalSales = totalSalesAgg._sum.totalCents || 0;

      // Find applicable tier
      const applicableTier =
        sellerRule.tiers.find((t: any) => totalSales >= t.minGoalAmount) ||
        sellerRule.tiers[sellerRule.tiers.length - 1];
      const percentage = applicableTier ? applicableTier.commissionRate : 0;
      const commissionValueCents = Math.round(
        order.totalCents * (percentage / 100),
      );

      sellerInfo = {
        name: order.seller.name,
        ruleName: sellerRule.name,
        tierPercentage: percentage,
        commissionValueCents,
        periodTotalSales: totalSales,
      };
    }

    // Calculate Architect Commission
    const architect = order.quote?.architect;
    let architectInfo = null;

    if (architect) {
      const architectRule = await getActiveRule(
        'ARCHITECT',
        architect.commissionRule,
      );
      if (architectRule) {
        // Get total indicated sales for the month
        const totalIndicatedAgg = await this.prisma.order.aggregate({
          where: {
            clinicId,
            quote: { architectId: architect.id },
            status: {
              in: [
                'PAGO',
                'PRONTO_PARA_ENTREGA',
                'ENTREGUE',
                'SAIU_PARA_ENTREGA',
              ],
            },
            createdAt: { gte: startOfMonth },
          },
          _sum: { totalCents: true },
        });
        const totalIndicated = totalIndicatedAgg._sum.totalCents || 0;

        const applicableTier =
          architectRule.tiers.find(
            (t: any) => totalIndicated >= t.minGoalAmount,
          ) || architectRule.tiers[architectRule.tiers.length - 1];
        const percentage = applicableTier ? applicableTier.commissionRate : 0;
        const commissionValueCents = Math.round(
          order.totalCents * (percentage / 100),
        );

        architectInfo = {
          name: architect.name,
          ruleName: architectRule.name,
          tierPercentage: percentage,
          commissionValueCents,
          periodTotalSales: totalIndicated,
        };
      }
    }

    return {
      totalOrderValue: order.totalCents,
      seller: sellerInfo,
      architect: architectInfo,
    };
  }

  async exportToExcel(
    clinicId: string,
    startDate?: string,
    endDate?: string,
    scope?: SalesScope,
  ) {
    const dateFilter: any = {};
    if (startDate) dateFilter.gte = new Date(startDate);
    if (endDate) dateFilter.lte = new Date(endDate);

    const orders = await this.prisma.order.findMany({
      where: {
        clinicId,
        ...filtroDoVendedor(scope),
        createdAt: Object.keys(dateFilter).length > 0 ? dateFilter : undefined,
        status: { notIn: [OrderStatus.CANCELADO, OrderStatus.RASCUNHO] },
      },
      include: {
        customer: { select: { name: true, document: true } },
        seller: { select: { name: true } },
        items: {
          include: {
            product: { select: { name: true, sku: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Formatting data for Excel flat structure
    const data = orders.map((order) => {
      // Create a string of items summarizing product and quantity
      const itemsSummary = order.items
        .map((item) => `${item.quantityBoxes}x ${item.product.name}`)
        .join(' | ');

      return {
        'Nº Pedido': order.number,
        'Data Criação': order.createdAt.toLocaleDateString('pt-BR'),
        'Status Atual': order.status,
        Cliente: order.customer.name,
        'CPF/CNPJ': order.customer.document || '-',
        Vendedor: order.seller?.name || 'Sem vendedor',
        Subtotal: order.subtotalCents / 100,
        Desconto: order.discountCents / 100,
        Frete: order.deliveryFee / 100,
        'Total (R$)': order.totalCents / 100,
        'Qtd. Itens': order.items.length,
        'Resumo Produtos': itemsSummary,
      };
    });

    // Se não houver dados, criar pelo menos o cabeçalho
    if (data.length === 0) {
      data.push({
        'Nº Pedido': '-',
        'Data Criação': '-',
        'Status Atual': '-',
        Cliente: 'Nenhum pedido encontrado no período',
        'CPF/CNPJ': '-',
        Vendedor: '-',
        Subtotal: 0,
        Desconto: 0,
        Frete: 0,
        'Total (R$)': 0,
        'Qtd. Itens': 0,
        'Resumo Produtos': '-',
      } as any);
    }

    const worksheet = xlsx.utils.json_to_sheet(data);
    const workbook = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(workbook, worksheet, 'Faturamento');

    // Return buffer
    const buffer = xlsx.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    return buffer as Buffer;
  }
}
