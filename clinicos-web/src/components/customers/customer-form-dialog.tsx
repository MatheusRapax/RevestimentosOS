'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Loader2, Search } from 'lucide-react';
import { maskCPF, maskCNPJ, maskPhone, maskCEP, maskDate, unmask, formatDocument, formatPhone } from '@/lib/masks';
import { fetchCepInfo, fetchCnpjInfo } from '@/lib/brasil-api';
import type { CampoDoCliente } from '@/lib/cliente-campos';
import { cn } from '@/lib/utils';

export interface ClienteSalvo {
    id: string;
    name: string;
    [k: string]: unknown;
}

interface CustomerFormDialogProps {
    open: boolean;
    /** Cliente a editar (carregado pelo id). Sem id, o diálogo cadastra um cliente novo. */
    customerId: string | null;
    onClose: () => void;
    /** Chamado depois de salvar, com o cliente como o servidor devolveu. */
    onSaved: (cliente: ClienteSalvo) => void;
    /** Campos com problema: ficam em vermelho e o primeiro recebe o foco. */
    destacar?: CampoDoCliente[];
    /** Texto acima do formulário (ex.: o que a revisão fiscal ou o orçamento pediu). */
    aviso?: ReactNode;
}

/**
 * Bloco de um campo, fora do componente principal (definido lá dentro, o React recriaria o input a cada tecla).
 * Fica em vermelho quando a revisão fiscal ou o orçamento apontou problema nele.
 */
function Campo({ campo, rotulo, destacado, className, children }: { campo: CampoDoCliente; rotulo: ReactNode; destacado: boolean; className?: string; children: ReactNode }) {
    return (
        <div data-campo={campo} className={className}>
            <Label htmlFor={campo} className={cn(destacado && 'text-red-600')}>
                {rotulo}
                {destacado && <span className="ml-1 text-xs font-normal">(corrigir)</span>}
            </Label>
            {children}
        </div>
    );
}

interface Arquiteto {
    id: string;
    name: string;
}

const emptyForm = {
    name: '',
    type: 'PF' as 'PF' | 'PJ',
    email: '',
    phone: '',
    document: '',
    stateRegistration: '',
    address: '',
    addressNumber: '',
    complement: '',
    neighborhood: '',
    city: '',
    state: '',
    zipCode: '',
    birthDate: '',
    architectId: '',
    indicadorIe: '9', // 1=contribuinte, 2=isento, 9=não contribuinte (padrão varejo)
    municipioIbge: '',
    consumidorFinal: true,
};

type Formulario = typeof emptyForm;

/** Mensagem do servidor (o class-validator manda uma lista). */
const mensagemDoErro = (err: unknown, padrao: string) => {
    const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
    return Array.isArray(m) ? m.join(' ') : m || padrao;
};

/**
 * Formulário de criar/editar cliente, usado na página de Clientes, na revisão fiscal da nota e no orçamento.
 * Erro ao salvar mantém o que foi digitado e mostra o motivo.
 */
