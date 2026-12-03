'use client';

import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Parcela {
    dueDate: string;
    amountCents: number;
}

const hoje = () =>
    new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

const somarDias = (iso: string, dias: number) => {
    const d = new Date(`${iso}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
};

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Divide o total em parcelas iguais; os centavos que sobram vão para a primeira. */
export function dividirEmParcelas(totalCents: number, quantidade: number, primeiroVencimento: string, intervaloDias: number): Parcela[] {
    const n = Math.max(1, Math.floor(quantidade));
    const base = Math.floor(totalCents / n);
    const resto = totalCents - base * n;
    return Array.from({ length: n }, (_, i) => ({
        dueDate: somarDias(primeiroVencimento, i * intervaloDias),
        amountCents: base + (i === 0 ? resto : 0),
    }));
}

/**
 * Venda a prazo: gera os boletos do pedido em parcelas. Cada boleto vira uma duplicata da NF-e (A23), então
 * valem as regras da SEFAZ: soma igual ao total, vencimentos em ordem e nenhum no passado.
 */
export function GerarBoletosDialog({
    aberto,
    aoFechar,
    pedido,
    aoGerar,
}: {
    aberto: boolean;
    aoFechar: () => void;
    pedido: { id: string; number: number; totalCents: number };
    aoGerar: () => void;
}) {
    const [quantidade, setQuantidade] = useState(1);
    const [primeiro, setPrimeiro] = useState(() => somarDias(hoje(), 30));
    const [intervalo, setIntervalo] = useState(30);
    const [parcelas, setParcelas] = useState<Parcela[]>([]);
    const [salvando, setSalvando] = useState(false);

    useEffect(() => {
        if (aberto) setParcelas(dividirEmParcelas(pedido.totalCents, quantidade, primeiro, intervalo));
    }, [aberto, quantidade, primeiro, intervalo, pedido.totalCents]);

    const soma = useMemo(() => parcelas.reduce((s, p) => s + p.amountCents, 0), [parcelas]);
    const problemas = useMemo(() => {
        const lista: string[] = [];
        const h = hoje();
        if (soma !== pedido.totalCents) lista.push(`As parcelas somam ${reais(soma)}; o pedido é de ${reais(pedido.totalCents)}.`);
        parcelas.forEach((p, i) => {
            if (!p.dueDate || p.dueDate < h) lista.push(`Parcela ${i + 1}: o vencimento não pode ser no passado.`);
            if (i > 0 && p.dueDate < parcelas[i - 1].dueDate) lista.push(`Parcela ${i + 1}: vencimento antes da parcela anterior.`);
            if (p.amountCents <= 0) lista.push(`Parcela ${i + 1}: valor precisa ser maior que zero.`);
        });
        return lista;
    }, [parcelas, soma, pedido.totalCents]);

    async function gerar() {
        setSalvando(true);
        try {
            await api.post('/finance/invoices', { orderId: pedido.id, parcelas });
            toast.success(parcelas.length > 1 ? `${parcelas.length} boletos gerados.` : 'Boleto gerado.');
            aoGerar();
            aoFechar();
        } catch (e) {
            const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
            toast.error((Array.isArray(m) ? m.join(' ') : m) || 'Não foi possível gerar os boletos.', { duration: 12000 });
        } finally {
            setSalvando(false);
        }
    }

    return (
        <Dialog open={aberto} onOpenChange={(o) => !o && aoFechar()}>
            <DialogContent className="max-w-lg">
                <DialogHeader>
                    <DialogTitle>Gerar boletos do pedido #{pedido.number}</DialogTitle>
                    <DialogDescription>
                        Venda a prazo de {reais(pedido.totalCents)}. Cada boleto sai na nota fiscal como uma parcela (duplicata).
                    </DialogDescription>
                </DialogHeader>
                <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-1">
                        <Label>Parcelas</Label>
                        <Input type="number" min={1} max={24} value={quantidade} onChange={(e) => setQuantidade(Math.min(24, Math.max(1, Number(e.target.value) || 1)))} />
                    </div>
                    <div className="space-y-1">
                        <Label>1º vencimento</Label>
                        <Input type="date" min={hoje()} value={primeiro} onChange={(e) => setPrimeiro(e.target.value)} />
                    </div>
                    <div className="space-y-1">
                        <Label>A cada (dias)</Label>
                        <Input type="number" min={1} value={intervalo} onChange={(e) => setIntervalo(Math.max(1, Number(e.target.value) || 1))} />
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm tabular-nums">
                        <thead>
                            <tr className="text-left text-xs text-gray-500">
                                <th className="py-1 pr-3 font-medium">Parcela</th>
                                <th className="py-1 pr-3 font-medium">Vencimento</th>
                                <th className="py-1 font-medium">Valor (R$)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {parcelas.map((p, i) => (
                                <tr key={i} className="border-t">
                                    <td className="py-1 pr-3">{String(i + 1).padStart(3, '0')}</td>
                                    <td className="py-1 pr-3">
                                        <Input
                                            type="date"
                                            className="h-8"
                                            value={p.dueDate}
                                            onChange={(e) => setParcelas((l) => l.map((x, j) => (j === i ? { ...x, dueDate: e.target.value } : x)))}
                                        />
                                    </td>
                                    <td className="py-1">
                                        <Input
                                            type="number"
                                            step="0.01"
                                            min={0.01}
                                            className="h-8"
                                            value={(p.amountCents / 100).toFixed(2)}
                                            onChange={(e) =>
                                                setParcelas((l) => l.map((x, j) => (j === i ? { ...x, amountCents: Math.round(Number(e.target.value) * 100) || 0 } : x)))
                                            }
                                        />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <p className="text-sm text-gray-600">
                    Soma: <b className="tabular-nums">{reais(soma)}</b>
                </p>
                {problemas.length > 0 && (
                    <ul className="text-sm rounded border border-red-300 bg-red-50 text-red-800 p-2 list-disc pl-5">
                        {problemas.map((p) => (
                            <li key={p}>{p}</li>
                        ))}
                    </ul>
                )}
                <DialogFooter>
                    <Button variant="ghost" onClick={aoFechar}>
                        Cancelar
                    </Button>
                    <Button onClick={gerar} disabled={salvando || problemas.length > 0 || parcelas.length === 0}>
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : parcelas.length > 1 ? `Gerar ${parcelas.length} boletos` : 'Gerar boleto'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
