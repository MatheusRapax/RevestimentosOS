'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { calcularPagamento } from '@/lib/taxas-maquininha';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Taxa {
    id: string;
    metodo: string;
    parcelas: number;
    percentual: number;
    tarifaFixaCents: number;
    repassar: boolean;
    ativo: boolean;
    observacao: string | null;
}

export const NOME_METODO: Record<string, string> = {
    DEBIT_CARD: 'Cartão de débito',
    CREDIT_CARD: 'Cartão de crédito',
    PIX: 'PIX',
    CASH: 'Dinheiro',
    BOLETO: 'Boleto',
    TRANSFER: 'Transferência',
};

const pct = (v: number) => `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`;
const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const numero = (v: string) => Number(v.replace(',', '.'));

function mensagemDoErro(e: unknown, padrao: string) {
    const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
    return (Array.isArray(m) ? m.join(' ') : m) || padrao;
}

const VAZIO = { metodo: 'CREDIT_CARD', parcelas: '1', percentual: '', tarifa: '', repassar: false, ativo: true, observacao: '' };

/**
 * Taxas da maquininha da loja, por forma de pagamento e número de parcelas (crédito). Repassada: o cliente paga o
 * acréscimo e a loja recebe o valor do pedido inteiro. Absorvida: o cliente paga o normal e a loja recebe menos.
 */
