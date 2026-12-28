'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/api'; // Ensure this exists
import { formatDocument, formatPhone } from '@/lib/masks';
import {
    Package,
    Search,
    Filter,
    Eye,
    Truck,
    CheckCircle,
    Clock,
    XCircle,
    MapPin,
    Calendar,
    User,
    FileText,
    DollarSign,
    Download,
    CreditCard,
    Wallet,
    Edit,
    Receipt,
    AlertTriangle
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { useOrders } from '@/hooks/useOrders';
import { EscopoVendasAviso } from '@/components/auth/escopo-vendas-aviso';
import { FastInputModal } from './components/FastInputModal';
import { FiscalReviewModal } from './components/FiscalReviewModal';
import { DadosDaNotaCard } from './components/DadosDaNotaCard';
import { GerarBoletosDialog } from './components/GerarBoletosDialog';
import { TaxaMaquininha, valoresDoPagamento } from '@/lib/taxas-maquininha';
import { NOME_METODO } from '@/components/pagamentos/taxas-maquininha-card';
import { NfeStatusExtras } from './components/CancelNfeDialog';
import { TransferirVendaBotao } from '@/components/vendas/transferir-venda-botao';

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
    CRIADO: { label: 'Novo / Pendente', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
    RASCUNHO: { label: 'Rascunho', color: 'bg-gray-100 text-gray-800', icon: FileText },
    AGUARDANDO_PAGAMENTO: { label: 'Aguardando Pagamento', color: 'bg-yellow-50 text-yellow-700', icon: DollarSign },
    PAGO: { label: 'Pago / Confirmado', color: 'bg-blue-100 text-blue-800', icon: CheckCircle },
    AGUARDANDO_COMPRA: { label: 'Aguardando Compra', color: 'bg-orange-100 text-orange-800', icon: Package },
    AGUARDANDO_CHEGADA: { label: 'Aguardando Chegada', color: 'bg-indigo-100 text-indigo-800', icon: Truck },
    AGUARDANDO_MATERIAL: { label: 'Aguardando Material', color: 'bg-orange-100 text-orange-800', icon: Package },
    EM_SEPARACAO: { label: 'Em Separação', color: 'bg-blue-50 text-blue-600', icon: Package },
    MATERIAL_RECEBIDO: { label: 'Material Recebido', color: 'bg-blue-100 text-blue-800', icon: Package },
    AGUARDANDO_REPOSICAO: { label: 'Aguard. Reposição', color: 'bg-red-100 text-red-800', icon: AlertTriangle },
    PRONTO_PARA_RETIRA: { label: 'Pronto p/ Retirada', color: 'bg-green-100 text-green-800', icon: CheckCircle },
    PRONTO_PARA_ENTREGA: { label: 'Pronto p/ Entrega', color: 'bg-green-100 text-green-800', icon: CheckCircle },
    SAIU_PARA_ENTREGA: { label: 'Saiu p/ Entrega', color: 'bg-purple-100 text-purple-800', icon: Truck },
    ENTREGUE: { label: 'Entregue', color: 'bg-gray-100 text-gray-800', icon: Truck },
    CANCELADO: { label: 'Cancelado', color: 'bg-red-100 text-red-800', icon: XCircle },
};

const fulfillmentStatusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
    PENDING: { label: 'Pendente', color: 'bg-gray-100 text-gray-600', icon: Clock },
    AWAITING_STOCK: { label: 'Aguardando Estoque', color: 'bg-orange-100 text-orange-800', icon: Package },
    AWAITING_PICKING: { label: 'Aguardando Separação', color: 'bg-yellow-100 text-yellow-800', icon: Package },
    IN_PICKING: { label: 'Em Separação', color: 'bg-blue-100 text-blue-800', icon: Package },
    READY_FOR_PICKUP: { label: 'Pronto p/ Retirada', color: 'bg-green-100 text-green-800', icon: CheckCircle },
    OUT_FOR_DELIVERY: { label: 'Saiu p/ Entrega', color: 'bg-purple-100 text-purple-800', icon: Truck },
    DELIVERED: { label: 'Entregue', color: 'bg-gray-800 text-white', icon: Truck },
    RETURNED: { label: 'Devolvido', color: 'bg-red-100 text-red-800', icon: XCircle },
    PARTIALLY_FULFILLED: { label: 'Parcialmente Atendido', color: 'bg-teal-100 text-teal-800', icon: CheckCircle },
};

function formatCurrency(cents: number): string {
    return new Intl.NumberFormat('pt-BR', {
        style: 'currency',
        currency: 'BRL'
    }).format(cents / 100);
}

function formatDate(dateStr: string): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('pt-BR');
}

