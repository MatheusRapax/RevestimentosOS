'use client';

import { useState, useEffect } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import { Plus, Users, Edit, Trash2, Percent, Building2, Eye, Copy, Check } from 'lucide-react';
import { maskCPF, maskPhone, maskDate, unmask, formatDocument, formatPhone } from '@/lib/masks';
import { useCommissions } from '@/hooks/useCommissions';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface Architect {
    id: string;
    name: string;
    email?: string;
    phone?: string;
    document?: string;
    birthDate?: string;
    commissionRuleId?: string;
    commissionRule?: { id: string, name: string, isGlobal: boolean };
    notes?: string | null;
    paymentInfo?: string | null;
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

const emptyForm = {
    name: '',
    email: '',
    phone: '',
    document: '',
    birthDate: '',
    commissionRuleId: '',
    paymentInfo: '',
};

export default function ArquitetosPage() {
    const [architects, setArchitects] = useState<Architect[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');

    const { rules: commissionRules } = useCommissions();
    const architectRules = commissionRules.filter(r => r.targetType === 'ARCHITECT' && r.isActive);

    // Create/Edit dialog
    const [isFormDialogOpen, setIsFormDialogOpen] = useState(false);
    const [editingArchitect, setEditingArchitect] = useState<Architect | null>(null);
    const [formData, setFormData] = useState(emptyForm);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // Ver dados (somente leitura)
    const [viewingArchitect, setViewingArchitect] = useState<Architect | null>(null);
    const [copiedPayment, setCopiedPayment] = useState(false);

    // Delete confirmation
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [loadingAction, setLoadingAction] = useState<string | null>(null);

    const fetchArchitects = async () => {
        try {
            setIsLoading(true);
            setError('');
            const response = await api.get('/architects');
            setArchitects(response.data);
        } catch (err: any) {
            console.error('Error fetching architects:', err);
            setError('Erro ao carregar arquitetos');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchArchitects();
    }, []);

    useEffect(() => {
        if (successMessage) {
            const timer = setTimeout(() => setSuccessMessage(''), 3000);
            return () => clearTimeout(timer);
        }
    }, [successMessage]);

    const openCreateDialog = () => {
        setEditingArchitect(null);
        setFormData(emptyForm);
        setIsFormDialogOpen(true);
    };

    const openEditDialog = (architect: Architect) => {
        setEditingArchitect(architect);
        setFormData({
            name: architect.name || '',
            email: architect.email || '',
            phone: formatPhone(architect.phone),
            document: formatDocument(architect.document),
            birthDate: architect.birthDate ? new Date(architect.birthDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' }) : '',
            commissionRuleId: architect.commissionRuleId || '',
            paymentInfo: architect.paymentInfo || '',
        });
        setIsFormDialogOpen(true);
    };

    const handleSubmit = async () => {
        if (!formData.name.trim()) {
            setError('Nome é obrigatório');
            return;
        }

        try {
            setIsSubmitting(true);
            setError('');

            const payload = {
                ...formData,
                email: formData.email?.trim() || null,
                document: unmask(formData.document),
                phone: unmask(formData.phone),
                birthDate: formData.birthDate ? new Date(formData.birthDate.split('/').reverse().join('-')).toISOString() : undefined,
                commissionRuleId: formData.commissionRuleId || undefined,
                paymentInfo: formData.paymentInfo.trim() || null,
            };

            if (editingArchitect) {
                // O servidor aceita PATCH (o PUT antigo dava 404 e a edição não salvava).
                await api.patch(`/architects/${editingArchitect.id}`, payload);
                setSuccessMessage('Arquiteto atualizado com sucesso!');
            } else {
                await api.post('/architects', payload);
                setSuccessMessage('Arquiteto criado com sucesso!');
            }

            setIsFormDialogOpen(false);
            fetchArchitects();
        } catch (err: any) {
            console.error('Error saving architect:', err);
            setError(err.response?.data?.message || 'Erro ao salvar arquiteto');
        } finally {
            setIsSubmitting(false);
        }
    };

    const openViewDialog = (architect: Architect) => {
        setCopiedPayment(false);
        setViewingArchitect(architect);
    };

    const copyPaymentInfo = async (text: string) => {
        const copiarPeloTextarea = () => {
            // Alternativa para navegadores sem navigator.clipboard (ex.: acesso sem HTTPS)
            const el = document.createElement('textarea');
            el.value = text;
            el.setAttribute('readonly', '');
            el.style.position = 'fixed';
            el.style.opacity = '0';
            document.body.appendChild(el);
            el.select();
            const ok = document.execCommand('copy');
            document.body.removeChild(el);
            return ok;
        };
        let copiou = false;
        try {
            await navigator.clipboard.writeText(text);
            copiou = true;
        } catch {
            copiou = copiarPeloTextarea();
        }
        if (copiou) {
            setCopiedPayment(true);
            setTimeout(() => setCopiedPayment(false), 2000);
        } else {
            setError('Não foi possível copiar. Selecione o texto e copie manualmente.');
        }
    };

    const getCommissionLabel = (architect: Architect) =>
        architect.commissionRule
            ? architect.commissionRule.name
            : architectRules.length > 0
                ? 'Regra Global'
                : 'Sem comissão';

    const handleDeleteClick = (architectId: string) => {
        setDeletingId(architectId);
        setShowDeleteConfirm(true);
    };

    const confirmDelete = async () => {
        if (!deletingId) return;

        try {
            setLoadingAction(deletingId);
            await api.delete(`/architects/${deletingId}`);
            setArchitects(prev => prev.filter(a => a.id !== deletingId));
            setShowDeleteConfirm(false);
            setDeletingId(null);
            setSuccessMessage('Arquiteto excluído com sucesso!');
        } catch (err: any) {
            console.error('Error deleting architect:', err);
            setError(err.response?.data?.message || 'Erro ao excluir arquiteto');
        } finally {
            setLoadingAction(null);
        }
    };

    const getStatusBadge = (isActive: boolean) => {
        if (isActive) {
            return (
                <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                    Ativo
                </span>
            );
        }
        return (
            <span className="px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full bg-gray-100 text-gray-800">
                Inativo
            </span>
        );
    };

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-lg text-gray-600">Carregando arquitetos...</div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-3xl font-bold text-gray-900">Arquitetos</h1>
                    <p className="text-gray-600 mt-1">Gerencie arquitetos parceiros e comissões</p>
                </div>
                <Button onClick={openCreateDialog}>
                    <Plus className="mr-2 h-4 w-4" />
                    Novo Arquiteto
                </Button>
            </div>

            {successMessage && (
                <div className="bg-green-50 border border-green-200 text-green-600 px-4 py-3 rounded">
                    {successMessage}
                </div>
            )}

            {error && (
                <div className="rounded-lg bg-red-50 p-4">
                    <p className="text-red-600">{error}</p>
                    <Button onClick={fetchArchitects} className="mt-4" variant="outline">
                        Tentar novamente
                    </Button>
                </div>
            )}

            {architects.length === 0 ? (
                <Card className="p-12 text-center">
                    <div className="text-gray-400 mb-4">
                        <Building2 className="h-16 w-16 mx-auto" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900 mb-2">
                        Nenhum arquiteto cadastrado
                    </h3>
                    <p className="text-gray-600 mb-4">
                        Cadastre arquitetos parceiros para vincular a vendas
                    </p>
                    <Button onClick={openCreateDialog}>
                        <Plus className="mr-2 h-4 w-4" />
                        Adicionar Arquiteto
                    </Button>
                </Card>
            ) : (
                <Card>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-gray-50 border-b">
                                <tr>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Nome
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Contato
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        CPF
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Comissão
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Status
                                    </th>
                                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                        Ações
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="bg-white divide-y divide-gray-200">
                                {architects.map((architect) => (
                                    <tr key={architect.id} className="hover:bg-gray-50">
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <button
                                                type="button"
                                                onClick={() => openViewDialog(architect)}
                                                className="text-sm font-medium text-gray-900 hover:text-primary hover:underline text-left"
                                                title="Ver dados do arquiteto"
                                            >
                                                {architect.name}
                                            </button>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            <div>
                                                {architect.email && (
                                                    <div className="text-sm text-gray-900">
                                                        {architect.email}
                                                    </div>
                                                )}
                                                {architect.phone && (
                                                    <div className="text-sm text-gray-500">
                                                        {formatPhone(architect.phone)}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                                            {formatDocument(architect.document) || '-'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {/* L10: só chamar de "Regra Global" se existir mesmo uma regra global de arquiteto ativa na loja. */}
                                            {architect.commissionRule ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-1 text-sm font-medium rounded bg-amber-100 text-amber-800">
                                                    <Percent className="h-3 w-3" />
                                                    {architect.commissionRule.name}
                                                </span>
                                            ) : architectRules.length > 0 ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-1 text-sm font-medium rounded bg-amber-100 text-amber-800">
                                                    <Percent className="h-3 w-3" />
                                                    Regra Global
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-1 text-sm font-medium rounded bg-gray-100 text-gray-500">
                                                    Sem comissão
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {getStatusBadge(architect.isActive)}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm">
                                            <div className="flex gap-2">
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => openViewDialog(architect)}
                                                >
                                                    <Eye className="h-3 w-3 mr-1" />
                                                    Ver
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={() => openEditDialog(architect)}
                                                    disabled={loadingAction === architect.id}
                                                >
                                                    <Edit className="h-3 w-3 mr-1" />
                                                    Editar
                                                </Button>
                                                <Button
                                                    size="sm"
                                                    variant="destructive"
                                                    onClick={() => handleDeleteClick(architect.id)}
                                                    disabled={loadingAction === architect.id}
                                                >
                                                    <Trash2 className="h-3 w-3 mr-1" />
                                                    Excluir
                                                </Button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            )}

            {/* Create/Edit Dialog */}
            <Dialog open={isFormDialogOpen} onOpenChange={setIsFormDialogOpen}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>
                            {editingArchitect ? 'Editar Arquiteto' : 'Novo Arquiteto'}
                        </DialogTitle>
                        <DialogDescription>
                            {editingArchitect
                                ? 'Atualize as informações do arquiteto'
                                : 'Preencha os dados para cadastrar um novo arquiteto'}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid gap-4 pt-4">
                        <div>
                            <Label htmlFor="name">Nome *</Label>
                            <Input
                                id="name"
                                value={formData.name}
                                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                placeholder="Nome completo"
                            />
                        </div>

                        <div>
                            <Label htmlFor="email">E-mail</Label>
                            <Input
                                id="email"
                                type="email"
                                value={formData.email}
                                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                placeholder="email@exemplo.com"
                            />
                        </div>

                        <div>
                            <Label htmlFor="phone">Telefone</Label>
                            <Input
                                id="phone"
                                value={formData.phone}
                                onChange={(e) => setFormData({ ...formData, phone: maskPhone(e.target.value) })}
                                placeholder="(11) 99999-9999"
                                maxLength={15}
                            />
                        </div>

                        <div>
                            <Label htmlFor="document">CPF</Label>
                            <Input
                                id="document"
                                value={formData.document}
                                onChange={(e) => setFormData({ ...formData, document: maskCPF(e.target.value) })}
                                placeholder="000.000.000-00"
                                maxLength={14}
                            />
                        </div>

                        <div>
                            <Label htmlFor="birthDate">Data de Nascimento</Label>
                            <Input
                                id="birthDate"
                                value={formData.birthDate}
                                onChange={(e) => setFormData({ ...formData, birthDate: maskDate(e.target.value) })}
                                placeholder="DD/MM/AAAA"
                                maxLength={10}
                            />
                        </div>

                        <div>
                            <Label htmlFor="commissionRuleId">Regra de Comissão</Label>
                            <Select 
                                value={formData.commissionRuleId || "global"} 
                                onValueChange={(val) => setFormData(prev => ({ ...prev, commissionRuleId: val === "global" ? '' : val }))}
                            >
                                <SelectTrigger>
                                    <SelectValue placeholder="Regra Padrão (Global)" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="global">Regra Padrão (Global)</SelectItem>
                                    {architectRules.map(rule => (
                                        <SelectItem key={rule.id} value={rule.id}>{rule.name}</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-xs text-gray-500 mt-1">
                                Selecione qual grupo de comissionamento aplicar.
                            </p>
                        </div>

                        <div>
                            <Label htmlFor="paymentInfo">Conta / PIX</Label>
                            <Textarea
                                id="paymentInfo"
                                value={formData.paymentInfo}
                                onChange={(e) => setFormData({ ...formData, paymentInfo: e.target.value })}
                                placeholder={'Chave PIX (CPF, e-mail, telefone ou aleatória)\nou Banco / Agência / Conta / Titular'}
                                rows={3}
                                maxLength={500}
                            />
                            <p className="text-xs text-gray-500 mt-1">
                                Dados para pagar a comissão do arquiteto.
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-3 justify-end pt-6">
                        <Button
                            variant="outline"
                            onClick={() => setIsFormDialogOpen(false)}
                            disabled={isSubmitting}
                        >
                            Cancelar
                        </Button>
                        <Button onClick={handleSubmit} disabled={isSubmitting}>
                            {isSubmitting ? 'Salvando...' : editingArchitect ? 'Salvar Alterações' : 'Criar Arquiteto'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* Ver dados do arquiteto (somente leitura) */}
            <Dialog open={!!viewingArchitect} onOpenChange={(open) => { if (!open) setViewingArchitect(null); }}>
                <DialogContent className="max-w-lg">
                    {viewingArchitect && (
                        <>
                            <DialogHeader>
                                <DialogTitle className="flex items-center gap-2">
                                    {viewingArchitect.name}
                                    {getStatusBadge(viewingArchitect.isActive)}
                                </DialogTitle>
                                <DialogDescription>Dados do arquiteto parceiro</DialogDescription>
                            </DialogHeader>

                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 pt-2 text-sm">
                                <div>
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">E-mail</dt>
                                    <dd className="text-gray-900 break-all">{viewingArchitect.email || '-'}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Telefone</dt>
                                    <dd className="text-gray-900">{formatPhone(viewingArchitect.phone) || '-'}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">CPF</dt>
                                    <dd className="text-gray-900">{formatDocument(viewingArchitect.document) || '-'}</dd>
                                </div>
                                <div>
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Data de Nascimento</dt>
                                    <dd className="text-gray-900">
                                        {viewingArchitect.birthDate
                                            ? new Date(viewingArchitect.birthDate).toLocaleDateString('pt-BR', { timeZone: 'UTC' })
                                            : '-'}
                                    </dd>
                                </div>
                                <div className="sm:col-span-2">
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Regra de Comissão</dt>
                                    <dd className="text-gray-900">{getCommissionLabel(viewingArchitect)}</dd>
                                </div>
                                <div className="sm:col-span-2">
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Conta / PIX</dt>
                                    {viewingArchitect.paymentInfo ? (
                                        <dd className="mt-1 flex items-start gap-2 rounded-md border bg-gray-50 p-3">
                                            <span className="flex-1 whitespace-pre-wrap break-words text-gray-900">
                                                {viewingArchitect.paymentInfo}
                                            </span>
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                onClick={() => copyPaymentInfo(viewingArchitect.paymentInfo || '')}
                                            >
                                                {copiedPayment ? <Check className="h-3 w-3 mr-1" /> : <Copy className="h-3 w-3 mr-1" />}
                                                {copiedPayment ? 'Copiado' : 'Copiar'}
                                            </Button>
                                        </dd>
                                    ) : (
                                        <dd className="text-gray-500">Não informado</dd>
                                    )}
                                </div>
                                {viewingArchitect.notes && (
                                    <div className="sm:col-span-2">
                                        <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Observações</dt>
                                        <dd className="text-gray-900 whitespace-pre-wrap">{viewingArchitect.notes}</dd>
                                    </div>
                                )}
                                <div className="sm:col-span-2">
                                    <dt className="text-xs font-medium uppercase tracking-wide text-gray-500">Cadastrado em</dt>
                                    <dd className="text-gray-900">{new Date(viewingArchitect.createdAt).toLocaleDateString('pt-BR')}</dd>
                                </div>
                            </dl>

                            <div className="flex gap-3 justify-end pt-6">
                                <Button variant="outline" onClick={() => setViewingArchitect(null)}>
                                    Fechar
                                </Button>
                                <Button
                                    onClick={() => {
                                        const a = viewingArchitect;
                                        setViewingArchitect(null);
                                        openEditDialog(a);
                                    }}
                                >
                                    <Edit className="h-4 w-4 mr-2" />
                                    Editar
                                </Button>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Delete Confirmation Dialog */}
            <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Excluir Arquiteto</DialogTitle>
                        <DialogDescription>
                            Tem certeza que deseja excluir este arquiteto?
                            Esta ação não pode ser desfeita.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="flex gap-3 justify-end pt-4">
                        <Button
                            variant="outline"
                            onClick={() => {
                                setShowDeleteConfirm(false);
                                setDeletingId(null);
                            }}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="destructive"
                            onClick={confirmDelete}
                            disabled={loadingAction === deletingId}
                        >
                            {loadingAction === deletingId ? 'Excluindo...' : 'Sim, Excluir'}
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
