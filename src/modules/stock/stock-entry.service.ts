import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../../core/prisma/prisma.service';
import { CreateStockEntryDto } from './dto/create-stock-entry.dto';
import { AddStockEntryItemDto } from './dto/add-stock-entry-item.dto';
import { UpdateStockEntryDto } from './dto/update-stock-entry.dto';
import { UpdateStockEntryItemDto } from './dto/update-stock-entry-item.dto';
import {
  Prisma,
  EntryStatus,
  StockMovementType,
  EntryType,
} from '@prisma/client';

import { StockAllocationService } from './services/stock-allocation.service';
import {
  custoDaCaixaCents,
  custoTotalDoItem,
  fiscalParaOProduto,
} from './custo-da-entrada';

@Injectable()
export class StockEntryService {
  constructor(
    private prisma: PrismaService,
    private stockAllocationService: StockAllocationService,
  ) {}

  async createDraft(
    clinicId: string,
    dto: CreateStockEntryDto,
    userId?: string,
  ) {
    let existingEntry = null;

    // Chave vazia vira null: accessKey é UNIQUE, e "" em duas entradas manuais
    // violaria a unicidade (500). null não conflita.
    const accessKey = dto.accessKey?.trim() || null;

    // 1. Check for duplicate by Access Key (Primary)
    if (accessKey) {
      existingEntry = await this.prisma.stockEntry.findUnique({
        where: { accessKey },
      });
    }

    // 2. Fallback: Check for Invoice + Series + Supplier
    if (!existingEntry && dto.invoiceNumber && dto.supplierId) {
      existingEntry = await this.prisma.stockEntry.findFirst({
        where: {
          clinicId,
          invoiceNumber: dto.invoiceNumber,
          series: dto.series,
          supplierId: dto.supplierId,
        },
      });
    }

    // 3. Handle Duplicate / Update Logic
    if (existingEntry) {
      if (existingEntry.clinicId !== clinicId) {
        throw new BadRequestException(
          'Esta nota fiscal já foi importada em outra clínica.',
        );
      }
      if (existingEntry.status !== EntryStatus.DRAFT) {
        throw new BadRequestException(
          `Nota fiscal já importada e com status: ${existingEntry.status === 'CONFIRMED' ? 'CONFIRMADA' : existingEntry.status}. Verifique o histórico.`,
        );
      }

      // Update the existing draft so new/corrected XML data is applied
      // (Re-using the update logic structure)
      return this.prisma.stockEntry.update({
        where: { id: existingEntry.id },
        data: {
          invoiceNumber: dto.invoiceNumber,
          series: dto.series,
          supplierId: dto.supplierId,
          supplierName: dto.supplierName,
          emissionDate: dto.emissionDate ? new Date(dto.emissionDate) : null,
          arrivalDate: dto.arrivalDate ? new Date(dto.arrivalDate) : new Date(),
          notes: dto.notes,

          // --- Fiscal Data ---
          accessKey, // Ensure accessKey is updated if it was missing
          operationNature: dto.operationNature,
          protocol: dto.protocol,
          model: dto.model,

          // --- Totals ---
          calculationBaseICMS: dto.calculationBaseICMS,
          valueICMS: dto.valueICMS,
          calculationBaseICMSST: dto.calculationBaseICMSST,
          valueICMSST: dto.valueICMSST,
          totalProductsValueCents: dto.totalProductsValueCents,
          freightValueCents: dto.freightValueCents,
          insuranceValueCents: dto.insuranceValueCents,
          discountValueCents: dto.discountValueCents,
          otherExpensesValueCents: dto.otherExpensesValueCents,
          totalIPIValueCents: dto.totalIPIValueCents,

          // --- Transport ---
          freightType: dto.freightType,
          carrierName: dto.carrierName,
          carrierDocument: dto.carrierDocument,
          carrierPlate: dto.carrierPlate,
          carrierState: dto.carrierState,

          // --- Volumes ---
          volumeQuantity: dto.volumeQuantity,
          volumeSpecies: dto.volumeSpecies,
          grossWeight: dto.grossWeight,
          netWeight: dto.netWeight,
          installmentsData: dto.installments
            ? (dto.installments as Prisma.JsonArray)
            : Prisma.JsonNull,
        },
      });
    }

    // 4. Create New Entry if no duplicate found
    return this.prisma.stockEntry.create({
      data: {
        clinicId,
        status: EntryStatus.DRAFT,
        type: dto.type || EntryType.INVOICE,
        invoiceNumber: dto.invoiceNumber,
        series: dto.series,
        supplierId: dto.supplierId,
        supplierName: dto.supplierName,
        emissionDate: dto.emissionDate ? new Date(dto.emissionDate) : null,
        arrivalDate: dto.arrivalDate ? new Date(dto.arrivalDate) : new Date(),
        notes: dto.notes,

        // --- Fiscal Data ---
        accessKey,
        operationNature: dto.operationNature,
        protocol: dto.protocol,
        model: dto.model,

        // --- Totals ---
        calculationBaseICMS: dto.calculationBaseICMS,
        valueICMS: dto.valueICMS,
        calculationBaseICMSST: dto.calculationBaseICMSST,
        valueICMSST: dto.valueICMSST,
        totalProductsValueCents: dto.totalProductsValueCents,
        freightValueCents: dto.freightValueCents,
        insuranceValueCents: dto.insuranceValueCents,
        discountValueCents: dto.discountValueCents,
        otherExpensesValueCents: dto.otherExpensesValueCents,
        totalIPIValueCents: dto.totalIPIValueCents,

        // --- Transport ---
        freightType: dto.freightType,
        carrierName: dto.carrierName,
        carrierDocument: dto.carrierDocument,
        carrierPlate: dto.carrierPlate,
        carrierState: dto.carrierState,

        volumeQuantity: dto.volumeQuantity,
        volumeSpecies: dto.volumeSpecies,
        grossWeight: dto.grossWeight,
        netWeight: dto.netWeight,
        installmentsData: dto.installments
          ? (dto.installments as any)
          : Prisma.JsonNull,
      },
    });
  }