// L8: campos "date-only" (entrega, previsão de chegada, vencimento) são gravados
// como meia-noite UTC — formatar em UTC p/ não exibir o dia anterior no fuso local.
function formatDateOnly(dateStr?: string | null): string {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export default function OrdersPage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const queryClient = useQueryClient();
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('all');
    const [selectedOrder, setSelectedOrder] = useState<any | null>(null);
    const [activeTab, setActiveTab] = useState<'details' | 'finance'>('details');
    const [isEditingDelivery, setIsEditingDelivery] = useState(false);
    const [deliveryEditDate, setDeliveryEditDate] = useState('');
    const [isEmitting, setIsEmitting] = useState(false);
    const [isConfirmingPayment, setIsConfirmingPayment] = useState(false);

    // Split payment state
    const [splitPayments, setSplitPayments] = useState<Array<{ method: string; amountCents: number; installments: number }>>([]);
    const [paymentDraft, setPaymentDraft] = useState({ method: 'PIX', amountCents: 0, installments: 1 });
    const [paymentDraftAmountInputValue, setPaymentDraftAmountInputValue] = useState('');

    // Fast Input Fiscal State
    const [missingFiscalProducts, setMissingFiscalProducts] = useState<any[]>([]);
    const [isFastInputModalOpen, setIsFastInputModalOpen] = useState(false);
    const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);

    useEffect(() => {
        if (isConfirmingPayment && selectedOrder) {
            setSplitPayments([]);
            setPaymentDraft({ method: 'PIX', amountCents: selectedOrder.totalCents, installments: 1 });
            setPaymentDraftAmountInputValue((selectedOrder.totalCents / 100).toFixed(2));
        }
    }, [isConfirmingPayment, selectedOrder]);

    const { data: commissionsData, isLoading: isLoadingCommissions } = useQuery({
        queryKey: ['order-commissions', selectedOrder?.id],
        queryFn: async () => {
            if (!selectedOrder?.id) return null;
            const res = await api.get(`/orders/${selectedOrder.id}/commissions`);
            return res.data;
        },
        enabled: !!selectedOrder?.id && activeTab === 'finance'
    });

    const totalPaid = splitPayments.reduce((sum, p) => sum + p.amountCents, 0);
    const remainingToPay = (selectedOrder?.totalCents || 0) - totalPaid;

    // Taxas da maquininha da loja: mostram, antes de confirmar, quanto o cliente paga e quanto a loja recebe
    const { data: taxasMaquininha = [] } = useQuery<TaxaMaquininha[]>({
        queryKey: ['taxas-maquininha'],
        queryFn: async () => (await api.get('/pagamentos/taxas')).data,
        enabled: isConfirmingPayment,
        staleTime: 60_000,
    });
    const valoresAdicionados = splitPayments.map((p) => valoresDoPagamento(taxasMaquininha, p.method, p.installments, p.amountCents));
    const totalCobrado = valoresAdicionados.reduce((s, v) => s + v.cobradoCents, 0);
    const totalAcrescimo = valoresAdicionados.reduce((s, v) => s + v.acrescimoCents, 0);
    const totalLiquido = valoresAdicionados.reduce((s, v) => s + v.liquidoCents, 0);
    const valoresRascunho = valoresDoPagamento(taxasMaquininha, paymentDraft.method, paymentDraft.installments, paymentDraft.amountCents);
    const descricaoTaxa = (v: ReturnType<typeof valoresDoPagamento>) =>
        !v.taxa || !v.taxaCents
            ? null
            : v.acrescimoCents > 0
              ? `Taxa ${v.taxa.percentual.toLocaleString('pt-BR')}% repassada: cliente paga ${formatCurrency(v.cobradoCents)} (acréscimo ${formatCurrency(v.acrescimoCents)})`
              : `Taxa ${v.taxa.percentual.toLocaleString('pt-BR')}% absorvida: loja recebe ${formatCurrency(v.liquidoCents)}`;

    const handleAddPayment = () => {
        if (paymentDraft.amountCents <= 0) {
            toast.error('O valor deve ser maior que zero.');
            return;
        }
        if (paymentDraft.amountCents > remainingToPay) {
            toast.error('O valor não pode ser maior que o saldo devedor.');
            return;
        }
        setSplitPayments([...splitPayments, { ...paymentDraft }]);
        
        const newRemaining = remainingToPay - paymentDraft.amountCents;
        setPaymentDraft({
            method: 'PIX',
            amountCents: newRemaining,
            installments: 1
        });
        setPaymentDraftAmountInputValue((newRemaining / 100).toFixed(2));
    };

    const handleRemovePayment = (index: number) => {
        const newPayments = [...splitPayments];
        const removed = newPayments.splice(index, 1)[0];
        setSplitPayments(newPayments);
        
        const newDraftAmount = paymentDraft.amountCents + removed.amountCents;
        setPaymentDraft(prev => ({ ...prev, amountCents: newDraftAmount }));
        setPaymentDraftAmountInputValue((newDraftAmount / 100).toFixed(2));
    };

    const handleEmitFiscalClick = () => {
        setIsReviewModalOpen(true);
    };

    const handleEmitFiscal = async () => {
        if (!displayOrder?.id) return;
        setIsEmitting(true);
        try {
            const response = await api.post(`/fiscal/emit/${displayOrder.id}`);
            toast.success('Nota Fiscal enviada para processamento!');
            // Refresh details to show new status
            refetchDetails();
        } catch (error: any) {
            console.error('Erro ao emitir nota:', error);
            if (error.response?.data?.code === 'MISSING_FISCAL_DATA') {
                setMissingFiscalProducts(error.response.data.products || []);
                setIsFastInputModalOpen(true);
            } else {
                toast.error(error.response?.data?.message || 'Erro ao emitir Nota Fiscal');
            }
        } finally {
            setIsEmitting(false);
        }
    };

    // Baixa XML/DANFE via proxy autenticado do ERP (o NexosFiscal não expõe mais /storage público).
    // <a href> não manda o token, então buscamos como blob e forçamos o download.
    const openFiscalFile = async (fiscalDocId: string, kind: 'xml' | 'danfe') => {
        try {
            const resp = await api.get(`/fiscal/documents/${fiscalDocId}/${kind}`, {
                responseType: 'blob',
            });
            const disposition = resp.headers?.['content-disposition'] || '';
            const match = disposition.match(/filename="?([^"]+)"?/);
            const filename = match?.[1] || `nota.${kind === 'xml' ? 'xml' : 'pdf'}`;
            const url = window.URL.createObjectURL(resp.data);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', filename);
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            setTimeout(() => window.URL.revokeObjectURL(url), 60_000);
        } catch (error: any) {
            toast.error(
                error.response?.data?.message ||
                    `Não foi possível baixar o ${kind.toUpperCase()}.`,
            );
        }
    };

    const handleExportExcel = async () => {
        try {
            const query = new URLSearchParams();
            const response = await api.get(`/orders/export/excel?${query.toString()}`, {
                responseType: 'blob'
            });

            // Create blob link to download
            const url = window.URL.createObjectURL(new Blob([response.data]));
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', 'pedidos.xlsx');
            document.body.appendChild(link);
            link.click();
            link.parentNode?.removeChild(link);
            window.URL.revokeObjectURL(url);

            toast.success('Excel exportado com sucesso!');
        } catch (error) {
            console.error('Erro ao exportar excel:', error);
            toast.error('Erro ao exportar arquivo Excel.');
        }
    };

    useEffect(() => {
        const id = searchParams.get('id');
        if (id && !selectedOrder) {
            setSelectedOrder({ id });
        }
    }, [searchParams]);

    // Fetch Orders
    const { data: orders = [], isLoading } = useQuery({
        queryKey: ['orders'],
        queryFn: async () => {
            const response = await api.get('/orders');
            return response.data;
        }
    });

    // Fetch Selected Order Details (Enriched)
    const { data: orderDetails, isLoading: isLoadingDetails, refetch: refetchDetails } = useQuery({
        queryKey: ['order', selectedOrder?.id],
        queryFn: async () => {
            if (!selectedOrder?.id) return null;
            const response = await api.get(`/orders/${selectedOrder.id}`);
            return response.data;
        },
        enabled: !!selectedOrder?.id,
        // Enquanto houver nota fiscal em processamento, o resultado real chega
        // via webhook (assíncrono). Faz polling curto só nesse período.
        refetchInterval: (query) => {
            const docs = query.state.data?.fiscalDocuments as Array<{ status?: string; cancelRequestedAt?: string | null }> | undefined;
            // também enquanto um cancelamento aguarda a SEFAZ (a nota segue APPROVED até o webhook)
            const pending = docs?.some((d) =>
                ['PROCESSING', 'DRAFT', 'PENDING'].includes((d.status || '').toUpperCase()) || Boolean(d.cancelRequestedAt),
            );
            return pending ? 3000 : false;
        },
        refetchIntervalInBackground: false,
    });

    // Use enriched details if available, otherwise fallback to list data
    const displayOrder = orderDetails || selectedOrder;

    // Uma nota viva por pedido em cada ambiente: o servidor diz se pode emitir no ambiente atual da loja
    // (nota de homologação não impede a oficial depois de passar para produção; recusada permite reemitir).
    const situacaoFiscal = displayOrder?.situacaoFiscal as
        | { ambienteDaLoja: 'homologacao' | 'producao'; podeEmitir: boolean; soTemNotaDeTeste: boolean }
        | undefined;
    const podeEmitirNota = situacaoFiscal
        ? situacaoFiscal.podeEmitir
        : (!displayOrder?.fiscalDocuments || displayOrder.fiscalDocuments.length === 0 ||
            displayOrder.fiscalDocuments.every((d: any) => ['REJEITADO', 'REJECTED', 'ERROR', 'CANCELLED', 'CANCELADO'].includes(String(d.status).toUpperCase())));
    const rotuloEmitirNota = situacaoFiscal?.soTemNotaDeTeste
        ? 'Emitir NF-e oficial'
        : displayOrder?.fiscalDocuments?.length > 0 ? 'Emitir de novo' : 'Emitir Nota';

    // Fetch Invoices for Selected Order
    const { data: invoices = [], refetch: refetchInvoices } = useQuery({
        queryKey: ['invoices', selectedOrder?.id],
        queryFn: async () => {
            if (!selectedOrder?.id) return [];
            const response = await api.get(`/finance/orders/${selectedOrder.id}/invoices`);
            return response.data;
        },
        enabled: !!selectedOrder?.id && activeTab === 'finance'
    });

    const [gerandoBoletos, setGerandoBoletos] = useState(false);

    // Update Order Status Mutation
    const updateStatusMutation = useMutation({
        mutationFn: async ({ status, paymentMethod, payments }: { status: string, paymentMethod?: string, payments?: any[] }) => {
            await api.patch(`/orders/${selectedOrder.id}/status`, { status, paymentMethod, payments });
        },
        onSuccess: (data, variables) => {
            toast.success('Status atualizado com sucesso!');
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            // Update selected order locally
            setSelectedOrder((prev: any) => prev ? { ...prev, status: variables.status } : null);
            refetchDetails();
            setIsConfirmingPayment(false);
        },
        onError: (error: any) => {
            const msg = error.response?.data?.message || 'Erro ao atualizar status';
            toast.error(msg);
        }
    });

    // Update Delivery Mutation
    const updateDeliveryMutation = useMutation({
        mutationFn: async (date: string) => {
            await api.patch(`/orders/${selectedOrder.id}/delivery`, { deliveryDate: date });
        },
        onSuccess: () => {
            toast.success('Data de entrega atualizada com sucesso!');
            queryClient.invalidateQueries({ queryKey: ['orders'] });
            refetchDetails();
            setIsEditingDelivery(false);
        },
        onError: (error: any) => {
            const msg = error.response?.data?.message || 'Erro ao atualizar data de entrega';
            toast.error(msg);
        }
    });

    // --- Stock Exit Logic ---
    const { createExit } = useOrders();
    const [isCreatingExit, setIsCreatingExit] = useState(false);

    const handleCreateExit = () => {
        if (!confirm('Gerar saída de estoque para este pedido?')) return;
        setIsCreatingExit(true);
        createExit.mutate(selectedOrder.id, {
            onSuccess: (data: any) => {
                toast.success('Saída de estoque criada! Redirecionando...');
                router.push(`/dashboard/estoque/saidas/${data.id}`);
            },
            onError: (err: any) => {
                setIsCreatingExit(false);
                toast.error(err.response?.data?.message || 'Erro ao gerar saída.');
            }
        });
    };

    const filteredOrders = orders.filter((order: any) => {
        const matchesSearch =
            order.customer.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            order.number.toString().includes(searchTerm);
        const matchesStatus = statusFilter === 'all' || order.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const stats = {
        pending: orders.filter((o: any) => o.status === 'CRIADO').length,
        awaitingStock: orders.filter((o: any) => ['AGUARDANDO_COMPRA', 'AGUARDANDO_MATERIAL'].includes(o.status)).length,
        inProgress: orders.filter((o: any) => ['PAGO'].includes(o.status)).length,
        ready: orders.filter((o: any) => o.status === 'PRONTO_PARA_ENTREGA').length,
        delivered: orders.filter((o: any) => o.status === 'ENTREGUE').length,
    };

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Pedidos</h1>
                    <p className="text-gray-500">Gerencie os pedidos de venda</p>
                    <div className="mt-2"><EscopoVendasAviso assunto="vendas: orçamentos, pedidos e entregas" /></div>
                </div>
                <div className="flex gap-3">
                    <Button onClick={handleExportExcel} variant="outline" className="gap-2">
                        <Download className="w-4 h-4" />
                        Exportar Excel
                    </Button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-yellow-100 rounded-lg">
                            <Clock className="h-5 w-5 text-yellow-600" />
                        </div>
                        <div>
                            <p className="text-sm text-yellow-600">Pendentes</p>
                            <p className="text-2xl font-bold text-yellow-700">{stats.pending}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-orange-50 border border-orange-200 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-orange-100 rounded-lg">
                            <Package className="h-5 w-5 text-orange-600" />
                        </div>
                        <div>
                            <p className="text-sm text-orange-600">Aguardando Estoque</p>
                            <p className="text-2xl font-bold text-orange-700">{stats.awaitingStock}</p>
                        </div>
                    </div>
                </div>
                {/* ... other stats ... */}
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-100 rounded-lg">
                            <Package className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                            <p className="text-sm text-blue-600">Em Andamento</p>
                            <p className="text-2xl font-bold text-blue-700">{stats.inProgress}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-green-50 border border-green-200 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-100 rounded-lg">
                            <CheckCircle className="h-5 w-5 text-green-600" />
                        </div>
                        <div>
                            <p className="text-sm text-green-600">Prontos p/ Retirada</p>
                            <p className="text-2xl font-bold text-green-700">{stats.ready}</p>
                        </div>
                    </div>
                </div>
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                    <div className="flex items-center gap-3">
                        <div className="p-2 bg-gray-100 rounded-lg">
                            <Truck className="h-5 w-5 text-gray-600" />
                        </div>
                        <div>
                            <p className="text-sm text-gray-600">Entregues</p>
                            <p className="text-2xl font-bold text-gray-700">{stats.delivered}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="flex flex-col md:flex-row gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                        type="text"
                        placeholder="Buscar por cliente ou número do pedido..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                </div>
                <div className="flex items-center gap-2">
                    <Filter className="h-4 w-4 text-gray-400" />
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="all">Todos os Status</option>
                        <option value="PENDING">Pendente</option>
                        <option value="AWAITING_STOCK">Aguardando Estoque</option>
                        <option value="PARTIAL_READY">Pronto Parcial</option>
                        <option value="CONFIRMED">Confirmado</option>
                        <option value="IN_SEPARATION">Em Separação</option>
                        <option value="READY">Pronto</option>
                        <option value="DELIVERED">Entregue</option>
                        <option value="CANCELLED">Cancelado</option>
                    </select>
                </div>
            </div>

            {/* Orders Table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px]">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Pedido</th>
                            <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Cliente</th>
                            <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Logística</th>
                            <th className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Entrega</th>
                            <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                            <th className="text-right px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wider">Ações</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200">
                        {isLoading ? (
                            <tr><td colSpan={6} className="text-center py-4">Carregando...</td></tr>
                        ) : filteredOrders.map((order: any) => {
                            const status = statusConfig[order.status] || statusConfig['PENDING'];
                            const StatusIcon = status.icon;
                            return (
                                <tr key={order.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4">
                                        <div className="flex items-center gap-3">
                                            <div className="p-2 bg-blue-50 rounded-lg">
                                                <FileText className="h-5 w-5 text-blue-600" />
                                            </div>
                                            <div>
                                                <p className="font-semibold text-gray-900">
                                                    #{order.number?.toString().padStart(4, '0')}
                                                </p>
                                                <p className="text-sm text-gray-500">
                                                    {formatDate(order.createdAt)}
                                                </p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <div>
                                            <p className="font-medium text-gray-900">{order.customer?.name}</p>
                                            <p className="text-sm text-gray-500">{formatDocument(order.customer?.document)}</p>
                                        </div>
                                    </td>
                                    <td className="px-6 py-4">
                                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${status.color}`}>
                                            <StatusIcon className="h-4 w-4" />
                                            {status.label}
                                        </span>
                                    </td>
                                    <td className="px-6 py-4">
                                        {(() => {
                                            const fStatus = fulfillmentStatusConfig[order.fulfillmentStatus] || fulfillmentStatusConfig['PENDING'];
                                            const FIcon = fStatus.icon;
                                            return (
                                                <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium ${fStatus.color}`}>
                                                    <FIcon className="h-3 w-3" />
                                                    {fStatus.label}
                                                </span>
                                            );
                                        })()}
                                    </td>
                                    <td className="px-6 py-4">
                                        {order.deliveryDate ? (
                                            <div className="flex items-center gap-2 text-sm">
                                                <Calendar className="h-4 w-4 text-gray-400" />
                                                <span>{formatDateOnly(order.deliveryDate)}</span>
                                            </div>
                                        ) : (
                                            <span className="text-sm text-gray-400">Retirada</span>
                                        )}
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <p className="font-semibold text-gray-900">
                                            {formatCurrency(order.totalCents)}
                                        </p>
                                    </td>
                                    <td className="px-6 py-4 text-right">
                                        <button
                                            onClick={() => { setSelectedOrder(order); setActiveTab('details'); }}
                                            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                                            title="Ver detalhes"
                                        >
                                            <Eye className="h-4 w-4 text-gray-600" />
                                        </button>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
              </div>
            </div>

            {/* Order Details Modal */}
            {selectedOrder && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                    <div className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b border-gray-200">
                            {isLoadingDetails && !orderDetails ? (
                                <div className="text-center py-4">Carregando detalhes...</div>
                            ) : (
                                <div className="flex justify-between items-start mb-4">
                                    <div>
                                        <h2 className="text-xl font-bold text-gray-900">
                                            Pedido #{displayOrder.number?.toString().padStart(4, '0')}
                                        </h2>
                                        <p className="text-gray-500">
                                            Criado em {formatDate(displayOrder.createdAt)}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => { setSelectedOrder(null); router.replace('/dashboard/pedidos'); }}
                                        className="p-2 hover:bg-gray-100 rounded-lg"
                                    >
                                        <XCircle className="h-5 w-5 text-gray-500" />
                                    </button>
                                </div>
                            )}
                            {/* Tabs */}
                            <div className="flex border-b">
                                <button
                                    className={`px-4 py-2 font-medium text-sm ${activeTab === 'details' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
                                    onClick={() => setActiveTab('details')}
                                >
                                    Detalhes
                                </button>
                                <button
                                    className={`px-4 py-2 font-medium text-sm ${activeTab === 'finance' ? 'border-b-2 border-blue-600 text-blue-600' : 'text-gray-500'}`}
                                    onClick={() => setActiveTab('finance')}
                                >
                                    Financeiro
                                </button>
                            </div>
                        </div>

                        <div className="p-6 space-y-6">
                            {activeTab === 'details' ? (
                                <>
                                    {/* Status */}
                                    <div className="flex items-center gap-3">
                                        <span className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium ${statusConfig[displayOrder.status]?.color}`}>
                                            {statusConfig[displayOrder.status]?.label}
                                        </span>
                                        {/* Fulfillment Badge in Details */}
                                        {displayOrder.fulfillmentStatus && (
                                            <span className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-medium ${fulfillmentStatusConfig[displayOrder.fulfillmentStatus]?.color || 'bg-gray-100'}`}>
                                                {fulfillmentStatusConfig[displayOrder.fulfillmentStatus]?.label || displayOrder.fulfillmentStatus}
                                            </span>
                                        )}
                                    </div>

                                    {/* Customer Info */}
                                    <div className="bg-gray-50 rounded-xl p-4">
                                        <h3 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                                            <User className="h-4 w-4" />
                                            Cliente
                                        </h3>
                                        <div className="space-y-1 text-sm">
                                            <p><strong>{displayOrder.customer?.name}</strong></p>
                                            <p className="text-gray-600">{formatDocument(displayOrder.customer?.document)}</p>
                                        </div>
                                    </div>

                                    {/* Delivery Info */}
                                    <div className="bg-gray-50 rounded-xl p-4">
                                        <div className="flex justify-between items-center mb-3">
                                            <h3 className="font-medium text-gray-900 flex items-center gap-2">
                                                <Truck className="h-4 w-4" />
                                                Entrega
                                            </h3>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => {
                                                    setDeliveryEditDate(displayOrder.deliveryDate ? new Date(displayOrder.deliveryDate).toISOString().split('T')[0] : '');
                                                    setIsEditingDelivery(true);
                                                }}
                                            >
                                                <Edit className="h-4 w-4 text-blue-600" />
                                            </Button>
                                        </div>

                                        {isEditingDelivery ? (
                                            <div className="flex gap-2 items-center">
                                                <input
                                                    type="date"
                                                    value={deliveryEditDate}
                                                    onChange={(e) => setDeliveryEditDate(e.target.value)}
                                                    className="border rounded px-2 py-1 text-sm"
                                                />
                                                <Button size="sm" onClick={() => updateDeliveryMutation.mutate(deliveryEditDate)}>
                                                    Salvar
                                                </Button>
                                                <Button size="sm" variant="ghost" onClick={() => setIsEditingDelivery(false)}>
                                                    Cancelar
                                                </Button>
                                            </div>
                                        ) : (
                                            <div className="space-y-1 text-sm">
                                                <p>
                                                    <span className="text-gray-500">Previsão: </span>
                                                    <strong>{displayOrder.deliveryDate ? formatDateOnly(displayOrder.deliveryDate) : 'Não informada'}</strong>
                                                </p>
                                                <p>
                                                    <span className="text-gray-500">Endereço: </span>
                                                    {displayOrder.deliveryAddress || 'Retirada na loja'}
                                                </p>
                                            </div>
                                        )}
                                    </div>

                                    {/* Dados que vão na NF-e: entrega em outro endereço e volumes (A23) */}
                                    <DadosDaNotaCard pedido={displayOrder} aoSalvar={() => refetchDetails()} />

                                    {/* Purchase Orders (Back-to-Order) */}
                                    {displayOrder.purchaseOrders && displayOrder.purchaseOrders.length > 0 && (
                                        <div className="bg-blue-50 border border-blue-100 rounded-xl p-4">
                                            <h3 className="font-medium text-blue-900 mb-3 flex items-center gap-2">
                                                <Package className="h-4 w-4" />
                                                Rastreio de Compras (Back-to-Order)
                                            </h3>
                                            <div className="space-y-2">
                                                {displayOrder.purchaseOrders.map((po: any) => (
                                                    <div key={po.id} className="bg-white p-3 rounded-lg text-sm border border-blue-100">
                                                        <div className="flex justify-between mb-1">
                                                            <span className="font-bold text-blue-800">Pedido Compra #{po.number}</span>
                                                            <span className="text-xs font-mono bg-blue-100 text-blue-800 px-2 py-0.5 rounded">
                                                                {po.status}
                                                            </span>
                                                        </div>
                                                        <p className="text-gray-600">Fornecedor: {po.supplierName}</p>
                                                        <p className="text-gray-600">
                                                            Chegada Prevista: {po.expectedDate ? formatDateOnly(po.expectedDate) : 'Indefinido'}
                                                        </p>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Fiscal Info (NFe) */}
                                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                        <div className="flex justify-between items-center mb-3">
                                            <h3 className="font-medium text-slate-900 flex items-center gap-2">
                                                <FileText className="h-4 w-4" />
                                                Nota Fiscal
                                            </h3>
                                            {podeEmitirNota && (
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={handleEmitFiscalClick}
                                                    disabled={isEmitting || ['CRIADO', 'RASCUNHO', 'AGUARDANDO_PAGAMENTO', 'CANCELADO'].includes(displayOrder.status)}
                                                    title={['CRIADO', 'RASCUNHO', 'AGUARDANDO_PAGAMENTO', 'CANCELADO'].includes(displayOrder.status) ? 'O pedido deve estar pago/confirmado para emitir NFe' : ''}
                                                >
                                                    {isEmitting ? 'Emitindo...' : rotuloEmitirNota}
                                                </Button>
                                            )}
                                        </div>

                                        {situacaoFiscal?.soTemNotaDeTeste && (
                                            <div className="mb-3 rounded-lg bg-blue-50 border border-blue-100 p-2 text-xs text-blue-800">
                                                A loja já emite em <strong>produção</strong>. A nota abaixo é de <strong>homologação</strong> (teste,
                                                sem valor fiscal) e fica guardada; emita a <strong>NF-e oficial</strong> deste pedido.
                                            </div>
                                        )}

                                        {displayOrder.fiscalDocuments && displayOrder.fiscalDocuments.length > 0 ? (
                                            <div className="space-y-2">
                                                {displayOrder.fiscalDocuments.map((doc: any) => (
                                                    <div key={doc.id} className="bg-white p-3 rounded-lg text-sm border border-slate-200">
                                                        <div className="flex justify-between items-start mb-2">
                                                            <div>
                                                                <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-xs font-semibold uppercase tracking-wide
                                                                    ${doc.status === 'APROVADO' || doc.status === 'aprovado' || doc.status === 'APPROVED' ? 'bg-green-100 text-green-700' :
                                                                        doc.status === 'REJEITADO' || doc.status === 'rejeitado' || doc.status === 'REJECTED' ? 'bg-red-100 text-red-700' :
                                                                            'bg-yellow-100 text-yellow-700'
                                                                    }`}>
                                                                    {doc.status}
                                                                </span>
                                                                {doc.number && <span className="ml-2 text-gray-600 font-mono">{doc.serie ? `Série ${doc.serie} · ` : ''}Nº {doc.number}</span>}
                                                            </div>
                                                            <div className="flex gap-2">
                                                                {(doc.xmlUrl || (doc.uuid && ['APPROVED', 'APROVADO'].includes((doc.status || '').toUpperCase()))) && (
                                                                    <button type="button" onClick={() => openFiscalFile(doc.id, 'xml')} className="text-blue-600 hover:text-blue-800 text-xs flex items-center gap-1">
                                                                        XML
                                                                    </button>
                                                                )}
                                                                {(doc.danfeUrl || (doc.uuid && ['APPROVED', 'APROVADO'].includes((doc.status || '').toUpperCase()))) && (
                                                                    <button type="button" onClick={() => openFiscalFile(doc.id, 'danfe')} className="text-blue-600 hover:text-blue-800 text-xs flex items-center gap-1">
                                                                        PDF
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {doc.errorMessage && (
                                                            <div className="mt-2 bg-red-50 text-red-700 p-2 rounded text-xs">
                                                                <strong>Erro:</strong> {doc.errorMessage}
                                                            </div>
                                                        )}

                                                        <NfeStatusExtras doc={doc} onChanged={refetchDetails} />

                                                        <div className="mt-1 text-xs text-gray-400">
                                                            Chave: {doc.key || '-'}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <p className="text-sm text-gray-500 italic">Nenhuma nota fiscal emitida.</p>
                                        )}
                                    </div>

                                    {/* ── Allocation Panel ── */}
                                    {displayOrder.fulfillmentStatus && displayOrder.fulfillmentStatus !== 'PENDING' && (
                                        <div className="bg-amber-50 border border-amber-100 rounded-xl p-4">
                                            <h3 className="font-medium text-amber-900 mb-3 flex items-center gap-2">
                                                <Package className="h-4 w-4" />
                                                Alocação de Estoque
                                            </h3>
                                            <div className="space-y-2">
                                                {displayOrder.items?.map((item: any) => {
                                                    const reservations = item.reservations || [];
                                                    const reservedQty = reservations.reduce((s: number, r: any) => s + r.quantity, 0);
                                                    const needed = item.quantityBoxes;
                                                    const isFullyReserved = reservedQty >= needed;
                                                    const hasReservation = reservations.length > 0;

                                                    return (
                                                        <div key={`alloc-${item.id}`} className="bg-white p-3 rounded-lg border border-amber-100">
                                                            <div className="flex justify-between items-start">
                                                                <div className="flex-1">
                                                                    <p className="font-medium text-sm">{item.product?.name}</p>
                                                                    <p className="text-xs text-gray-500">{needed} caixas necessárias</p>
                                                                </div>
                                                                {isFullyReserved ? (
                                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 text-green-800 flex items-center gap-1">
                                                                        <CheckCircle className="h-3 w-3" /> Alocado
                                                                    </span>
                                                                ) : hasReservation ? (
                                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-800">
                                                                        Parcial ({reservedQty}/{needed})
                                                                    </span>
                                                                ) : (
                                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                                                                        Sem reserva
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {reservations.map((res: any) => (
                                                                <div key={res.id} className="mt-2 flex items-center justify-between text-xs bg-gray-50 p-2 rounded">
                                                                    <div>
                                                                        <span className="font-mono text-blue-700">{res.lot?.lotNumber}</span>
                                                                        {res.lot?.shade && <span className="ml-2 text-gray-600">Ton: {res.lot.shade}</span>}
                                                                        {res.lot?.caliber && <span className="ml-2 text-gray-600">Cal: {res.lot.caliber}</span>}
                                                                        <span className="ml-2 text-gray-500">({res.quantity} cx)</span>
                                                                    </div>
                                                                    <div className="flex items-center gap-2">
                                                                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px]">Auto</span>
                                                                        <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-6 text-xs text-amber-700 hover:text-amber-900 px-2"
                                                                            onClick={async () => {
                                                                                // Fetch available lots for this product
                                                                                try {
                                                                                    const resp = await api.get(`/stock/products/${item.productId}`);
                                                                                    const lots = resp.data?.lots?.filter((l: any) => l.id !== res.lotId && l.quantity > 0) || [];
                                                                                    if (lots.length === 0) {
                                                                                        toast.error('Não há outros lotes disponíveis para este produto');
                                                                                        return;
                                                                                    }
                                                                                    // Show lot picker via prompt (simple approach)
                                                                                    const lotOptions = lots.map((l: any, i: number) =>
                                                                                        `${i + 1}. ${l.lotNumber} (${l.quantity} cx${l.shade ? `, Ton: ${l.shade}` : ''}${l.caliber ? `, Cal: ${l.caliber}` : ''})`
                                                                                    ).join('\n');
                                                                                    const choice = prompt(`Selecione o novo lote:\n\n${lotOptions}\n\nDigite o número:`);
                                                                                    if (!choice) return;
                                                                                    const idx = parseInt(choice) - 1;
                                                                                    if (idx < 0 || idx >= lots.length) {
                                                                                        toast.error('Opção inválida');
                                                                                        return;
                                                                                    }
                                                                                    const newLot = lots[idx];
                                                                                    await api.patch(`/orders/${displayOrder.id}/reservations/${res.id}/swap-lot`, { newLotId: newLot.id });
                                                                                    toast.success(`Lote trocado para ${newLot.lotNumber}`);
                                                                                    queryClient.invalidateQueries({ queryKey: ['order', displayOrder.id] });
                                                                                } catch (err: any) {
                                                                                    toast.error(err?.response?.data?.message || 'Erro ao trocar lote');
                                                                                }
                                                                            }}
                                                                        >
                                                                            Trocar Lote
                                                                        </Button>
                                                                    </div>
                                                                </div>
                                                            ))}

                                                            {!hasReservation && (
                                                                <p className="mt-2 text-xs text-red-600">
                                                                    {displayOrder.fulfillmentStatus === 'AWAITING_STOCK'
                                                                        ? '⏳ Aguardando chegada de estoque'
                                                                        : displayOrder.fulfillmentStatus === 'AWAITING_PICKING'
                                                                            ? '⚠️ Estoque fragmentado em múltiplos lotes — alocação manual necessária'
                                                                            : 'Sem estoque disponível'}
                                                                </p>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {/* Items */}
                                    <div>
                                        <h3 className="font-medium text-gray-900 mb-3">Itens do Pedido</h3>
                                        <div className="space-y-2">
                                            {displayOrder.items?.map((item: any, idx: number) => (
                                                <div key={idx} className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                                                    <div>
                                                        <p className="font-medium">{item.product?.name || 'Produto'}</p>
                                                        <p className="text-sm text-gray-500">
                                                            {item.product?.sku || ''}
                                                            {item.product?.format && <span className="ml-2 text-blue-600">• {item.product.format}</span>}
                                                            {item.product?.line && <span className="ml-1 text-gray-400">• {item.product.line}</span>}
                                                        </p>
                                                        <p className="text-xs text-gray-400">
                                                            {item.quantityBoxes} caixas
                                                        </p>
                                                    </div>
                                                    <p className="font-medium">{formatCurrency(item.totalCents)}</p>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </>
                            ) : (
                                /* Finance Tab */
                                <div className="space-y-6">
                                    <div className="flex justify-between items-center">
                                        <h3 className="font-medium text-gray-900 flex items-center gap-2">
                                            <DollarSign className="h-5 w-5" />
                                            Boletos e Faturas
                                        </h3>
                                        <Button
                                            onClick={() => setGerandoBoletos(true)}
                                            disabled={(invoices as { status: string }[]).some((inv) => inv.status === 'PENDING')}
                                            title={(invoices as { status: string }[]).some((inv) => inv.status === 'PENDING') ? 'Já há boletos em aberto para este pedido' : undefined}
                                            size="sm"
                                        >
                                            Gerar boletos (a prazo)
                                        </Button>
                                        {displayOrder && (
                                            <GerarBoletosDialog
                                                aberto={gerandoBoletos}
                                                aoFechar={() => setGerandoBoletos(false)}
                                                pedido={{ id: displayOrder.id, number: displayOrder.number, totalCents: displayOrder.totalCents }}
                                                aoGerar={() => refetchInvoices()}
                                            />
                                        )}
                                    </div>
                                    
                                    {/* Payments Section */}
                                    <div className="flex justify-between items-center mt-6">
                                        <h3 className="font-medium text-gray-900 flex items-center gap-2">
                                            <Wallet className="h-5 w-5" />
                                            Pagamentos Realizados
                                        </h3>
                                    </div>
                                    
                                    {!displayOrder.payments || displayOrder.payments.length === 0 ? (
                                        <div className="text-center py-8 text-gray-500 border-2 border-dashed rounded-xl">
                                            <Wallet className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                            <p>Nenhum pagamento fracionado registrado para este pedido.</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {displayOrder.payments.map((p: any, idx: number) => (
                                                <div key={idx} className="border rounded-lg p-4 flex justify-between items-center bg-white shadow-sm">
                                                    <div>
                                                        <p className="font-bold text-gray-900">{formatCurrency(p.amountCents)}</p>
                                                        <p className="text-sm text-gray-500">
                                                            {p.method === 'CREDIT_CARD' ? 'Cartão de Crédito' :
                                                             p.method === 'DEBIT_CARD' ? 'Cartão de Débito' :
                                                             p.method === 'PIX' ? 'PIX' :
                                                             p.method === 'CASH' ? 'Dinheiro' :
                                                             p.method === 'BOLETO' ? 'Boleto' : p.method}
                                                            {p.installments > 1 && ` (${p.installments}x)`}
                                                        </p>
                                                        <div className="mt-1">
                                                            <span className="text-xs px-2 py-1 rounded-full bg-green-100 text-green-800">
                                                                Confirmado
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="text-right space-y-0.5">
                                                        <p className="text-xs text-gray-400">{formatDate(p.createdAt)}</p>
                                                        {/* Taxa da maquininha: bruto (acima), taxa e líquido */}
                                                        {p.taxaCents > 0 && (
                                                            <>
                                                                <p className="text-xs text-gray-600 tabular-nums">
                                                                    Taxa {p.taxaPercentual != null ? `${Number(p.taxaPercentual).toLocaleString('pt-BR')}% ` : ''}
                                                                    {p.taxaRepassada ? '(repassada)' : '(absorvida)'}: {formatCurrency(p.taxaCents)}
                                                                </p>
                                                                {p.acrescimoCents > 0 && (
                                                                    <p className="text-xs text-gray-600 tabular-nums">Acréscimo pago pelo cliente: {formatCurrency(p.acrescimoCents)}</p>
                                                                )}
                                                                <p className="text-xs font-medium text-gray-800 tabular-nums">
                                                                    Líquido para a loja: {formatCurrency(p.liquidoCents ?? p.amountCents - p.taxaCents)}
                                                                </p>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                    
                                    <h3 className="font-medium text-gray-900 flex items-center gap-2 mt-8">
                                        <DollarSign className="h-5 w-5" />
                                        Boletos Adicionais
                                    </h3>

                                    {invoices.length === 0 ? (
                                        <div className="text-center py-8 text-gray-500 border-2 border-dashed rounded-xl">
                                            <CreditCard className="h-8 w-8 mx-auto mb-2 opacity-50" />
                                            <p>Nenhuma fatura gerada para este pedido.</p>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {invoices.map((inv: any) => (
                                                <div key={inv.id} className="border rounded-lg p-4 flex justify-between items-center">
                                                    <div>
                                                        <p className="font-bold text-gray-900">{formatCurrency(inv.amountCents)}</p>
                                                        <p className="text-sm text-gray-500">Vence em {formatDateOnly(inv.dueDate)}</p>
                                                        <div className="mt-1">
                                                            <span className={`text-xs px-2 py-1 rounded-full ${inv.status === 'PAID' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                                                                {inv.status === 'PAID' ? 'Pago' : 'Pendente'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    <div className="flex gap-2">
                                                        {inv.pdfUrl && (
                                                            <Button variant="outline" size="sm" asChild>
                                                                <a href={inv.pdfUrl} target="_blank" rel="noopener noreferrer">
                                                                    <Download className="h-4 w-4 mr-1" />
                                                                    PDF
                                                                </a>
                                                            </Button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Internal Commissions Panel */}
                                    <div className="mt-8 pt-6 border-t border-gray-200">
                                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                                            <h3 className="font-medium text-slate-900 flex items-center gap-2 mb-4">
                                                <DollarSign className="h-4 w-4 text-slate-500" />
                                                Dados de Comissão (Interno)
                                            </h3>
                                            
                                            {isLoadingCommissions ? (
                                                <div className="text-sm text-slate-500 py-2">Calculando comissões...</div>
                                            ) : commissionsData ? (
                                                <div className="space-y-4">
                                                    {/* Seller Commission */}
                                                    {commissionsData.seller && (
                                                        <div className="flex justify-between items-center bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                                                            <div>
                                                                <p className="font-medium text-sm text-slate-900">Vendedor: {commissionsData.seller.name}</p>
                                                                <p className="text-xs text-slate-500">
                                                                    Regra: {commissionsData.seller.ruleName} ({commissionsData.seller.tierPercentage}%)
                                                                    <span className="block mt-0.5">Vendas no período: {formatCurrency(commissionsData.seller.periodTotalSales)}</span>
                                                                </p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="font-bold text-slate-900">{formatCurrency(commissionsData.seller.commissionValueCents)}</p>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {/* Architect Commission */}
                                                    {commissionsData.architect && (
                                                        <div className="flex justify-between items-center bg-white p-3 rounded-lg border border-slate-200 shadow-sm">
                                                            <div>
                                                                <p className="font-medium text-sm text-slate-900">Arquiteto: {commissionsData.architect.name}</p>
                                                                <p className="text-xs text-slate-500">
                                                                    Regra: {commissionsData.architect.ruleName} ({commissionsData.architect.tierPercentage}%)
                                                                    <span className="block mt-0.5">Indicações no período: {formatCurrency(commissionsData.architect.periodTotalSales)}</span>
                                                                </p>
                                                            </div>
                                                            <div className="text-right">
                                                                <p className="font-bold text-slate-900">{formatCurrency(commissionsData.architect.commissionValueCents)}</p>
                                                            </div>
                                                        </div>
                                                    )}

                                                    {!commissionsData.seller && !commissionsData.architect && (
                                                        <p className="text-xs text-slate-500 italic">Nenhuma regra de comissão aplicável a este pedido.</p>
                                                    )}
                                                </div>
                                            ) : (
                                                <div className="text-sm text-red-500 py-2">Erro ao carregar os dados de comissão.</div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Totals (Always visible) */}
                            <div className="border-t pt-4 space-y-2 mt-4">
                                {/* O3: quebra de subtotal / desconto / frete quando houver — antes só aparecia o Total */}
                                {(() => {
                                    const discount = displayOrder.discountCents || 0;
                                    const freight = displayOrder.deliveryFee || 0;
                                    const subtotal = displayOrder.subtotalCents || 0;
                                    if (discount <= 0 && freight <= 0) return null;
                                    return (
                                        <div className="space-y-1 text-sm text-gray-600">
                                            <div className="flex justify-between">
                                                <span>Subtotal</span>
                                                <span>{formatCurrency(subtotal)}</span>
                                            </div>
                                            {discount > 0 && (
                                                <div className="flex justify-between text-green-600">
                                                    <span>Desconto</span>
                                                    <span>- {formatCurrency(discount)}</span>
                                                </div>
                                            )}
                                            {freight > 0 && (
                                                <div className="flex justify-between">
                                                    <span>Taxa de entrega</span>
                                                    <span>+ {formatCurrency(freight)}</span>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })()}
                                <div className="flex justify-between text-lg font-bold">
                                    <span>Total</span>
                                    <span>{displayOrder.totalCents ? formatCurrency(displayOrder.totalCents) : '-'}</span>
                                </div>
                            </div>

                            {/* Actions */}
                            <div className="flex flex-wrap gap-3 pt-4">
                                {displayOrder.status === 'CRIADO' && (
                                    <button
                                        onClick={() => setIsConfirmingPayment(true)}
                                        disabled={updateStatusMutation.isPending}
                                        className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
                                    >
                                        {updateStatusMutation.isPending ? 'Confirmando...' : 'Confirmar / Pago'}
                                    </button>
                                )}
                                {displayOrder.status === 'PAGO' && (
                                    <button
                                        onClick={() => updateStatusMutation.mutate({ status: 'AGUARDANDO_COMPRA' })}
                                        disabled={updateStatusMutation.isPending}
                                        className="flex-1 bg-purple-600 text-white py-2 px-4 rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50"
                                    >
                                        {updateStatusMutation.isPending ? 'Processando...' : 'Aguardar Material'}
                                    </button>
                                )}
                                {(displayOrder.status === 'AGUARDANDO_COMPRA' || displayOrder.status === 'AGUARDANDO_MATERIAL' || displayOrder.status === 'PAGO' || displayOrder.status === 'MATERIAL_RECEBIDO') && (
                                    <button
                                        onClick={() => updateStatusMutation.mutate({ status: 'PRONTO_PARA_ENTREGA' })}
                                        disabled={updateStatusMutation.isPending}
                                        className="flex-1 bg-green-600 text-white py-2 px-4 rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                                    >
                                        {updateStatusMutation.isPending ? 'Processando...' : 'Marcar como Pronto'}
                                    </button>
                                )}
                                {displayOrder.status === 'PRONTO_PARA_ENTREGA' && (
                                    <>
                                        <button
                                            onClick={() => router.push('/dashboard/entregas')}
                                            className="flex-1 bg-blue-600 text-white py-2 px-4 rounded-lg hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                                            title="Agendar entrega no módulo de logística"
                                        >
                                            <Truck className="h-4 w-4" />
                                            Ir para Entregas
                                        </button>
                                        <button
                                            onClick={() => updateStatusMutation.mutate({ status: 'ENTREGUE' })}
                                            disabled={updateStatusMutation.isPending}
                                            className="flex-1 bg-gray-800 text-white py-2 px-4 rounded-lg hover:bg-gray-900 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                                            title="Finalizar pedido como retirado pelo cliente na loja"
                                        >
                                            <CheckCircle className="h-4 w-4" />
                                            {updateStatusMutation.isPending ? 'Processando...' : 'Retirado na Loja'}
                                        </button>
                                    </>
                                )}


                                {/* Stock Exit Button */}
                                {['PAGO', 'CONFIRMED'].includes(displayOrder.status) && (
                                    <Button
                                        variant="default"
                                        className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                                        onClick={handleCreateExit}
                                        disabled={isCreatingExit}
                                    >
                                        <Package className="h-4 w-4 mr-2" />
                                        {isCreatingExit ? 'Gerando...' : 'Gerar Saída'}
                                    </Button>
                                )}



                                {['PAGO', 'PRONTO_PARA_ENTREGA', 'ENTREGUE'].includes(displayOrder.status) && podeEmitirNota && (
                                    <Button
                                        variant="outline"
                                        className="flex-1 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                                        onClick={handleEmitFiscalClick}
                                    >
                                        <Receipt className="h-4 w-4 mr-2" />
                                        {situacaoFiscal?.soTemNotaDeTeste ? 'Emitir NF-e oficial' : 'Emitir NF-e'}
                                    </Button>
                                )}

                                <TransferirVendaBotao
                                    tipo="order"
                                    id={displayOrder.id}
                                    numero={displayOrder.number}
                                    className="flex-1"
                                    onTransferido={() => { setSelectedOrder(null); queryClient.invalidateQueries({ queryKey: ['orders'] }); }}
                                />

                                <Button
                                    variant="outline"
                                    onClick={() => window.open(`/dashboard/pedidos/${displayOrder.id}/romaneio`, '_blank')}
                                    className="flex-1 border-gray-300 hover:bg-gray-50 text-gray-700"
                                >
                                    <FileText className="h-4 w-4 mr-2" />
                                    Imprimir Romaneio
                                </Button>
                                {displayOrder.status !== 'CRIADO' && displayOrder.status !== 'RASCUNHO' && (
                                    <>
                                        <Button
                                            variant="outline"
                                            onClick={() => window.open(`/dashboard/pedidos/${displayOrder.id}/recibo`, '_blank')}
                                            className="flex-1 border-gray-300 hover:bg-gray-50 text-gray-700"
                                        >
                                            <Receipt className="h-4 w-4 mr-2" />
                                            Imprimir Recibo
                                        </Button>
                                        {['MATERIAL_RECEBIDO', 'EM_SEPARACAO', 'PRONTO_PARA_RETIRA', 'PRONTO_PARA_ENTREGA', 'SAIU_PARA_ENTREGA', 'ENTREGUE', 'AGUARDANDO_REPOSICAO'].includes(displayOrder.status) && (
                                            <Button
                                                variant="outline"
                                                onClick={() => window.open(`/dashboard/estoque/ocorrencias/nova?type=ENTREGA&orderId=${displayOrder.id}`, '_blank')}
                                                className="flex-1 border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                                            >
                                                <AlertTriangle className="h-4 w-4 mr-2" />
                                                Relatar Avaria
                                            </Button>
                                        )}
                                    </>
                                )}

                                <button
                                    onClick={() => setSelectedOrder(null)}
                                    className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                                >
                                    Fechar
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Payment Confirmation Modal */}
            {isConfirmingPayment && selectedOrder && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60] p-4">
                    <div className="bg-white rounded-xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-900">Confirmar Pagamento</h3>
                            <div className="text-right">
                                <p className="text-sm text-gray-500">Total do Pedido</p>
                                <p className="text-lg font-bold text-blue-600">{formatCurrency(selectedOrder.totalCents)}</p>
                            </div>
                        </div>

                        {/* List of Added Payments */}
                        {splitPayments.length > 0 && (
                            <div className="mb-6 space-y-2">
                                <h4 className="text-sm font-semibold text-gray-700">Pagamentos Adicionados ({splitPayments.length})</h4>
                                <div className="space-y-2">
                                    {splitPayments.map((p, idx) => (
                                        <div key={idx} className="flex justify-between items-center bg-gray-50 p-3 rounded-lg border border-gray-100">
                                            <div>
                                                <p className="font-medium text-sm text-gray-900">{NOME_METODO[p.method] ?? p.method}</p>
                                                {p.installments > 1 && (
                                                    <p className="text-xs text-gray-500">{p.installments}x de {formatCurrency(Math.floor(valoresAdicionados[idx].cobradoCents / p.installments))}</p>
                                                )}
                                                {descricaoTaxa(valoresAdicionados[idx]) && (
                                                    <p className="text-xs text-amber-700">{descricaoTaxa(valoresAdicionados[idx])}</p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <p className="font-bold text-gray-900">{formatCurrency(valoresAdicionados[idx].cobradoCents)}</p>
                                                <button onClick={() => handleRemovePayment(idx)} className="text-red-500 hover:text-red-700 p-1">
                                                    <XCircle className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {/* Add Payment Form */}
                        {remainingToPay > 0 ? (
                            <div className="bg-blue-50/50 p-4 rounded-xl border border-blue-100 mb-6 space-y-4">
                                <div className="flex justify-between items-center">
                                    <h4 className="text-sm font-semibold text-blue-900">Adicionar Pagamento</h4>
                                    <span className="text-xs font-medium text-blue-700 bg-blue-100 px-2 py-1 rounded-full">Falta: {formatCurrency(remainingToPay)}</span>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="col-span-2 sm:col-span-1">
                                        <label className="block text-xs font-medium text-gray-700 mb-1">Método</label>
                                        <select
                                            value={paymentDraft.method}
                                            onChange={(e) => setPaymentDraft({ ...paymentDraft, method: e.target.value, installments: 1 })}
                                            className="w-full border-gray-300 rounded-lg shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3"
                                        >
                                            <option value="PIX">PIX</option>
                                            <option value="CREDIT_CARD">Cartão de Crédito</option>
                                            <option value="DEBIT_CARD">Cartão de Débito</option>
                                            <option value="CASH">Dinheiro</option>
                                            <option value="BOLETO">Boleto / Transferência</option>
                                        </select>
                                    </div>
                                    <div className="col-span-2 sm:col-span-1">
                                        <label className="block text-xs font-medium text-gray-700 mb-1">Valor (R$)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            value={paymentDraftAmountInputValue}
                                            onChange={(e) => {
                                                setPaymentDraftAmountInputValue(e.target.value);
                                                const val = parseFloat(e.target.value);
                                                setPaymentDraft({ ...paymentDraft, amountCents: isNaN(val) ? 0 : Math.round(val * 100) });
                                            }}
                                            className="w-full border-gray-300 rounded-lg shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3"
                                        />
                                    </div>
                                    {paymentDraft.method === 'CREDIT_CARD' && (
                                        <div className="col-span-2">
                                            <label className="block text-xs font-medium text-gray-700 mb-1">Parcelas</label>
                                            <select
                                                value={paymentDraft.installments}
                                                onChange={(e) => setPaymentDraft({ ...paymentDraft, installments: parseInt(e.target.value) })}
                                                className="w-full border-gray-300 rounded-lg shadow-sm focus:border-blue-500 focus:ring-blue-500 text-sm py-2 px-3"
                                            >
                                                {[...Array(12)].map((_, i) => {
                                                    const v = valoresDoPagamento(taxasMaquininha, 'CREDIT_CARD', i + 1, paymentDraft.amountCents);
                                                    return (
                                                        <option key={i + 1} value={i + 1}>
                                                            {i + 1}x de {formatCurrency(Math.floor(v.cobradoCents / (i + 1)))}
                                                            {v.acrescimoCents > 0 ? ` (total ${formatCurrency(v.cobradoCents)})` : ''}
                                                        </option>
                                                    );
                                                })}
                                            </select>
                                        </div>
                                    )}
                                    {descricaoTaxa(valoresRascunho) && (
                                        <p className="col-span-2 text-xs text-amber-700">{descricaoTaxa(valoresRascunho)}</p>
                                    )}
                                </div>
                                <Button
                                    onClick={handleAddPayment}
                                    type="button"
                                    className="w-full bg-blue-100 text-blue-700 hover:bg-blue-200"
                                >
                                    Adicionar
                                </Button>
                            </div>
                        ) : (
                            <div className="bg-green-50 border border-green-200 text-green-800 p-4 rounded-xl text-center flex flex-col items-center justify-center gap-2 mb-6">
                                <CheckCircle className="w-8 h-8 text-green-500" />
                                <p className="font-medium">Total distribuído com sucesso!</p>
                            </div>
                        )}

                        {splitPayments.length > 0 && (totalAcrescimo > 0 || totalLiquido !== totalCobrado) && (
                            <div className="mb-4 rounded-lg border bg-gray-50 p-3 text-sm space-y-1 tabular-nums">
                                {totalAcrescimo > 0 && (
                                    <p className="flex justify-between">
                                        <span className="text-gray-600">Total a cobrar do cliente (com acréscimo da maquininha)</span>
                                        <b>{formatCurrency(totalCobrado)}</b>
                                    </p>
                                )}
                                <p className="flex justify-between">
                                    <span className="text-gray-600">A loja recebe (depois das taxas)</span>
                                    <b>{formatCurrency(totalLiquido)}</b>
                                </p>
                            </div>
                        )}

                        <div className="pt-4 flex justify-end gap-2 border-t border-gray-100">
                            <Button variant="outline" onClick={() => setIsConfirmingPayment(false)}>
                                Cancelar
                            </Button>
                            <Button
                                onClick={() => updateStatusMutation.mutate({ status: 'PAGO', payments: splitPayments })}
                                disabled={updateStatusMutation.isPending || remainingToPay !== 0 || splitPayments.length === 0}
                                className="bg-blue-600 text-white hover:bg-blue-700 disabled:bg-gray-300 disabled:text-gray-500"
                            >
                                {updateStatusMutation.isPending ? 'Confirmando...' : 'Confirmar Pagamento'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <FastInputModal 
                isOpen={isFastInputModalOpen} 
                onClose={() => setIsFastInputModalOpen(false)} 
                products={missingFiscalProducts}
                onSuccess={() => handleEmitFiscal()} 
            />

            <FiscalReviewModal
                isOpen={isReviewModalOpen}
                onClose={() => setIsReviewModalOpen(false)}
                orderId={displayOrder?.id || null}
                customerId={displayOrder?.customer?.id || displayOrder?.customerId || null}
                notaOficialAposTeste={Boolean(situacaoFiscal?.soTemNotaDeTeste)}
                onMissingFiscalData={(products) => {
                    setMissingFiscalProducts(products);
                    setIsFastInputModalOpen(true);
                }}
                onEmitted={() => {
                    refetchDetails();
                    queryClient.invalidateQueries({ queryKey: ['orders'] });
                }}
            />
        </div>
    );
}
