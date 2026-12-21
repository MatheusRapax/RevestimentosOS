'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Loader2, Search, UserCheck, Users } from 'lucide-react';
import { formatDocument } from '@/lib/masks';
import { CAMPOS_DO_CLIENTE, ROTULO_DO_CAMPO, faltasDoCliente, type CampoDoCliente } from '@/lib/cliente-campos';
import { CustomerFormDialog } from '@/components/customers/customer-form-dialog';
import { useAuth } from '@/hooks/use-auth';

type Acao = 'aprovar' | 'converter';

interface Pendencia {
    quoteId: string;
    acao: Acao;
    clienteId: string | null;
    clienteNome: string;
    faltas: CampoDoCliente[];
    fazer: () => Promise<unknown>;
    depois: (r: unknown) => void;
}

interface ClienteDaBusca {
    id: string;
    name: string;
    type?: 'PF' | 'PJ';
    document?: string | null;
    city?: string | null;
    state?: string | null;
    zipCode?: string | null;
    address?: string | null;
    addressNumber?: string | null;
    neighborhood?: string | null;
    isActive?: boolean;
}

const TEXTO_DA_ACAO: Record<Acao, string> = { aprovar: 'aprovar o orçamento', converter: 'converter em pedido' };

/** O servidor recusou porque o cliente está incompleto? Devolve o que ele mandou. */
function clienteIncompleto(err: unknown) {
    const d = (err as { response?: { data?: { code?: string; customerId?: string; customerName?: string; faltas?: { campo: string }[] } } })?.response?.data;
    if (d?.code !== 'CLIENTE_INCOMPLETO') return null;
    const faltas = (d.faltas ?? []).map((f) => f.campo).filter((c): c is CampoDoCliente => (CAMPOS_DO_CLIENTE as readonly string[]).includes(c));
    return { clienteId: d.customerId ?? null, clienteNome: d.customerName ?? 'do orçamento', faltas };
}

/**
 * Aprovar ou converter orçamento exige cliente completo (o servidor confere). Quando falta algo, abre uma janela para
 * completar o cadastro ali mesmo ou associar o orçamento a um cliente já cadastrado, e então repete a ação sozinho.
 *
 * Uso: `const cliente = useClienteDoOrcamento();` → `cliente.executar({ quoteId, acao, fazer, depois })` e renderizar `cliente.dialogo`.
 * Erro que não é de cliente incompleto é repassado ao chamador.
 */
export function useClienteDoOrcamento() {
    const [pendencia, setPendencia] = useState<Pendencia | null>(null);

    const executar = async (p: Omit<Pendencia, 'clienteId' | 'clienteNome' | 'faltas'>) => {
        try {
            p.depois(await p.fazer());
            return true;
        } catch (err) {
            const inc = clienteIncompleto(err);
            if (!inc) throw err;
            setPendencia({ ...p, ...inc });
            return false;
        }
    };

    // Depois de completar/associar, tenta de novo; se ainda faltar algo (ex.: escolheu outro cliente incompleto), a janela volta
    const tentarDeNovo = async () => {
        if (!pendencia) return;
        const p = pendencia;
        setPendencia(null);
        try {
            await executar(p);
        } catch (err) {
            const m = (err as { response?: { data?: { message?: string } } })?.response?.data?.message;
            toast.error(m || `Não foi possível ${TEXTO_DA_ACAO[p.acao]}.`);
        }
    };

    const dialogo = <ClienteDoOrcamentoDialog pendencia={pendencia} onClose={() => setPendencia(null)} onResolvido={tentarDeNovo} />;
    return { executar, dialogo };
}