  async update(clinicId: string, entryId: string, dto: UpdateStockEntryDto) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status === EntryStatus.CONFIRMED) return entry;

    // Only drafts can be edited. If the status is not DRAFT and not CONFIRMED (e.g., CANCELLED), throw an error.
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException('Apenas rascunhos podem ser editados');

    return this.prisma.stockEntry.update({
      where: { id: entryId },
      data: {
        invoiceNumber: dto.invoiceNumber,
        series: dto.series,
        supplierId: dto.supplierId,
        supplierName: dto.supplierName,
        emissionDate: dto.emissionDate ? new Date(dto.emissionDate) : undefined,
        arrivalDate: dto.arrivalDate ? new Date(dto.arrivalDate) : undefined,
        notes: dto.notes,

        // --- Fiscal Data ---
        accessKey: dto.accessKey === '' ? null : dto.accessKey,
        operationNature: dto.operationNature,
        protocol: dto.protocol,
        model: dto.model,

        // --- Totals ---
        calculationBaseICMS: dto.calculationBaseICMS,
        valueICMS: dto.valueICMS,
        calculationBaseICMSST: dto.calculationBaseICMSST,
        valueICMSST: dto.valueICMSST,
        totalProductsValueCents: dto.totalProductsValueCents,
        freightValueCents: dto.freightValueCents,
        insuranceValueCents: dto.insuranceValueCents,
        discountValueCents: dto.discountValueCents,
        otherExpensesValueCents: dto.otherExpensesValueCents,
        totalIPIValueCents: dto.totalIPIValueCents,

        // --- Transport ---
        freightType: dto.freightType,
        carrierName: dto.carrierName,
        carrierDocument: dto.carrierDocument,
        carrierPlate: dto.carrierPlate,
        carrierState: dto.carrierState,

        volumeQuantity: dto.volumeQuantity,
        volumeSpecies: dto.volumeSpecies,
        grossWeight: dto.grossWeight,
        netWeight: dto.netWeight,
        ...(dto.installments !== undefined && {
          installmentsData: dto.installments
            ? (dto.installments as any)
            : Prisma.JsonNull,
        }),
      },
    });
  }

  async addItem(clinicId: string, entryId: string, dto: AddStockEntryItemDto) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });

    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException('Entrada já confirmada ou cancelada');

    // unitCost é por m² em produto de área: o total multiplica pela cobertura da caixa
    const produto = await this.prisma.product.findFirst({
      where: { id: dto.productId, clinicId },
      select: { boxCoverage: true },
    });
    const item = await this.prisma.stockEntryItem.create({
      data: {
        stockEntryId: entry.id,
        productId: dto.productId,
        quantity: dto.quantity,
        unitCost: dto.unitCost,
        totalCost: custoTotalDoItem(
          dto.quantity,
          dto.unitCost,
          produto?.boxCoverage,
        ),
        lotNumber: dto.lotNumber,
        expirationDate: dto.expirationDate
          ? new Date(dto.expirationDate)
          : null,
        manufacturer: dto.manufacturer,

        // --- Fiscal Data ---
        ncm: dto.ncm,
        cfop: dto.cfop,
        cst: dto.cst,
        cest: dto.cest,
        origin: dto.origin,
        discountValueCents: dto.discountValueCents,
        freightValueCents: dto.freightValueCents,
        insuranceValueCents: dto.insuranceValueCents,
        valueICMS: dto.valueICMS,
        rateICMS: dto.rateICMS,
        valueIPI: dto.valueIPI,
        rateIPI: dto.rateIPI,
        purchaseOrderId: dto.purchaseOrderId,
        purchaseOrderItemId: dto.purchaseOrderItemId,
      },
    });

    await this.updateEntryTotal(entryId);
    return item;
  }

  async updateItem(
    clinicId: string,
    entryId: string,
    itemId: string,
    dto: UpdateStockEntryItemDto,
  ) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException(
        'Apenas rascunhos podem ter itens editados',
      );

    const existingItem = await this.prisma.stockEntryItem.findUnique({
      where: { id: itemId, stockEntryId: entryId },
      include: { product: { select: { boxCoverage: true } } },
    });
    if (!existingItem) throw new NotFoundException('Item não encontrado');

    const newQuantity = dto.quantity ?? existingItem.quantity;
    const newUnitCost =
      dto.unitCost !== undefined ? dto.unitCost : existingItem.unitCost;
    const newTotalCost = custoTotalDoItem(
      newQuantity,
      newUnitCost,
      existingItem.product?.boxCoverage,
    );

    const item = await this.prisma.stockEntryItem.update({
      where: { id: itemId, stockEntryId: entryId },
      data: {
        ...(dto.quantity !== undefined && { quantity: dto.quantity }),
        ...(dto.unitCost !== undefined && { unitCost: dto.unitCost }),
        totalCost: newTotalCost,
        ...(dto.lotNumber !== undefined && { lotNumber: dto.lotNumber }),
        ...(dto.expirationDate !== undefined && {
          expirationDate: dto.expirationDate
            ? new Date(dto.expirationDate)
            : null,
        }),
        ...(dto.manufacturer !== undefined && {
          manufacturer: dto.manufacturer,
        }),
        ...(dto.ncm !== undefined && { ncm: dto.ncm }),
        ...(dto.cfop !== undefined && { cfop: dto.cfop }),
        ...(dto.cst !== undefined && { cst: dto.cst }),
        ...(dto.cest !== undefined && { cest: dto.cest }),
        ...(dto.origin !== undefined && { origin: dto.origin }),
        ...(dto.discountValueCents !== undefined && {
          discountValueCents: dto.discountValueCents,
        }),
        ...(dto.freightValueCents !== undefined && {
          freightValueCents: dto.freightValueCents,
        }),
        ...(dto.insuranceValueCents !== undefined && {
          insuranceValueCents: dto.insuranceValueCents,
        }),
        ...(dto.valueICMS !== undefined && { valueICMS: dto.valueICMS }),
        ...(dto.rateICMS !== undefined && { rateICMS: dto.rateICMS }),
        ...(dto.valueIPI !== undefined && { valueIPI: dto.valueIPI }),
        ...(dto.rateIPI !== undefined && { rateIPI: dto.rateIPI }),
      },
    });

    await this.updateEntryTotal(entryId);
    return item;
  }

  async removeItem(clinicId: string, entryId: string, itemId: string) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });
    if (!entry || entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException('Ação inválida');

    await this.prisma.stockEntryItem.delete({ where: { id: itemId } });
    await this.updateEntryTotal(entryId);
  }

  private async updateEntryTotal(entryId: string) {
    const items = await this.prisma.stockEntryItem.findMany({
      where: { stockEntryId: entryId },
    });
    const total = items.reduce((sum, item) => sum + (item.totalCost || 0), 0);
    await this.prisma.stockEntry.update({
      where: { id: entryId },
      data: { totalValue: total },
    });
  }

  async getEntry(clinicId: string, entryId: string) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
      include: {
        items: {
          include: { product: true },
        },
      },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    return entry;
  }

  async listEntries(clinicId: string, page = 1, limit = 20, status?: string) {
    const skip = (page - 1) * limit;
    const where: any = { clinicId };

    if (status) {
      where.status = status;
    }

    const [data, total] = await this.prisma.$transaction([
      this.prisma.stockEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
        include: { _count: { select: { items: true } } },
      }),
      this.prisma.stockEntry.count({ where }),
    ]);

    return {
      data,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async createFromPurchaseOrder(
    clinicId: string,
    purchaseOrderId: string,
    userId?: string,
  ) {
    // 1. Fetch Purchase Order
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id: purchaseOrderId, clinicId },
      include: { items: true, supplier: true },
    });

    if (!po) throw new NotFoundException('Pedido de Compra não encontrado');
    if (['RECEIVED', 'CANCELLED'].includes(po.status))
      throw new BadRequestException(
        `Este pedido já está com status ${po.status}`,
      );

    // Cobertura (m²/caixa) dos produtos do PC. O `unitPriceCents` do PC é o
    // custo da CAIXA (veio de Product.costCents). O confirmEntry espera o
    // `unitCost` do item POR M² em produto de área (ele multiplica por
    // boxCoverage). Convertemos aqui para não inflar o custo (bug A5).
    const poProductIds = po.items
      .map((i) => i.productId)
      .filter(Boolean) as string[];
    const poProducts = poProductIds.length
      ? await this.prisma.product.findMany({
          where: { id: { in: poProductIds } },
          select: { id: true, boxCoverage: true },
        })
      : [];
    const coverageMap = new Map(
      poProducts.map((p) => [p.id, p.boxCoverage ?? 0]),
    );

    // 2. Create Stock Entry Draft
    return this.prisma.stockEntry.create({
      data: {
        clinicId,
        status: EntryStatus.DRAFT,
        type: EntryType.INVOICE,
        purchaseOrderId: po.id, // Link to PO

        // Copy Supplier Info
        supplierId: po.supplierId,
        supplierName: po.supplierName,

        // Initialize with values
        totalProductsValueCents: po.subtotalCents,
        freightValueCents: po.shippingCents,
        totalValue: po.totalCents / 100, // Legacy float (consider removing eventually)

        // Copy Items
        items: {
          create: po.items
            .filter((item) => item.productId) // Only items with Product ID
            .map((item) => {
              const coverage = coverageMap.get(item.productId!) ?? 0;
              const boxUnitCost = item.unitPriceCents / 100; // custo da caixa
              return {
                product: { connect: { id: item.productId! } },
                // Vínculo com o PC — necessário para o confirmEntry não tratar
                // o item como "avulso" e travar a confirmação (bug B3).
                purchaseOrderId: po.id,
                purchaseOrderItemId: item.id,
                quantity: item.quantityOrdered, // Default to ordered quantity
                // A5: por m² quando o produto é vendido por área.
                unitCost: coverage > 0 ? boxUnitCost / coverage : boxUnitCost,
                totalCost: item.totalCents / 100,
              };
            }),
        },
      },
    });
  }

  // === CRITICAL: CONFIRM ENTRY TRANSACTION ===
  async confirmEntry(
    clinicId: string,
    entryId: string,
    userId: string,
    options?: {
      updateMasterData?: boolean;
      forceConfirm?: boolean;
      justification?: string;
      supervisorEmail?: string;
      supervisorPassword?: string;
    },
  ) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
      include: {
        items: { include: { product: true } },
        purchaseOrder: { include: { items: true } },
      },
    });

    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException('Entrada não está em rascunho');
    if (entry.items.length === 0)
      throw new BadRequestException(
        'A entrada não possui itens. Adicione produtos antes de confirmar.',
      );

    // Mandatory Fields Validation
    if (entry.type === EntryType.INVOICE) {
      const requiredFields = [
        { field: 'invoiceNumber', label: 'Número da Nota' },
        { field: 'series', label: 'Série' },
        { field: 'supplierName', label: 'Fornecedor' },
        { field: 'totalProductsValueCents', label: 'Valor Total dos Produtos' },
        { field: 'operationNature', label: 'Natureza da Operação' },
        { field: 'emissionDate', label: 'Data de Emissão' },
      ];

      const missingFields = requiredFields
        .filter((req) => {
          const val = entry[req.field as keyof typeof entry];
          return val === null || val === undefined || val === '';
        })
        .map((req) => req.label);

      if (missingFields.length > 0) {
        throw new BadRequestException(
          `Campos obrigatórios faltando para confirmar a nota fiscal: ${missingFields.join(', ')}`,
        );
      }
    }
    // if (!entry.arrivalDate) throw new BadRequestException('Data de Chegada é obrigatória para confirmar.'); // arrivalDate often defaults to now if missing, but let's be strict if user asked for it.
    // Actually, createDraft defaults arrivalDate to new Date() if missing. So checks might pass always unless explicitly null.
    // Let's check anyway.
    if (!entry.arrivalDate)
      throw new BadRequestException(
        'Informe a Data de Chegada para confirmar.',
      );

    // Pre-load PO Items to check divergences
    const linkedPoItemIds = entry.items
      .map((i: any) => i.purchaseOrderItemId)
      .filter(Boolean) as string[];
    let poItemsMap = new Map<string, any>();
    if (linkedPoItemIds.length > 0) {
      const poItems = await this.prisma.purchaseOrderItem.findMany({
        where: { id: { in: linkedPoItemIds } },
      });
      poItemsMap = new Map(poItems.map((p) => [p.id, p]));
    }

    // Divergence Check (Price & Quantity)
    const divergences: string[] = [];
    const quantityDivergences: string[] = [];

    // Custo da CAIXA da NF: mesma fórmula usada ao atualizar Product.costCents.
    // `unitCost` é por m² em produto de área (boxCoverage > 0), senão já é da caixa.
    const entryBoxCents = (item: any): number => {
      const cov = item.product?.boxCoverage ?? 0;
      return cov > 0
        ? Math.round((item.unitCost || 0) * cov * 100)
        : Math.round((item.unitCost || 0) * 100);
    };

    // Legacy Header PO check
    if (entry.purchaseOrder && linkedPoItemIds.length === 0) {
      for (const item of entry.items) {
        const poItem = entry.purchaseOrder.items.find(
          (pi) => pi.productId === item.productId,
        );
        if (poItem) {
          const entryCents = entryBoxCents(item);
          const poCents = poItem.unitPriceCents;
          if (entryCents !== poCents) {
            divergences.push(
              `Produto ${item.product.name} - Pedido: R$ ${(poCents / 100).toFixed(2).replace('.', ',')} | NF: R$ ${(entryCents / 100).toFixed(2).replace('.', ',')}`,
            );
          }
        }
      }
    }

    // Item-level PO check
    for (const item of entry.items) {
      const poItem = poItemsMap.get((item as any).purchaseOrderItemId || '');
      if (poItem) {
        // Price Check (custo da caixa vs custo da caixa)
        const entryCents = entryBoxCents(item);
        const poCents = poItem.unitPriceCents;
        if (entryCents !== poCents) {
          divergences.push(
            `Produto ${item.product.name} - Pedido: R$ ${(poCents / 100).toFixed(2).replace('.', ',')} | NF: R$ ${(entryCents / 100).toFixed(2).replace('.', ',')}`,
          );
        }

        // Quantity Check (Divergência Positiva)
        if (poItem.quantityReceived + item.quantity > poItem.quantityOrdered) {
          quantityDivergences.push(
            `Produto ${item.product.name} - Pedido: ${poItem.quantityOrdered} | Recebido Total: ${poItem.quantityReceived + item.quantity} (Excesso de ${poItem.quantityReceived + item.quantity - poItem.quantityOrdered})`,
          );
        }
      } else if (linkedPoItemIds.length > 0 || entry.purchaseOrderId) {
        // Item avulso em uma nota vinculada a pedido
        divergences.push(
          `Item Avulso: O produto ${item.product.name} não faz parte do pedido de compra, mas foi incluído na nota.`,
        );
      }
    }

    if (divergences.length > 0 || quantityDivergences.length > 0) {
      if (!options?.forceConfirm) {
        throw new BadRequestException({
          message:
            'Divergência detectada entre o pedido de compra e a nota fiscal.',
          divergences: [...divergences, ...quantityDivergences],
          code: 'PO_DIVERGENCE',
        });
      }

      if (!options?.justification) {
        throw new BadRequestException(
          'Justificativa é obrigatória para aprovar divergência de preços.',
        );
      }

      let authorizedUserId = userId;
      let authorizedBySupervisor = false;

      // Check current user role
      const currentUser = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          clinicUsers: { where: { clinicId }, include: { role: true } },
        },
      });
      const currentUserRole = currentUser?.clinicUsers[0]?.role?.key;
      let isAuthorized =
        currentUser?.isSuperAdmin ||
        currentUserRole === 'ADMIN' ||
        currentUserRole === 'MANAGER';

      // Check supervisor override
      if (
        !isAuthorized &&
        options?.supervisorEmail &&
        options?.supervisorPassword
      ) {
        const supervisor = await this.prisma.user.findUnique({
          where: { email: options.supervisorEmail },
          include: {
            clinicUsers: { where: { clinicId }, include: { role: true } },
          },
        });

        if (!supervisor || !supervisor.isActive) {
          throw new UnauthorizedException(
            'Supervisor não encontrado ou inativo.',
          );
        }

        const isPasswordValid = await bcrypt.compare(
          options.supervisorPassword,
          supervisor.password,
        );
        if (!isPasswordValid) {
          throw new UnauthorizedException('Senha do supervisor incorreta.');
        }

        const supervisorRole = supervisor.clinicUsers[0]?.role?.key;
        if (
          !supervisor.isSuperAdmin &&
          supervisorRole !== 'ADMIN' &&
          supervisorRole !== 'MANAGER'
        ) {
          throw new ForbiddenException(
            'O usuário informado não possui nível de Gerente ou Administrador.',
          );
        }

        isAuthorized = true;
        authorizedUserId = supervisor.id;
        authorizedBySupervisor = true;
      }

      if (!isAuthorized) {
        throw new ForbiddenException(
          'Apenas Gerentes ou Administradores podem aprovar divergências de preço ou quantidade.',
        );
      }

      // Append justification to notes
      entry.notes =
        `${entry.notes || ''}\n[Aprovação de Divergência]: ${options.justification}${authorizedBySupervisor ? ` (Autorizado por Supervisor: ${options.supervisorEmail})` : ''}`.trim();

      // Create Audit Log
      await this.prisma.auditLog.create({
        data: {
          clinicId,
          userId: authorizedUserId,
          action: 'UPDATE',
          entity: 'StockEntry',
          entityId: entry.id,
          message: 'Aprovação de Divergência de Pedido de Compra',
          details: {
            justification: options.justification,
            divergences: [...divergences, ...quantityDivergences],
            authorizedBySupervisor,
          },
        },
      });
    }
    // Buscar CFOP/CST padrão da loja para usar ao atualizar master data
    const fiscalConfig = await this.prisma.clinicFiscalConfig.findUnique({
      where: { clinicId },
    });
    const defaultCfop = fiscalConfig?.defaultCfop || null;
    const defaultCst = fiscalConfig?.defaultCst || null;

    // Pre-load all products to avoid N+1 queries in the loop
    const productIds = entry.items.map((i) => i.productId);
    const productsMaster = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: {
        id: true,
        boxCoverage: true,
        cfop: true,
        cst: true,
        costCents: true,
        ncm: true,
        cest: true,
        origin: true,
      },
    });
    const productMap = new Map(productsMaster.map((p) => [p.id, p]));

    // Saldo em mãos por produto ANTES desta entrada — base do custo médio ponderado móvel
    const onHandGrouped = await this.prisma.stockLot.groupBy({
      by: ['productId'],
      where: { clinicId, productId: { in: productIds } },
      _sum: { quantity: true },
    });
    const onHandMap = new Map<string, number>(
      onHandGrouped.map((g) => [g.productId, g._sum.quantity ?? 0]),
    );

    // Start Transaction
    const result = await this.prisma.$transaction(async (tx) => {
      // 1. Mark Entry as CONFIRMED
      const confirmedEntry = await tx.stockEntry.update({
        where: { id: entryId },
        data: {
          status: EntryStatus.CONFIRMED,
          confirmedAt: new Date(),
          confirmedBy: userId,
          notes: entry.notes,
          hasPriceDivergence:
            divergences.length > 0 || quantityDivergences.length > 0,
        },
      });

      const affectedPurchaseOrders = new Set<string>();

      // 2. Process each item
      for (const item of entry.items) {
        let lotId = null;

        // 2a. Handle Lot (Create or Find)
        // Use defaults if missing to ensure stock is always credited
        const finalLotNumber = item.lotNumber || 'PADRAO';
        // Default expiration: NULL if not provided (for non-perishable items like tiles)
        const finalExpirationDate = item.expirationDate || null;

        // Always proceed with Lot logic
        const existingLot = await tx.stockLot.findFirst({
          where: {
            clinicId,
            productId: item.productId,
            lotNumber: finalLotNumber,
          },
        });

        if (existingLot) {
          // Update existing lot
          await tx.stockLot.update({
            where: { id: existingLot.id },
            data: { quantity: { increment: item.quantity } },
          });
          lotId = existingLot.id;
        } else {
          // Create new lot
          const newLot = await tx.stockLot.create({
            data: {
              clinicId,
              productId: item.productId,
              lotNumber: finalLotNumber,
              expirationDate: finalExpirationDate as Date, // Cast to satisfy Prisma types (it allows null)
              quantity: item.quantity,
            },
          });
          lotId = newLot.id;
        }

        // 2b. Create Stock Movement (Ledger)
        await tx.stockMovement.create({
          data: {
            clinicId,
            productId: item.productId,
            type: StockMovementType.IN,
            quantity: item.quantity,
            lotId: lotId,
            invoiceNumber: entry.invoiceNumber,
            supplier: entry.supplierName,
            stockEntryId: entry.id, // Link to entry document
            batchId: entry.id, // Group items from same operation
            reason: `Entrada: ${entry.type} #${entry.invoiceNumber || entry.id}`,
          },
        });

        // 2c. Update Product Cost (Custo Médio Ponderado Móvel) and Fiscal Data
        const prod = productMap.get(item.productId);
        const coverage = prod?.boxCoverage ?? 0;

        let finalCostCents: number | undefined;
        if (item.unitCost) {
          // Custo da NF, normalizado para "custo da caixa" em centavos
          // (item.unitCost é por m² em produto de área; senão já é da caixa/unidade)
          const entryCostCents = custoDaCaixaCents(item.unitCost, coverage);

          const prevQty = onHandMap.get(item.productId) ?? 0;
          const prevCost = prod?.costCents ?? 0;

          if (prevQty > 0 && prevCost > 0) {
            // média ponderada entre o saldo em mãos e a quantidade que está entrando
            finalCostCents = Math.round(
              (prevQty * prevCost + item.quantity * entryCostCents) /
                (prevQty + item.quantity),
            );
          } else {
            // sem saldo (ou sem custo anterior): a entrada define o custo
            finalCostCents = entryCostCents;
          }

          // reflete o novo saldo/custo para eventuais itens seguintes do mesmo produto
          onHandMap.set(item.productId, prevQty + item.quantity);
          if (prod) prod.costCents = finalCostCents;
        }

        const updateData: Prisma.ProductUpdateInput = { updatedAt: new Date() };
        if (finalCostCents !== undefined) {
          updateData.costCents = finalCostCents;
        }

        // Dados fiscais da nota: preenche o que o produto não tem (NCM, CEST, origem); com "substituir"
        // (updateMasterData), o da nota troca o que já estava. Antes só atualizava com a opção marcada.
        const fiscal = fiscalParaOProduto(
          { ncm: prod?.ncm, cest: prod?.cest, origin: prod?.origin },
          { ncm: item.ncm, cest: item.cest, origin: item.origin },
          !!options?.updateMasterData,
        );
        Object.assign(updateData, fiscal);
        if (prod) Object.assign(prod, fiscal);

        if (options?.updateMasterData) {
          // NUNCA usamos o CFOP/CST do fornecedor, usamos o padrão da loja de revenda
          if (!prod?.cfop && defaultCfop) {
            updateData.cfop = defaultCfop;
          }
          if (!prod?.cst && defaultCst) {
            updateData.cst = defaultCst;
          }
        }

        if (Object.keys(updateData).length > 1) {
          await tx.product.update({
            where: { id: item.productId },
            data: updateData,
          });
        }

        // 2d. Update PurchaseOrderItem if linked
        if (
          (item as any).purchaseOrderItemId &&
          (item as any).purchaseOrderId
        ) {
          await tx.purchaseOrderItem.update({
            where: { id: (item as any).purchaseOrderItemId },
            data: { quantityReceived: { increment: item.quantity } },
          });
          affectedPurchaseOrders.add((item as any).purchaseOrderId);
        }
      }

      // 3. Complete Purchase Order if applicable (Item level logic)
      for (const poId of affectedPurchaseOrders) {
        // Find all items of this PO to see if it's fully received
        const poItems = await tx.purchaseOrderItem.findMany({
          where: { purchaseOrderId: poId },
        });

        const isFullyReceived = poItems.every(
          (pi) => pi.quantityReceived >= pi.quantityOrdered,
        );

        await tx.purchaseOrder.update({
          where: { id: poId },
          data: {
            status: isFullyReceived ? 'RECEIVED' : 'PARTIAL',
            receivedAt: isFullyReceived ? new Date() : undefined,
          },
        });
      }

      // Legacy Header level PO (if any entry has only header purchaseOrderId but no items linked)
      if (entry.purchaseOrderId && affectedPurchaseOrders.size === 0) {
        await tx.purchaseOrder.update({
          where: { id: entry.purchaseOrderId },
          data: {
            status: 'RECEIVED',
            receivedAt: new Date(),
          },
        });
      }

      // 4. Create Accounts Payable (Expenses) from Installments if any
      if (entry.installmentsData && Array.isArray(entry.installmentsData)) {
        for (const installment of entry.installmentsData as any[]) {
          // Parse or validate the values
          const dVenc = installment.dueDate
            ? new Date(installment.dueDate)
            : new Date();
          const val =
            typeof installment.value === 'number'
              ? installment.value
              : parseFloat(installment.value || '0');
          if (val > 0) {
            await tx.expense.create({
              data: {
                clinicId,
                description: `NFe ${entry.invoiceNumber || entry.id} - Parc. ${installment.number || '01'}`,
                amountCents: Math.round(val * 100),
                dueDate: dVenc,
                status: 'PENDING',
                type: 'SUPPLIER',
                stockEntryId: entry.id,
                purchaseOrderId: entry.purchaseOrderId || null,
              },
            });
          }
        }
      }

      return confirmedEntry;
    });

    // 3. Trigger Auto-Allocation for waiting orders (Outside Transaction)
    if (entry && entry.items) {
      // Collect unique product IDs from entry items
      const productIds = [...new Set(entry.items.map((i) => i.productId))];

      // Fire and forget (or await but don't fail confirm based on allocation errors)
      try {
        await this.stockAllocationService.processStockArrival(
          clinicId,
          productIds,
          userId,
        );
      } catch (error) {
        console.error('Failed to trigger processStockArrival:', error);
      }
    }

    // 4. Removed redundant PO update logic here since it's already handled transactionally above

    return result;
  }

  async cancelEntry(clinicId: string, entryId: string) {
    // Only if DRAFT
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException(
        'Esta entrada já foi processada e não pode ser cancelada. Realize um ajuste de estoque se necessário.',
      );

    return this.prisma.stockEntry.update({
      where: { id: entryId },
      data: { status: EntryStatus.CANCELED },
    });
  }

  async deleteEntry(clinicId: string, entryId: string) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id: entryId, clinicId },
    });
    if (!entry) throw new NotFoundException('Entrada não encontrada');
    if (entry.status !== EntryStatus.DRAFT)
      throw new BadRequestException(
        'Não é possível excluir uma entrada já confirmada.',
      );

    return this.prisma.stockEntry.delete({ where: { id: entryId } });
  }
}
