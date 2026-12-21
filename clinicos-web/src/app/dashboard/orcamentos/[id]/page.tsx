'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import api from '@/lib/api';
import { formatPhone } from '@/lib/masks';
import { baixarArquivo, compartilharArquivo, nomeDeArquivoPdf, nomeDoOrcamento, podeCompartilharArquivo } from '@/lib/arquivo-pdf';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/hooks/use-auth';
import { TransferirVendaBotao } from '@/components/vendas/transferir-venda-botao';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
    ArrowLeft,
    FileText,
    User,
    Calendar,
    DollarSign,
    Package,
    CheckCircle,
    XCircle,
    Send,
    Printer,
    Building2,
    Clock,
    Download,
    Edit,
    UserCheck,
    Copy,
    RotateCcw,
    Ban,
    MoreHorizontal,
    EyeOff,
    Share2,
} from 'lucide-react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';
import { useClienteDoOrcamento } from '@/components/quotes/cliente-do-orcamento';
import { faltasDoCliente } from '@/lib/cliente-campos';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
    DialogFooter,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useQuoteTemplates } from '@/hooks/useQuoteTemplates';

interface QuoteItem {
    id: string;
    product: {
        id: string;
        name: string;
        sku: string;
        format?: string;
        line?: string;
        unit?: string;
        saleType?: string;
        boxCoverage?: number;
    };
    inputArea?: number;
    resultingArea?: number;
    marginPercent?: number;
    areaWithMargin?: number;
    quantityBoxes: number;
    unitPriceCents: number;
    discountPercent?: number;
    discountCents: number;
    hideDiscount?: boolean;
    totalCents: number;
    notes?: string;
    reservations?: { quantity: number }[];
    environment?: {
        id: string;
        name: string;
    };
}

interface AvailabilityItem {
    itemId: string;
    status: 'AVAILABLE' | 'PARTIAL' | 'NONE';
    available: number;
    missing: number;
}

interface AvailabilityResponse {
    status: 'FULL' | 'PARTIAL' | 'NONE';
    items: AvailabilityItem[];
}

interface Quote {
    id: string;
    number: number;
    status: string;
    customerId: string;
    customer: {
        id: string;
        name: string;
        phone?: string;
        email?: string;
        document?: string;
        address?: string;
        city?: string;
    };
    seller: {
        id: string;
        name: string;
    };
    architect?: {
        id: string;
        name: string;
    };
    subtotalCents: number;
    discountCents: number;
    discountPercent?: number;
    globalMarginPercent?: number;
    deliveryFee: number;
    totalCents: number;
    notes?: string;
    internalNotes?: string;
    items: QuoteItem[];
    history?: {
        id: string;
        action: string;
        notes?: string;
        createdAt: string;
        user: { name: string };
    }[];
    createdAt: string;
    updatedAt: string;
    validUntil?: string;
    sentAt?: string;
    approvedAt?: string;
}