export function CustomerFormDialog({ open, customerId, onClose, onSaved, destacar = [], aviso }: CustomerFormDialogProps) {
    const [formData, setFormData] = useState<Formulario>(emptyForm);
    const [architects, setArchitects] = useState<Arquiteto[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState('');
    const [isFetchingCep, setIsFetchingCep] = useState(false);
    const [isFetchingCnpj, setIsFetchingCnpj] = useState(false);
    const corpoRef = useRef<HTMLDivElement>(null);
    const destaques = new Set(destacar);

    // Carrega o cliente (e os arquitetos) toda vez que o diálogo abre
    useEffect(() => {
        if (!open) return;
        let cancelado = false;
        setFormError('');
        api.get('/architects')
            .then((r) => !cancelado && setArchitects(r.data))
            .catch(() => undefined);
        if (!customerId) {
            setFormData(emptyForm);
            return;
        }
        setIsLoading(true);
        api.get(`/customers/${customerId}`)
            .then(({ data: c }) => {
                if (cancelado) return;
                setFormData({
                    name: c.name || '',
                    type: c.type || 'PF',
                    email: c.email || '',
                    phone: formatPhone(c.phone),
                    document: formatDocument(c.document, c.type),
                    stateRegistration: c.stateRegistration || '',
                    address: c.address || '',
                    addressNumber: c.addressNumber || '',
                    complement: c.complement || '',
                    neighborhood: c.neighborhood || '',
                    city: c.city || '',
                    state: c.state || '',
                    zipCode: c.zipCode ? maskCEP(c.zipCode) : '',
                    birthDate: c.birthDate ? new Date(c.birthDate).toLocaleDateString('pt-BR') : '',
                    architectId: c.architectId || '',
                    indicadorIe: c.indicadorIe != null ? String(c.indicadorIe) : '9',
                    municipioIbge: c.municipioIbge || '',
                    consumidorFinal: c.consumidorFinal ?? true,
                });
            })
            .catch((err) => !cancelado && setFormError(mensagemDoErro(err, 'Não foi possível carregar o cliente.')))
            .finally(() => !cancelado && setIsLoading(false));
        return () => {
            cancelado = true;
        };
    }, [open, customerId]);

    // Leva o operador ao primeiro campo com problema
    const primeiro = destacar[0];
    useEffect(() => {
        if (!open || isLoading || !primeiro) return;
        const t = setTimeout(() => {
            const bloco = corpoRef.current?.querySelector<HTMLElement>(`[data-campo="${primeiro}"]`);
            if (!bloco) return;
            bloco.scrollIntoView({ block: 'center', behavior: 'smooth' });
            bloco.querySelector<HTMLElement>('input, button')?.focus({ preventScroll: true });
        }, 150);
        return () => clearTimeout(t);
    }, [open, isLoading, primeiro]);

    // A1: lookups (CEP/CNPJ) só preenchem campos vazios — nunca sobrescrevem o que o usuário digitou.
    const keepField = (current: string, incoming?: string | null) => (current && current.trim() ? current : incoming || current);

    const handleCepBlur = async (cep: string) => {
        if (!cep || cep.replace(/\D/g, '').length !== 8) return;
        setIsFetchingCep(true);
        try {
            const data = await fetchCepInfo(cep);
            if (data) {
                setFormData((prev) => ({
                    ...prev,
                    address: keepField(prev.address, data.street),
                    neighborhood: keepField(prev.neighborhood, data.neighborhood),
                    city: keepField(prev.city, data.city),
                    state: keepField(prev.state, data.state),
                }));
            }
        } finally {
            setIsFetchingCep(false);
        }
    };

    const handleCnpjBlur = async (cnpj: string) => {
        if (!cnpj || cnpj.replace(/\D/g, '').length !== 14) return;
        setIsFetchingCnpj(true);
        try {
            const data = await fetchCnpjInfo(cnpj);
            if (data) {
                setFormData((prev) => ({
                    ...prev,
                    name: keepField(prev.name, data.razao_social),
                    zipCode: keepField(prev.zipCode, data.cep ? maskCEP(data.cep) : ''),
                    address: keepField(prev.address, data.logradouro),
                    addressNumber: keepField(prev.addressNumber, data.numero),
                    complement: keepField(prev.complement, data.complemento),
                    neighborhood: keepField(prev.neighborhood, data.bairro),
                    city: keepField(prev.city, data.municipio),
                    state: keepField(prev.state, data.uf),
                    municipioIbge: keepField(prev.municipioIbge, data.codigo_municipio_ibge ? String(data.codigo_municipio_ibge) : ''),
                    phone: keepField(prev.phone, data.ddd_telefone_1 ? maskPhone(data.ddd_telefone_1) : ''),
                    email: keepField(prev.email, data.email),
                }));
            }
        } finally {
            setIsFetchingCnpj(false);
        }
    };

    const handleSubmit = async () => {
        if (!formData.name.trim()) {
            setFormError('Nome é obrigatório');
            return;
        }
        try {
            setIsSubmitting(true);
            setFormError('');
            const payload = {
                ...formData,
                email: formData.email?.trim() || undefined,
                document: unmask(formData.document) || undefined,
                phone: unmask(formData.phone) || undefined,
                zipCode: unmask(formData.zipCode) || undefined,
                state: formData.state.trim().toUpperCase(),
                birthDate: formData.birthDate ? new Date(formData.birthDate.split('/').reverse().join('-')).toISOString() : undefined,
                architectId: formData.architectId && formData.architectId !== 'none' ? formData.architectId : undefined,
                indicadorIe: formData.indicadorIe ? Number(formData.indicadorIe) : undefined,
                municipioIbge: formData.municipioIbge?.trim() || undefined,
                consumidorFinal: !!formData.consumidorFinal,
            };
            const { data } = customerId ? await api.patch(`/customers/${customerId}`, payload) : await api.post('/customers', payload);
            onSaved(data);
        } catch (err) {
            // mantém o que foi digitado
            setFormError(mensagemDoErro(err, 'Erro ao salvar cliente'));
        } finally {
            setIsSubmitting(false);
        }
    };

    const set = <K extends keyof Formulario>(campo: K, valor: Formulario[K]) => setFormData((prev) => ({ ...prev, [campo]: valor }));

    const marca = (campo: CampoDoCliente) =>
        destaques.has(campo) ? 'border-red-500 ring-2 ring-red-200 focus-visible:ring-red-300' : undefined;

    return (
        <Dialog open={open} onOpenChange={(o) => !o && !isSubmitting && onClose()}>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                    <DialogTitle>{customerId ? 'Editar Cliente' : 'Novo Cliente'}</DialogTitle>
                    <DialogDescription>
                        {customerId ? 'Atualize as informações do cliente' : 'Preencha os dados para cadastrar um novo cliente'}
                    </DialogDescription>
                </DialogHeader>

                {aviso && <div className="rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{aviso}</div>}

                {formError && <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded text-sm">{formError}</div>}

                {isLoading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-gray-500">
                        <Loader2 className="h-5 w-5 animate-spin" /> Carregando cliente...
                    </div>
                ) : (
                    <div ref={corpoRef}>
                        <div className="grid grid-cols-2 gap-4 pt-4">
                            <Campo campo="name" destacado={destaques.has('name')} rotulo={<>Nome <span className="text-red-500">*</span></>} className="col-span-2">
                                <Input id="name" className={marca('name')} aria-invalid={destaques.has('name')} value={formData.name} onChange={(e) => set('name', e.target.value)} placeholder="Nome completo ou razão social" />
                            </Campo>

                            <Campo campo="type" destacado={destaques.has('type')} rotulo="Tipo">
                                <Select value={formData.type} onValueChange={(v) => set('type', v as 'PF' | 'PJ')}>
                                    <SelectTrigger id="type">
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="PF">Pessoa Física</SelectItem>
                                        <SelectItem value="PJ">Pessoa Jurídica</SelectItem>
                                    </SelectContent>
                                </Select>
                            </Campo>

                            <Campo campo="document" destacado={destaques.has('document')} rotulo={formData.type === 'PF' ? 'CPF' : 'CNPJ'}>
                                <div className="relative">
                                    <Input
                                        id="document"
                                        aria-invalid={destaques.has('document')}
                                        value={formData.document}
                                        onChange={(e) => set('document', formData.type === 'PF' ? maskCPF(e.target.value) : maskCNPJ(e.target.value))}
                                        onBlur={() => formData.type === 'PJ' && handleCnpjBlur(formData.document)}
                                        placeholder={formData.type === 'PF' ? '000.000.000-00' : '00.000.000/0001-00'}
                                        className={cn(formData.type === 'PJ' && 'pr-10', marca('document'))}
                                    />
                                    {formData.type === 'PJ' && (
                                        <button
                                            type="button"
                                            onClick={() => handleCnpjBlur(formData.document)}
                                            disabled={isFetchingCnpj || formData.document.replace(/\D/g, '').length !== 14}
                                            className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-primary transition-colors disabled:opacity-50"
                                            title="Buscar CNPJ"
                                        >
                                            {isFetchingCnpj ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                        </button>
                                    )}
                                </div>
                            </Campo>

                            {formData.type === 'PF' && (
                                <Campo campo="birthDate" destacado={destaques.has('birthDate')} rotulo="Data de Nascimento">
                                    <Input id="birthDate" value={formData.birthDate || ''} onChange={(e) => set('birthDate', maskDate(e.target.value))} placeholder="DD/MM/AAAA" maxLength={10} />
                                </Campo>
                            )}

                            {formData.type === 'PJ' && (
                                <Campo campo="stateRegistration" destacado={destaques.has('stateRegistration')} rotulo="Inscrição Estadual">
                                    <Input id="stateRegistration" className={marca('stateRegistration')} aria-invalid={destaques.has('stateRegistration')} value={formData.stateRegistration} onChange={(e) => set('stateRegistration', e.target.value)} />
                                </Campo>
                            )}

                            <Campo campo="email" destacado={destaques.has('email')} rotulo="E-mail">
                                <Input id="email" type="email" className={marca('email')} value={formData.email} onChange={(e) => set('email', e.target.value)} placeholder="email@exemplo.com" />
                            </Campo>

                            <Campo campo="phone" destacado={destaques.has('phone')} rotulo="Telefone">
                                <Input id="phone" className={marca('phone')} value={formData.phone} onChange={(e) => set('phone', maskPhone(e.target.value))} placeholder="(11) 99999-9999" maxLength={15} />
                            </Campo>

                            <Campo campo="zipCode" destacado={destaques.has('zipCode')} rotulo="CEP">
                                <div className="relative">
                                    <Input
                                        id="zipCode"
                                        aria-invalid={destaques.has('zipCode')}
                                        value={formData.zipCode}
                                        onChange={(e) => set('zipCode', maskCEP(e.target.value))}
                                        onBlur={() => handleCepBlur(formData.zipCode)}
                                        placeholder="00000-000"
                                        maxLength={9}
                                        className={cn('pr-10', marca('zipCode'))}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => handleCepBlur(formData.zipCode)}
                                        disabled={isFetchingCep || formData.zipCode.replace(/\D/g, '').length !== 8}
                                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-primary transition-colors disabled:opacity-50"
                                        title="Buscar CEP"
                                    >
                                        {isFetchingCep ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                                    </button>
                                </div>
                            </Campo>

                            <Campo campo="address" destacado={destaques.has('address')} rotulo="Endereço">
                                <Input id="address" className={marca('address')} aria-invalid={destaques.has('address')} value={formData.address} onChange={(e) => set('address', e.target.value)} placeholder="Rua, avenida..." />
                            </Campo>

                            <Campo campo="addressNumber" destacado={destaques.has('addressNumber')} rotulo="Número">
                                <Input id="addressNumber" className={marca('addressNumber')} aria-invalid={destaques.has('addressNumber')} value={formData.addressNumber} maxLength={20} onChange={(e) => set('addressNumber', e.target.value)} placeholder="123 ou S/N" />
                            </Campo>

                            <Campo campo="complement" destacado={destaques.has('complement')} rotulo="Complemento">
                                <Input id="complement" className={marca('complement')} value={formData.complement} maxLength={100} onChange={(e) => set('complement', e.target.value)} placeholder="Apto, sala, bloco (opcional)" />
                            </Campo>

                            <Campo campo="neighborhood" destacado={destaques.has('neighborhood')} rotulo="Bairro">
                                <Input id="neighborhood" className={marca('neighborhood')} aria-invalid={destaques.has('neighborhood')} value={formData.neighborhood} maxLength={100} onChange={(e) => set('neighborhood', e.target.value)} />
                            </Campo>

                            <Campo campo="city" destacado={destaques.has('city')} rotulo="Cidade">
                                <Input id="city" className={marca('city')} aria-invalid={destaques.has('city')} value={formData.city} onChange={(e) => set('city', e.target.value)} />
                            </Campo>

                            <Campo campo="state" destacado={destaques.has('state')} rotulo="Estado">
                                <Input id="state" className={marca('state')} aria-invalid={destaques.has('state')} value={formData.state} onChange={(e) => set('state', e.target.value.toUpperCase())} placeholder="SP" maxLength={2} />
                            </Campo>

                            <Campo campo="architectId" destacado={destaques.has('architectId')} rotulo="Arquiteto Vinculado">
                                <Select value={formData.architectId || 'none'} onValueChange={(v) => set('architectId', v)}>
                                    <SelectTrigger id="architectId">
                                        <SelectValue placeholder="Selecione (opcional)" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="none">Nenhum</SelectItem>
                                        {architects.map((arch) => (
                                            <SelectItem key={arch.id} value={arch.id}>
                                                {arch.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </Campo>
                        </div>

                        <div className="border-t pt-4 mt-4">
                            <h3 className="text-sm font-medium text-gray-900 mb-3">Dados Fiscais (NF-e)</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <Campo campo="indicadorIe" destacado={destaques.has('indicadorIe')} rotulo="Indicador de IE">
                                    <Select value={formData.indicadorIe} onValueChange={(v) => set('indicadorIe', v)}>
                                        <SelectTrigger id="indicadorIe" className={marca('indicadorIe')} aria-invalid={destaques.has('indicadorIe')}>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="1">1 - Contribuinte de ICMS</SelectItem>
                                            <SelectItem value="2">2 - Isento de Inscrição Estadual</SelectItem>
                                            <SelectItem value="9">9 - Não contribuinte</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </Campo>
                                <Campo campo="consumidorFinal" destacado={destaques.has('consumidorFinal')} rotulo="Consumidor Final">
                                    <Select value={formData.consumidorFinal ? 'sim' : 'nao'} onValueChange={(v) => set('consumidorFinal', v === 'sim')}>
                                        <SelectTrigger id="consumidorFinal">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="sim">Sim</SelectItem>
                                            <SelectItem value="nao">Não</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </Campo>
                                <Campo campo="municipioIbge" destacado={destaques.has('municipioIbge')} rotulo="Código do Município (IBGE)">
                                    <Input
                                        id="municipioIbge"
                                        className={marca('municipioIbge')}
                                        aria-invalid={destaques.has('municipioIbge')}
                                        value={formData.municipioIbge}
                                        onChange={(e) => set('municipioIbge', e.target.value.replace(/\D/g, '').slice(0, 7))}
                                        placeholder="7 dígitos — casa com a UF"
                                        maxLength={7}
                                    />
                                </Campo>
                            </div>
                        </div>
                    </div>
                )}

                <div className="flex gap-3 justify-end pt-6">
                    <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
                        Cancelar
                    </Button>
                    <Button onClick={handleSubmit} disabled={isSubmitting || isLoading}>
                        {isSubmitting ? 'Salvando...' : customerId ? 'Salvar Alterações' : 'Criar Cliente'}
                    </Button>
                </div>
            </DialogContent>
        </Dialog>
    );
}