function ClienteDoOrcamentoDialog({ pendencia, onClose, onResolvido }: { pendencia: Pendencia | null; onClose: () => void; onResolvido: () => void }) {
    const { user, activeClinic } = useAuth();
    const permissoes = user?.clinics.find((c) => c.id === activeClinic)?.permissions || [];
    const pode = (p: string) => Boolean(user?.isSuperAdmin) || permissoes.includes(p);
    const podeEditarCliente = pode('customer.update');
    const podeTrocarCliente = pode('quote.update');

    const [editando, setEditando] = useState(false);
    const [busca, setBusca] = useState('');
    const [resultados, setResultados] = useState<ClienteDaBusca[]>([]);
    const [buscando, setBuscando] = useState(false);
    const [associando, setAssociando] = useState<string | null>(null);
    const seq = useRef(0);

    useEffect(() => {
        setEditando(false);
        setBusca('');
        setResultados([]);
    }, [pendencia?.quoteId, pendencia?.clienteId]);

    // Busca por nome, ou por CPF/CNPJ quando só tem números
    useEffect(() => {
        const termo = busca.trim();
        if (termo.length < 2) {
            setResultados([]);
            return;
        }
        const n = ++seq.current;
        const t = setTimeout(async () => {
            setBuscando(true);
            try {
                const digitos = termo.replace(/\D/g, '');
                const params = digitos.length >= 3 && /^[\d.\-/\s]+$/.test(termo) ? { document: digitos } : { name: termo };
                const { data } = await api.get('/customers', { params });
                if (n !== seq.current) return;
                const lista: ClienteDaBusca[] = (Array.isArray(data) ? data : data?.data ?? []).filter((c: ClienteDaBusca) => c.isActive !== false && c.id !== pendencia?.clienteId);
                setResultados(lista.slice(0, 8));
            } catch {
                if (n === seq.current) setResultados([]);
            } finally {
                if (n === seq.current) setBuscando(false);
            }
        }, 300);
        return () => clearTimeout(t);
    }, [busca, pendencia?.clienteId]);

    const associar = async (c: ClienteDaBusca) => {
        if (!pendencia) return;
        setAssociando(c.id);
        try {
            await api.patch(`/quotes/${pendencia.quoteId}/cliente`, { customerId: c.id });
            toast.success(`Orçamento associado a ${c.name}.`);
            onResolvido();
        } catch (err) {
            const m = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
            toast.error((Array.isArray(m) ? m.join(' ') : m) || 'Não foi possível trocar o cliente do orçamento.');
        } finally {
            setAssociando(null);
        }
    };

    if (!pendencia) return null;
    const faltando = pendencia.faltas.map((f) => ROTULO_DO_CAMPO[f]).join(', ');

    return (
        <>
            <Dialog open={!editando} onOpenChange={(o) => !o && onClose()}>
                <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Complete o cliente para {TEXTO_DA_ACAO[pendencia.acao]}</DialogTitle>
                        <DialogDescription>
                            O pedido precisa do cliente com os dados de nota e entrega. O cadastro de <b>{pendencia.clienteNome}</b> está sem:{' '}
                            <b>{faltando || 'dados obrigatórios'}</b>.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="space-y-4">
                        <div className="rounded-lg border p-4 space-y-2">
                            <p className="font-medium text-gray-900 flex items-center gap-2">
                                <UserCheck className="h-4 w-4" /> Completar o cadastro de {pendencia.clienteNome}
                            </p>
                            {podeEditarCliente && pendencia.clienteId ? (
                                <Button onClick={() => setEditando(true)}>Completar cadastro</Button>
                            ) : (
                                <>
                                    <Button disabled title="Peça a quem pode editar clientes para corrigir o cadastro">
                                        Completar cadastro
                                    </Button>
                                    <p className="text-sm text-red-800">Peça a quem pode editar clientes para corrigir o cadastro.</p>
                                </>
                            )}
                        </div>

                        <div className="rounded-lg border p-4 space-y-3">
                            <p className="font-medium text-gray-900 flex items-center gap-2">
                                <Users className="h-4 w-4" /> Ou associar a um cliente já cadastrado
                            </p>
                            {podeTrocarCliente ? (
                                <>
                                    <div className="relative">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                                        <Input className="pl-9" placeholder="Buscar por nome ou CPF/CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar cliente cadastrado" />
                                    </div>
                                    {buscando && (
                                        <p className="text-sm text-gray-500 flex items-center gap-2">
                                            <Loader2 className="h-4 w-4 animate-spin" /> Buscando...
                                        </p>
                                    )}
                                    {!buscando && busca.trim().length >= 2 && resultados.length === 0 && <p className="text-sm text-gray-500">Nenhum cliente encontrado.</p>}
                                    <ul className="divide-y rounded border empty:hidden">
                                        {resultados.map((c) => {
                                            const faltas = faltasDoCliente(c);
                                            return (
                                                <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
                                                    <div className="min-w-0">
                                                        <p className="font-medium text-sm text-gray-900 truncate">{c.name}</p>
                                                        <p className="text-xs text-gray-500">
                                                            {formatDocument(c.document ?? undefined, c.type) || 'sem CPF/CNPJ'}
                                                            {c.city ? ` · ${c.city}${c.state ? `/${c.state}` : ''}` : ''}
                                                        </p>
                                                        {faltas.length === 0 ? (
                                                            <span className="text-xs font-medium text-emerald-700">Cadastro completo</span>
                                                        ) : (
                                                            <span className="text-xs text-amber-700">Falta: {faltas.map((f) => ROTULO_DO_CAMPO[f]).join(', ')}</span>
                                                        )}
                                                    </div>
                                                    <Button size="sm" variant="outline" disabled={associando !== null} onClick={() => associar(c)}>
                                                        {associando === c.id ? 'Associando...' : 'Usar este'}
                                                    </Button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </>
                            ) : (
                                <p className="text-sm text-red-800">Peça a quem pode editar orçamentos para trocar o cliente.</p>
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <Button variant="outline" onClick={onClose}>
                            Agora não
                        </Button>
                    </div>
                </DialogContent>
            </Dialog>

            {pendencia.clienteId && (
                <CustomerFormDialog
                    open={editando}
                    customerId={pendencia.clienteId}
                    destacar={pendencia.faltas}
                    aviso={`Preencha os campos em vermelho. Ao salvar, o sistema tenta ${TEXTO_DA_ACAO[pendencia.acao]} de novo.`}
                    onClose={() => setEditando(false)}
                    onSaved={() => {
                        setEditando(false);
                        onResolvido();
                    }}
                />
            )}
        </>
    );
}