export function TaxasMaquininhaCard() {
    const [taxas, setTaxas] = useState<Taxa[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [editando, setEditando] = useState<Taxa | 'nova' | null>(null);
    const [form, setForm] = useState(VAZIO);
    const [salvando, setSalvando] = useState(false);
    const [exemplo, setExemplo] = useState<{ cobradoCents: number; taxaCents: number; liquidoCents: number } | null>(null);

    const carregar = useCallback(async () => {
        setCarregando(true);
        try {
            setTaxas((await api.get('/pagamentos/taxas')).data);
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível carregar as taxas.'));
        } finally {
            setCarregando(false);
        }
    }, []);

    useEffect(() => {
        carregar();
    }, [carregar]);

    // exemplo em R$ 1.000,00 com a taxa em edição, calculado como o sistema calcula no pagamento
    useEffect(() => {
        if (editando === null) return;
        const p = numero(form.percentual);
        if (form.percentual.trim() === '' || !(p >= 0 && p < 100)) {
            setExemplo(null);
            return;
        }
        const fixa = Math.round(numero(form.tarifa || '0') * 100) || 0;
        setExemplo(calcularPagamento(100000, { percentual: p, tarifaFixaCents: fixa, repassar: form.repassar }));
    }, [form, editando]);

    function abrir(t: Taxa | 'nova') {
        setForm(
            t === 'nova'
                ? VAZIO
                : {
                      metodo: t.metodo,
                      parcelas: String(t.parcelas),
                      percentual: String(t.percentual).replace('.', ','),
                      tarifa: t.tarifaFixaCents ? (t.tarifaFixaCents / 100).toFixed(2).replace('.', ',') : '',
                      repassar: t.repassar,
                      ativo: t.ativo,
                      observacao: t.observacao ?? '',
                  },
        );
        setEditando(t);
    }

    async function salvar() {
        const percentual = numero(form.percentual);
        if (form.percentual.trim() === '' || !(percentual >= 0 && percentual <= 100)) {
            toast.error('Informe a taxa entre 0% e 100%.');
            return;
        }
        const corpo = {
            metodo: form.metodo,
            parcelas: form.metodo === 'CREDIT_CARD' ? Number(form.parcelas) : 1,
            percentual,
            tarifaFixaCents: Math.round(numero(form.tarifa || '0') * 100) || 0,
            repassar: form.repassar,
            ativo: form.ativo,
            observacao: form.observacao,
        };
        setSalvando(true);
        try {
            if (editando === 'nova') await api.post('/pagamentos/taxas', corpo);
            else if (editando) await api.patch(`/pagamentos/taxas/${editando.id}`, corpo);
            toast.success('Taxa salva. Vale para os próximos pagamentos.');
            setEditando(null);
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível salvar a taxa.'), { duration: 12000 });
        } finally {
            setSalvando(false);
        }
    }

    async function remover(t: Taxa) {
        if (!window.confirm(`Remover a taxa de ${NOME_METODO[t.metodo] ?? t.metodo}${t.metodo === 'CREDIT_CARD' ? ` ${t.parcelas}x` : ''}? Os pagamentos já registrados não mudam.`)) return;
        try {
            await api.delete(`/pagamentos/taxas/${t.id}`);
            toast.success('Taxa removida.');
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível remover a taxa.'));
        }
    }

    return (
        <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
                <div>
                    <CardTitle>Taxas da maquininha</CardTitle>
                    <CardDescription>
                        Taxa de cada forma de pagamento (no crédito, por número de parcelas). Repassada: o cliente paga o acréscimo e
                        a loja recebe o valor do pedido inteiro. Absorvida: o cliente paga o normal e a loja recebe o valor menos a
                        taxa. Forma sem taxa cadastrada: sem taxa.
                    </CardDescription>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={() => abrir('nova')}>
                    Nova taxa
                </Button>
            </CardHeader>
            <CardContent>
                {carregando ? (
                    <p className="flex items-center gap-2 text-sm text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
                    </p>
                ) : taxas.length === 0 ? (
                    <p className="text-sm text-gray-500">Nenhuma taxa cadastrada: os pagamentos entram sem taxa.</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm tabular-nums">
                            <thead>
                                <tr className="text-left text-xs text-gray-500">
                                    <th className="py-1 pr-3 font-medium">Forma</th>
                                    <th className="py-1 pr-3 font-medium">Parcelas</th>
                                    <th className="py-1 pr-3 font-medium">Taxa</th>
                                    <th className="py-1 pr-3 font-medium">Quem paga</th>
                                    <th className="py-1 font-medium"></th>
                                </tr>
                            </thead>
                            <tbody>
                                {taxas.map((t) => (
                                    <tr key={t.id} className={`border-t ${t.ativo ? '' : 'text-gray-400'}`}>
                                        <td className="py-1.5 pr-3">{NOME_METODO[t.metodo] ?? t.metodo}</td>
                                        <td className="py-1.5 pr-3">{t.metodo === 'CREDIT_CARD' ? (t.parcelas === 1 ? 'à vista' : `${t.parcelas}x`) : '—'}</td>
                                        <td className="py-1.5 pr-3">
                                            {pct(t.percentual)}
                                            {t.tarifaFixaCents > 0 && ` + ${reais(t.tarifaFixaCents)}`}
                                        </td>
                                        <td className="py-1.5 pr-3">
                                            {t.repassar ? 'Cliente (repassada)' : 'Loja (absorvida)'}
                                            {!t.ativo && ' · inativa'}
                                        </td>
                                        <td className="py-1.5 text-right whitespace-nowrap">
                                            <Button type="button" variant="ghost" size="sm" onClick={() => abrir(t)}>
                                                Editar
                                            </Button>
                                            <Button type="button" variant="ghost" size="sm" onClick={() => remover(t)}>
                                                Remover
                                            </Button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </CardContent>

            <Dialog open={editando !== null} onOpenChange={(o) => !o && setEditando(null)}>
                <DialogContent className="max-w-md">
                    <DialogHeader>
                        <DialogTitle>{editando === 'nova' ? 'Nova taxa da maquininha' : 'Editar taxa da maquininha'}</DialogTitle>
                        <DialogDescription>Use a taxa do contrato com a operadora da maquininha.</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1 col-span-2 sm:col-span-1">
                            <Label>Forma de pagamento</Label>
                            <select className="w-full h-9 px-2 border rounded-md text-sm bg-white" value={form.metodo} onChange={(e) => setForm({ ...form, metodo: e.target.value, parcelas: '1' })}>
                                {Object.entries(NOME_METODO).map(([v, n]) => (
                                    <option key={v} value={v}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1 col-span-2 sm:col-span-1">
                            <Label>Parcelas</Label>
                            <select
                                className="w-full h-9 px-2 border rounded-md text-sm bg-white disabled:bg-gray-100"
                                value={form.parcelas}
                                disabled={form.metodo !== 'CREDIT_CARD'}
                                onChange={(e) => setForm({ ...form, parcelas: e.target.value })}
                            >
                                {Array.from({ length: 24 }, (_, i) => i + 1).map((n) => (
                                    <option key={n} value={n}>
                                        {n === 1 ? 'à vista (1x)' : `${n}x`}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>Taxa (%)</Label>
                            <Input inputMode="decimal" value={form.percentual} placeholder="0,00" onChange={(e) => setForm({ ...form, percentual: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Tarifa fixa (R$, opcional)</Label>
                            <Input inputMode="decimal" value={form.tarifa} placeholder="0,00" onChange={(e) => setForm({ ...form, tarifa: e.target.value })} />
                        </div>
                        <div className="space-y-1 col-span-2">
                            <Label>Quem paga a taxa</Label>
                            <div className="flex flex-col gap-1 text-sm">
                                <label className="flex items-center gap-2">
                                    <input type="radio" checked={!form.repassar} onChange={() => setForm({ ...form, repassar: false })} />
                                    A loja absorve (o cliente paga o valor normal)
                                </label>
                                <label className="flex items-center gap-2">
                                    <input type="radio" checked={form.repassar} onChange={() => setForm({ ...form, repassar: true })} />
                                    Repassar ao cliente (acrescenta ao valor cobrado)
                                </label>
                            </div>
                        </div>
                        {exemplo && (
                            <p className="col-span-2 text-xs rounded bg-gray-50 border p-2 text-gray-700 tabular-nums">
                                Exemplo, pedido de {reais(100000)}: cliente paga <b>{reais(exemplo.cobradoCents)}</b>, taxa da maquininha{' '}
                                {reais(exemplo.taxaCents)}, a loja recebe <b>{reais(exemplo.liquidoCents)}</b>.
                            </p>
                        )}
                        <label className="col-span-2 flex items-center gap-2 text-sm">
                            <input type="checkbox" checked={form.ativo} onChange={(e) => setForm({ ...form, ativo: e.target.checked })} />
                            Ativa
                        </label>
                        <div className="space-y-1 col-span-2">
                            <Label>Observação</Label>
                            <Input value={form.observacao} maxLength={200} placeholder="ex.: maquininha da operadora X" onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setEditando(null)}>
                            Cancelar
                        </Button>
                        <Button onClick={salvar} disabled={salvando}>
                            {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Salvar'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </Card>
    );
}