const statusConfig: Record<string, { label: string; color: string; icon: React.ElementType }> = {
    EM_ORCAMENTO: { label: 'Rascunho', color: 'bg-gray-100 text-gray-800', icon: FileText },
    AGUARDANDO_APROVACAO: { label: 'Aguardando Aprovação', color: 'bg-blue-100 text-blue-800', icon: Send },
    APROVADO: { label: 'Aprovado', color: 'bg-green-100 text-green-800', icon: CheckCircle },
    REJEITADO: { label: 'Rejeitado', color: 'bg-red-100 text-red-800', icon: XCircle },
    EXPIRADO: { label: 'Expirado', color: 'bg-yellow-100 text-yellow-800', icon: Clock },
    CONVERTIDO: { label: 'Convertido', color: 'bg-purple-100 text-purple-800', icon: Package },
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

export default function QuoteDetailPage() {
    const params = useParams();
    const router = useRouter();
    const queryClient = useQueryClient();
    const [quote, setQuote] = useState<Quote | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [availability, setAvailability] = useState<AvailabilityResponse | null>(null);

    // Print Dialog State
    const [isPrintDialogOpen, setIsPrintDialogOpen] = useState(false);
    // Nome do PDF: vem "Orçamento Nº - Cliente" e pode ser editado antes de baixar, compartilhar ou imprimir
    const [nomeArquivo, setNomeArquivo] = useState('');
    const [podeCompartilhar, setPodeCompartilhar] = useState(false);
    useEffect(() => setPodeCompartilhar(podeCompartilharArquivo()), []);
    useEffect(() => {
        if (isPrintDialogOpen && quote) setNomeArquivo(nomeDoOrcamento(quote.number, quote.customer?.name));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isPrintDialogOpen]);
    const { templates, isLoading: isLoadingTemplates } = useQuoteTemplates();
    const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
    const [isCompleteCustomerOpen, setIsCompleteCustomerOpen] = useState(false);
    // Aprovar/converter exige cliente completo: a janela pede para completar ou associar e repete a ação
    const clienteDoOrcamento = useClienteDoOrcamento();
    const [isDuplicateDialogOpen, setIsDuplicateDialogOpen] = useState(false);
    const [isRejectDialogOpen, setIsRejectDialogOpen] = useState(false);
    const [rejectReason, setRejectReason] = useState('');

    const { user, activeClinic: activeClinicId } = useAuth();
    const activeClinic = user?.clinics.find(c => c.id === activeClinicId);
    const userPermissions = activeClinic?.permissions || [];
    const isSuperAdmin = user?.isSuperAdmin;

    const hasPermission = (permission: string) => {
        return isSuperAdmin || userPermissions.includes(permission);
    };

    // Set default template when templates load
    useEffect(() => {
        if (templates.length > 0 && !selectedTemplateId) {
            const def = templates.find(t => t.isDefault);
            setSelectedTemplateId(def ? def.id : templates[0].id);
        }
    }, [templates, selectedTemplateId]);

    const fetchQuote = async () => {
        try {
            setIsLoading(true);
            setError('');
            const response = await api.get(`/quotes/${params.id}`);
            setQuote(response.data);
        } catch (err: any) {
            console.error('Error fetching quote:', err);
            setError(err.response?.data?.message || 'Erro ao carregar orçamento');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        if (params.id) {
            fetchQuote();
        }
    }, [params.id]);

    const handleSendQuote = async () => {
        if (!quote) return;
        try {
            setActionLoading('send');
            await api.post(`/quotes/${quote.id}/send`);
            fetchQuote();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao enviar orçamento');
        } finally {
            setActionLoading(null);
        }
    };

    const handleApproveQuote = async () => {
        if (!quote) return;
        try {
            setActionLoading('approve');
            await clienteDoOrcamento.executar({
                quoteId: quote.id,
                acao: 'aprovar',
                fazer: () => api.post(`/quotes/${quote.id}/approve`),
                depois: () => {
                    toast.success('Orçamento aprovado!');
                    fetchQuote();
                },
            });
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao aprovar orçamento');
        } finally {
            setActionLoading(null);
        }
    };

    const handleReopenQuote = async () => {
        if (!quote) return;
        try {
            setActionLoading('reopen');
            const response = await api.post(`/quotes/${quote.id}/reopen`);
            toast.success('Orçamento reaberto com sucesso!');
            router.push(`/dashboard/orcamentos/${response.data.id}/editar`);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao reabrir orçamento');
        } finally {
            setActionLoading(null);
        }
    };

    const handleRejectQuote = async () => {
        if (!quote) return;
        if (!rejectReason.trim()) {
            toast.error('Informe a justificativa da rejeição.');
            return;
        }

        try {
            setActionLoading('reject');
            await api.post(`/quotes/${quote.id}/reject`, { reason: rejectReason });
            toast.success('Orçamento rejeitado com sucesso!');
            setIsRejectDialogOpen(false);
            setRejectReason('');
            fetchQuote();
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao rejeitar orçamento');
        } finally {
            setActionLoading(null);
        }
    };

    const handleConvertToOrder = async () => {
        if (!quote) return;
        try {
            setActionLoading('convert');
            await clienteDoOrcamento.executar({
                quoteId: quote.id,
                acao: 'converter',
                fazer: () => api.post(`/quotes/${quote.id}/convert`),
                depois: () => {
                    // Invalidate orders cache to force refresh on next visit
                    queryClient.invalidateQueries({ queryKey: ['orders'] });
                    queryClient.invalidateQueries({ queryKey: ['quotes'] });
                    router.push(`/dashboard/pedidos`);
                },
            });
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao converter orçamento em pedido');
        } finally {
            setActionLoading(null);
        }
    };

    const handleDuplicateQuote = async () => {
        if (!quote) return;
        try {
            setActionLoading('duplicate');
            const response = await api.post(`/quotes/${quote.id}/duplicate`);
            toast.success('Orçamento duplicado com sucesso!');
            router.push(`/dashboard/orcamentos/${response.data.id}/editar`);
            setIsDuplicateDialogOpen(false);
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Erro ao duplicar orçamento');
        } finally {
            setActionLoading(null);
        }
    };

    const gerarPdf = async () => {
        const response = await api.get(`/quotes/${quote!.id}/pdf`, {
            params: { templateId: selectedTemplateId },
            responseType: 'blob'
        });
        return new Blob([response.data], { type: 'application/pdf' });
    };

    // Baixa de verdade, com o nome escolhido (antes abria numa aba e o arquivo saía com o nome da página)
    const handleDownloadPdf = async () => {
        if (!quote) return;
        try {
            setActionLoading('pdf');
            baixarArquivo(await gerarPdf(), nomeDeArquivoPdf(nomeArquivo, nomeDoOrcamento(quote.number)));
            setIsPrintDialogOpen(false);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao gerar PDF');
        } finally {
            setActionLoading(null);
        }
    };

    // No celular: manda o PDF direto (WhatsApp, e-mail…) já com o nome certo
    const handleSharePdf = async () => {
        if (!quote) return;
        try {
            setActionLoading('share');
            const compartilhou = await compartilharArquivo(await gerarPdf(), nomeDeArquivoPdf(nomeArquivo, nomeDoOrcamento(quote.number)));
            if (compartilhou) setIsPrintDialogOpen(false);
        } catch (err) {
            const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
            toast.error(m || 'Não foi possível compartilhar o PDF. Use Baixar PDF.');
        } finally {
            setActionLoading(null);
        }
    };

    const handlePrint = () => {
        if (!quote) return;
        // o nome vira o título da página de impressão: é o que o "Salvar como PDF" sugere
        const nome = encodeURIComponent(nomeDeArquivoPdf(nomeArquivo, nomeDoOrcamento(quote.number)).replace(/\.pdf$/i, ''));
        const url = `/dashboard/orcamentos/${quote.id}/print?templateId=${selectedTemplateId}&nome=${nome}`;
        window.open(url, '_blank');
        setIsPrintDialogOpen(false);
    };

    const handleCheckAvailability = async () => {
        if (!quote) return;
        try {
            setActionLoading('check_stock');
            const response = await api.get(`/quotes/${quote.id}/availability`);
            setAvailability(response.data);
        } catch (err: any) {
            setError(err.response?.data?.message || 'Erro ao verificar disponibilidade');
        } finally {
            setActionLoading(null);
        }
    };

    const handleReserveStock = async () => {
        if (!quote) return;
        try {
            setActionLoading('reserve');
            await api.post(`/quotes/${quote.id}/reserve`);
            // Refresh to update status/availability
            await fetchQuote();
            // Re-check availability just in case? Or assume backend handled it?
            // Let's re-check availability to update the display if needed (e.g. if we want to show "Reserved" status later)
            // But existing reservations affect "Available stock" calculation?
            // Yes, available = physical - reserved. So re-checking availability should show reduced availability?
            // Actually, if I reserved, my own reservation is active.
            // StockService availableStock = quantity - all_active_reservations.
            // So if I reserve, "available" drops.
            // But wait, if checking availability for THIS quote, my own reservations count against me?
            // StockService logic doesn't distinguish "reserved for ME". It just says "available".
            // However, ReservationsService.create checks "available".
            // If I reserve, now it's reserved.
            // Ideally we'd show "Reserved" in the table. But the current endpoint just returns avail/missing.
            // Whatever, user just wants to click Reserve.
            toast.success('Reserva processada com sucesso!');
        } catch (err: any) {
            toast.error(err.response?.data?.message || 'Erro ao reservar estoque');
        } finally {
            setActionLoading(null);
        }
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-lg text-gray-600">Carregando orçamento...</div>
            </div>
        );
    }

    if (error && !quote) {
        return (
            <div className="p-6">
                <div className="rounded-lg bg-red-50 p-4">
                    <p className="text-red-600">{error}</p>
                    <Button onClick={() => router.back()} className="mt-4" variant="outline">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Voltar
                    </Button>
                </div>
            </div>
        );
    }

    if (!quote) {
        return null;
    }

    const statusInfo = statusConfig[quote.status] || statusConfig.EM_ORCAMENTO;
    const StatusIcon = statusInfo.icon;

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                    <Button variant="outline" onClick={() => router.back()}>
                        <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">
                            Orçamento #{quote.number}
                        </h1>
                        <p className="text-gray-600">
                            Criado em {formatDate(quote.createdAt)}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-medium ${statusInfo.color}`}>
                        <StatusIcon className="h-4 w-4" />
                        {statusInfo.label}
                    </span>
                </div>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded">
                    {error}
                </div>
            )}

            {/* Actions */}
            <Card className="p-4">
                <div className="flex flex-wrap items-center gap-2">
                    <Dialog open={isPrintDialogOpen} onOpenChange={setIsPrintDialogOpen}>
                        <DialogTrigger asChild>
                            <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                                <Printer className="mr-2 h-4 w-4" />
                                Imprimir / PDF
                            </Button>
                        </DialogTrigger>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Imprimir Orçamento</DialogTitle>
                                <DialogDescription>
                                    Escolha o modelo de impressão e o formato desejado.
                                </DialogDescription>
                            </DialogHeader>

                            <div className="py-4">
                                <label className="text-sm font-medium mb-2 block">Modelo de Layout</label>
                                <Select
                                    value={selectedTemplateId}
                                    onValueChange={setSelectedTemplateId}
                                    disabled={isLoadingTemplates}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Selecione um modelo" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {templates.map(t => (
                                            <SelectItem key={t.id} value={t.id}>
                                                {t.name} {t.isDefault && '(Padrão)'}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="pb-4">
                                <label htmlFor="nome-arquivo-pdf" className="text-sm font-medium mb-2 block">Nome do arquivo</label>
                                <div className="flex items-center gap-2">
                                    <Input id="nome-arquivo-pdf" value={nomeArquivo} maxLength={120} onChange={(e) => setNomeArquivo(e.target.value)} />
                                    <span className="text-sm text-gray-500">.pdf</span>
                                </div>
                            </div>

                            <DialogFooter className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-start">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    onClick={handlePrint}
                                    className="flex-1"
                                >
                                    <Printer className="mr-2 h-4 w-4" />
                                    Imprimir
                                </Button>
                                <Button
                                    type="button"
                                    onClick={handleDownloadPdf}
                                    disabled={actionLoading === 'pdf'}
                                    className="flex-1"
                                >
                                    <Download className="mr-2 h-4 w-4" />
                                    {actionLoading === 'pdf' ? 'Gerando PDF...' : 'Baixar PDF'}
                                </Button>
                                {podeCompartilhar && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        onClick={handleSharePdf}
                                        disabled={actionLoading === 'share'}
                                        className="flex-1"
                                    >
                                        <Share2 className="mr-2 h-4 w-4" />
                                        {actionLoading === 'share' ? 'Gerando PDF...' : 'Compartilhar'}
                                    </Button>
                                )}
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>

                    <TransferirVendaBotao tipo="quote" id={quote.id} numero={quote.number} onTransferido={() => router.push('/dashboard/orcamentos')} />

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="h-10 w-10 p-0">
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start" className="w-56">
                            
                            {quote.status === 'EM_ORCAMENTO' && hasPermission('quote.update') && (
                                <DropdownMenuItem onClick={() => router.push(`/dashboard/orcamentos/${quote.id}/editar`)}>
                                    <Edit className="mr-2 h-4 w-4" />
                                    Editar Orçamento
                                </DropdownMenuItem>
                            )}
                            
                            {quote.status === 'EM_ORCAMENTO' && hasPermission('quote.send') && (
                                <DropdownMenuItem onClick={handleSendQuote} disabled={actionLoading === 'send'}>
                                    <Send className="mr-2 h-4 w-4" />
                                    {actionLoading === 'send' ? 'Enviando...' : 'Enviar ao Cliente'}
                                </DropdownMenuItem>
                            )}

                            {(quote.status === 'EM_ORCAMENTO' || quote.status === 'AGUARDANDO_APROVACAO') && hasPermission('quote.read') && (
                                <DropdownMenuItem onClick={handleCheckAvailability} disabled={actionLoading === 'check_stock'}>
                                    <Package className="mr-2 h-4 w-4" />
                                    {actionLoading === 'check_stock' ? 'Verificando...' : 'Checar Estoque'}
                                </DropdownMenuItem>
                            )}

                            {(quote.status === 'EM_ORCAMENTO' || quote.status === 'AGUARDANDO_APROVACAO') && availability && (availability.status === 'FULL' || availability.status === 'PARTIAL') && hasPermission('quote.update') && (
                                <DropdownMenuItem onClick={handleReserveStock} disabled={actionLoading === 'reserve'} className="text-orange-600 focus:text-orange-700">
                                    <Package className="mr-2 h-4 w-4" />
                                    {actionLoading === 'reserve' ? 'Reservando...' : 'Reservar Estoque'}
                                </DropdownMenuItem>
                            )}

                            {/* Backend só aprova orçamento em AGUARDANDO_APROVACAO (bug A2: antes aparecia em Rascunho) */}
                            {quote.status === 'AGUARDANDO_APROVACAO' && hasPermission('quote.update') && (
                                <DropdownMenuItem onClick={handleApproveQuote} disabled={actionLoading === 'approve'} className="text-green-600 focus:text-green-700">
                                    <CheckCircle className="mr-2 h-4 w-4" />
                                    {actionLoading === 'approve' ? 'Aprovando...' : 'Aprovar Orçamento'}
                                </DropdownMenuItem>
                            )}

                            {quote.status === 'AGUARDANDO_APROVACAO' && hasPermission('quote.update') && (
                                <>
                                    <DropdownMenuItem onClick={handleReopenQuote} disabled={actionLoading === 'reopen'} className="text-amber-600 focus:text-amber-700">
                                        <RotateCcw className="mr-2 h-4 w-4" />
                                        {actionLoading === 'reopen' ? 'Reabrindo...' : 'Reabrir para Edição'}
                                    </DropdownMenuItem>
                                    <DropdownMenuItem onClick={() => setIsRejectDialogOpen(true)} className="text-red-600 focus:text-red-700">
                                        <Ban className="mr-2 h-4 w-4" />
                                        Cancelar / Rejeitar
                                    </DropdownMenuItem>
                                </>
                            )}

                            {hasPermission('quote.create') && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={() => setIsDuplicateDialogOpen(true)}>
                                        <Copy className="mr-2 h-4 w-4" />
                                        Duplicar Orçamento
                                    </DropdownMenuItem>
                                </>
                            )}

                            {quote.status === 'APROVADO' && hasPermission('quote.convert') && (
                                <>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem onClick={handleConvertToOrder} disabled={actionLoading === 'convert'} className="text-green-600 focus:text-green-700">
                                        <Package className="mr-2 h-4 w-4" />
                                        {actionLoading === 'convert' ? 'Convertendo...' : 'Converter em Pedido'}
                                    </DropdownMenuItem>
                                </>
                            )}

                            {quote.status !== 'CONVERTIDO' && faltasDoCliente(quote.customer).length > 0 && hasPermission('customer.update') && (
                                <DropdownMenuItem onClick={() => setIsCompleteCustomerOpen(true)} className="text-amber-600 focus:text-amber-700">
                                    <UserCheck className="mr-2 h-4 w-4" />
                                    Completar Dados do Cliente
                                </DropdownMenuItem>
                            )}
                        </DropdownMenuContent>
                    </DropdownMenu>

                    {hasPermission('quote.create') && (
                        <Dialog open={isDuplicateDialogOpen} onOpenChange={setIsDuplicateDialogOpen}>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Duplicar Orçamento</DialogTitle>
                                <DialogDescription>
                                    Você tem certeza que deseja duplicar este orçamento?
                                </DialogDescription>
                            </DialogHeader>
                            <div className="py-2">
                                <p className="text-sm text-gray-600">
                                    Um novo orçamento em status de <strong>Rascunho</strong> será criado com os mesmos itens e dados do cliente. Após a duplicação, você será redirecionado para a página de edição do novo orçamento.
                                </p>
                            </div>
                            <DialogFooter className="flex gap-2 sm:justify-end">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setIsDuplicateDialogOpen(false)}
                                >
                                    Cancelar
                                </Button>
                                <Button
                                    type="button"
                                    onClick={handleDuplicateQuote}
                                    disabled={actionLoading === 'duplicate'}
                                    className="bg-purple-600 hover:bg-purple-700 text-white"
                                >
                                    {actionLoading === 'duplicate' ? 'Duplicando...' : 'Confirmar e Duplicar'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                    )}

                    <Dialog open={isRejectDialogOpen} onOpenChange={setIsRejectDialogOpen}>
                        <DialogContent>
                            <DialogHeader>
                                <DialogTitle>Rejeitar / Cancelar Orçamento</DialogTitle>
                                <DialogDescription>
                                    Você tem certeza que deseja cancelar este orçamento? Informe o motivo abaixo.
                                </DialogDescription>
                            </DialogHeader>
                            <div className="py-4">
                                <label className="text-sm font-medium mb-2 block">
                                    Justificativa (obrigatória)
                                </label>
                                <Textarea
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="Ex: Cliente achou caro, Produto fora de linha..."
                                    rows={4}
                                />
                            </div>
                            <DialogFooter className="flex gap-2 sm:justify-end">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                        setIsRejectDialogOpen(false);
                                        setRejectReason('');
                                    }}
                                >
                                    Voltar
                                </Button>
                                <Button
                                    type="button"
                                    variant="destructive"
                                    onClick={handleRejectQuote}
                                    disabled={actionLoading === 'reject'}
                                >
                                    {actionLoading === 'reject' ? 'Cancelando...' : 'Confirmar Cancelamento'}
                                </Button>
                            </DialogFooter>
                        </DialogContent>
                    </Dialog>
                </div>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Customer Info */}
                <Card className="p-6">
                    <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <User className="h-5 w-5" />
                        Cliente
                    </h3>
                    <div className="space-y-2">
                        <p className="font-medium">{quote.customer.name}</p>
                        {quote.customer.phone && (
                            <p className="text-sm text-gray-600">{formatPhone(quote.customer.phone)}</p>
                        )}
                        {quote.customer.email && (
                            <p className="text-sm text-gray-600">{quote.customer.email}</p>
                        )}
                    </div>
                </Card>

                {/* Architect Info */}
                {quote.architect && (
                    <Card className="p-6">
                        <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                            <Building2 className="h-5 w-5" />
                            Arquiteto
                        </h3>
                        <div className="space-y-2">
                            <p className="font-medium">{quote.architect.name}</p>
                        </div>
                    </Card>
                )}

                {/* Quote Info */}
                <Card className="p-6">
                    <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                        <Calendar className="h-5 w-5" />
                        Informações
                    </h3>
                    <div className="space-y-2 text-sm">
                        <div className="flex justify-between">
                            <span className="text-gray-600">Vendedor:</span>
                            <span>{quote.seller.name}</span>
                        </div>
                        {quote.validUntil && (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Válido até:</span>
                                <span>{formatDate(quote.validUntil)}</span>
                            </div>
                        )}
                        {quote.globalMarginPercent ? (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Margem Global:</span>
                                <span>{quote.globalMarginPercent}%</span>
                            </div>
                        ) : null}
                        {quote.sentAt && (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Enviado em:</span>
                                <span>{formatDate(quote.sentAt)}</span>
                            </div>
                        )}
                        {quote.approvedAt && (
                            <div className="flex justify-between">
                                <span className="text-gray-600">Aprovado em:</span>
                                <span>{formatDate(quote.approvedAt)}</span>
                            </div>
                        )}
                    </div>
                </Card>
            </div>

            {/* Items */}
            <Card className="overflow-hidden">
                <div className="p-4 border-b bg-gray-50">
                    <h3 className="text-lg font-semibold flex items-center gap-2">
                        <Package className="h-5 w-5" />
                        Itens do Orçamento
                    </h3>
                </div>
                <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-450px)]">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b sticky top-0 z-10">
                            <tr>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Produto</th>
                                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Ambiente</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Área (m²)</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Perda (%)</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Caixas</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Preço Unit.</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Desconto</th>
                                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Total</th>
                                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Reserva</th>
                                {availability && <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Disponibilidade</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                            {quote.items.map((item) => (
                                <tr key={item.id} className="hover:bg-gray-50">
                                    <td className="px-4 py-3">
                                        <div>
                                            <p className="font-medium">{item.product.name}</p>
                                            <p className="text-xs text-gray-500">
                                                {item.product.sku}
                                                {item.product.format && <span className="ml-2 text-blue-600">• {item.product.format}</span>}
                                                {item.product.line && <span className="ml-1 text-gray-400">• {item.product.line}</span>}
                                            </p>
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-left">
                                        {item.environment?.name ? (
                                            <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800 border border-gray-200">
                                                {item.environment.name}
                                            </span>
                                        ) : (
                                            <span className="text-gray-400">-</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        <div className="font-medium">{item.resultingArea?.toFixed(2) || item.inputArea?.toFixed(2) || '-'}</div>
                                        {item.inputArea && item.resultingArea && item.resultingArea > item.inputArea ? (
                                            <div className="text-[10px] text-amber-600 mt-1 flex flex-col items-end whitespace-nowrap">
                                                {(() => {
                                                    const marginToUse = typeof item.marginPercent === 'number' ? item.marginPercent : (quote.globalMarginPercent || 0);
                                                    const marginArea = item.inputArea * (marginToUse / 100);
                                                    const roundingArea = item.resultingArea - (item.inputArea + marginArea);
                                                    return (
                                                        <>
                                                            <span className="font-semibold">+{(item.resultingArea - item.inputArea).toFixed(2)}m² Total</span>
                                                            {marginArea > 0 && <span>+{marginArea.toFixed(2)}m² (Margem)</span>}
                                                            {roundingArea > 0.001 && <span>+{roundingArea.toFixed(2)}m² (Arred.)</span>}
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        ) : null}
                                    </td>
                                    <td className="px-4 py-3 text-right text-gray-500">
                                        {item.marginPercent ? `${item.marginPercent}%` : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        {item.quantityBoxes}
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        {(() => {
                                            const isM2 = item.product?.unit?.toUpperCase() === 'M2' || item.product?.saleType === 'AREA';
                                            const coverage = item.product?.boxCoverage;
                                            const divisor = (isM2 && coverage && coverage > 0) ? coverage : 1;
                                            const displayPrice = Math.round(item.unitPriceCents / divisor);
                                            const displayDiscounted = Math.round((item.unitPriceCents - (item.discountCents / (item.quantityBoxes || 1))) / divisor);
                                            const suffix = isM2 ? ' /m²' : '';
                                            return item.discountCents > 0 ? (
                                                <div className="flex flex-col items-end">
                                                    <span className="text-xs text-gray-400 line-through">
                                                        {formatCurrency(displayPrice)}{suffix}
                                                    </span>
                                                    <span className="font-medium text-green-700">
                                                        {formatCurrency(displayDiscounted)}{suffix}
                                                    </span>
                                                </div>
                                            ) : (
                                                <span>{formatCurrency(displayPrice)}{suffix}</span>
                                            );
                                        })()}
                                    </td>

                                    <td className="px-4 py-3 text-right">
                                        {item.discountCents > 0 ? (
                                            <div>
                                                <span className="text-red-600 font-medium">-{formatCurrency(item.discountCents)}</span>
                                                {item.discountPercent && item.discountPercent > 0 && (
                                                    <div className="text-xs text-red-400">{item.discountPercent}%</div>
                                                )}
                                                {item.hideDiscount && (
                                                    <div
                                                        className="mt-0.5 inline-flex items-center gap-1 text-xs text-amber-600"
                                                        title="Este desconto não aparece no PDF/impressão para o cliente — só aqui, internamente."
                                                    >
                                                        <EyeOff className="h-3 w-3" /> Oculto na impressão
                                                    </div>
                                                )}
                                            </div>
                                        ) : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right font-medium">
                                        {formatCurrency(item.totalCents)}
                                    </td>
                                    <td className="px-4 py-3 text-center">
                                        {(() => {
                                            const reservedQty = item.reservations?.reduce((acc, r) => acc + r.quantity, 0) || 0;
                                            if (reservedQty >= item.quantityBoxes) {
                                                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">Reservado</span>;
                                            }
                                            if (reservedQty > 0) {
                                                return <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">Parcial ({reservedQty}/{item.quantityBoxes})</span>;
                                            }
                                            return <span className="text-gray-400">-</span>;
                                        })()}
                                    </td>
                                    {availability && (
                                        <td className="px-4 py-3 text-center">
                                            {(() => {
                                                const availItem = availability.items.find(i => i.itemId === item.id);
                                                if (!availItem) return <span className="text-gray-400">-</span>;

                                                if (availItem.status === 'AVAILABLE') {
                                                    return (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
                                                            OK ({availItem.available})
                                                        </span>
                                                    );
                                                }
                                                if (availItem.status === 'PARTIAL') {
                                                    return (
                                                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-yellow-100 text-yellow-800">
                                                            Parcial ({availItem.available})
                                                        </span>
                                                    );
                                                }
                                                return (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
                                                        Indisponível (0)
                                                    </span>
                                                );
                                            })()}
                                        </td>
                                    )}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </Card>

            {/* Totals */}
            <Card className="p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <DollarSign className="h-5 w-5" />
                    Resumo Financeiro
                </h3>
                <div className="space-y-2 max-w-sm ml-auto text-right">
                    {(() => {
                        const itemDiscounts = quote.items.reduce((acc, item) => acc + item.discountCents, 0);
                        const globalDiscount = quote.discountCents;
                        const grossSubtotal = quote.subtotalCents + itemDiscounts;

                        return (
                            <>
                                <div className="flex justify-between">
                                    <span className="text-gray-600">Subtotal bruto:</span>
                                    <span>{formatCurrency(grossSubtotal)}</span>
                                </div>

                                {itemDiscounts > 0 && (
                                    <div className="flex justify-between text-red-500 text-sm">
                                        <span>Descontos por item:</span>
                                        <span>-{formatCurrency(itemDiscounts)}</span>
                                    </div>
                                )}

                                {globalDiscount > 0 && (
                                    <div className="flex justify-between text-red-600 text-sm">
                                        <span>
                                            Desconto global
                                            {quote.discountPercent ? ` (${quote.discountPercent}%)` : ''}:
                                        </span>
                                        <span>-{formatCurrency(globalDiscount)}</span>
                                    </div>
                                )}

                                {(itemDiscounts > 0 || globalDiscount > 0) && (
                                    <div className="flex justify-between text-red-700 font-medium border-t pt-1">
                                        <span>Total de descontos:</span>
                                        <span>-{formatCurrency(itemDiscounts + globalDiscount)}</span>
                                    </div>
                                )}

                                {quote.deliveryFee > 0 && (
                                    <div className="flex justify-between">
                                        <span className="text-gray-600">Taxa de Entrega:</span>
                                        <span>{formatCurrency(quote.deliveryFee)}</span>
                                    </div>
                                )}

                                <div className="flex justify-between text-xl font-bold border-t pt-2 mt-2">
                                    <span>Total:</span>
                                    <span className="text-green-600">{formatCurrency(quote.totalCents)}</span>
                                </div>
                            </>
                        );
                    })()}
                </div>
            </Card>

            {/* Notes */}
            {(quote.notes || quote.internalNotes) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {quote.notes && (
                        <Card className="p-6">
                            <h3 className="text-lg font-semibold mb-2">Observações</h3>
                            <p className="text-gray-600 whitespace-pre-wrap">{quote.notes}</p>
                        </Card>
                    )}
                    {quote.internalNotes && (
                        <Card className="p-6">
                            <h3 className="text-lg font-semibold mb-2">Notas Internas</h3>
                            <p className="text-gray-600 whitespace-pre-wrap">{quote.internalNotes}</p>
                        </Card>
                    )}
                </div>
            )}

            {/* Template Preview */}
            {(() => {
                const currentTemplate = templates.find(t => t.id === selectedTemplateId) || templates.find(t => t.isDefault) || templates[0];
                if (!currentTemplate) return null;

                return (
                    <Card className="p-6">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-semibold flex items-center gap-2">
                                <FileText className="h-5 w-5" />
                                Condições Comerciais (Prévia da Impressão)
                            </h3>
                            <div className="text-sm text-gray-500">
                                Template: <span className="font-medium text-gray-900">{currentTemplate.name}</span>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {currentTemplate.showTerms && currentTemplate.termsAndConditions && (
                                <div>
                                    <h4 className="text-sm font-semibold mb-2" style={{ color: currentTemplate.primaryColor || '#000000' }}>Termos e Condições</h4>
                                    <p className="text-sm text-gray-600 bg-gray-50 p-3 rounded border whitespace-pre-line">
                                        {currentTemplate.termsAndConditions}
                                    </p>
                                </div>
                            )}

                            <div className="space-y-4">
                                <div>
                                    <h4 className="text-sm font-semibold mb-1" style={{ color: currentTemplate.primaryColor || '#000000' }}>Validade do Orçamento</h4>
                                    <p className="text-sm text-gray-600">
                                        Até: <strong>{quote.validUntil ? formatDate(quote.validUntil) : (
                                            (() => {
                                                const vDate = new Date(quote.createdAt);
                                                vDate.setDate(vDate.getDate() + (Number(currentTemplate.validityDays) || 10));
                                                return formatDate(vDate.toISOString());
                                            })()
                                        )}</strong>
                                        <span className="block mt-1 text-xs italic text-gray-500">
                                            {currentTemplate.validityText || `Este orçamento é válido por ${currentTemplate.validityDays || 10} dias.`}
                                        </span>
                                    </p>
                                </div>
                                {currentTemplate.footerText && (
                                    <div>
                                        <h4 className="text-sm font-semibold mb-1" style={{ color: currentTemplate.primaryColor || '#000000' }}>Rodapé da Página</h4>
                                        <p className="text-sm text-gray-600 bg-gray-50 p-2 rounded border whitespace-pre-line">
                                            {currentTemplate.footerText}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>
                    </Card>
                );
            })()}

            {/* History Timeline */}
            <Card className="p-6">
                <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                    <Clock className="h-5 w-5" />
                    Histórico de Movimentação
                </h3>
                {quote.history && quote.history.length > 0 ? (
                    <div className="relative border-l border-gray-200 ml-3">
                        {quote.history.map((event, index) => (
                            <div key={event.id} className="mb-6 ml-6 relative">
                                <div className="absolute -left-[30px] bg-blue-500 rounded-full h-3 w-3 mt-1.5 border-2 border-white ring-1 ring-blue-500"></div>
                                <div className="flex justify-between items-start">
                                    <div>
                                        <h4 className="text-sm font-semibold text-gray-900">
                                            {event.action} - <span className="font-normal text-gray-500">{event.user.name}</span>
                                        </h4>
                                        {event.notes && (
                                            <p className="mt-1 text-sm text-gray-600 bg-gray-50 p-2 rounded-md italic">
                                                &quot;{event.notes}&quot;
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-xs text-gray-500 whitespace-nowrap">
                                        {new Date(event.createdAt).toLocaleString('pt-BR')}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <p className="text-gray-500 text-sm">Nenhum histórico registrado.</p>
                )}
            </Card>

            <CustomerFormDialog
                open={isCompleteCustomerOpen}
                customerId={quote.customer?.id ?? null}
                destacar={faltasDoCliente(quote.customer)}
                aviso="Para aprovar o orçamento e gerar o pedido, o cliente precisa dos campos em vermelho."
                onClose={() => setIsCompleteCustomerOpen(false)}
                onSaved={() => {
                    setIsCompleteCustomerOpen(false);
                    toast.success('Cliente atualizado.');
                    fetchQuote();
                }}
            />
            {clienteDoOrcamento.dialogo}
        </div>
    );
}
