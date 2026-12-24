'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { AlertTriangle } from 'lucide-react';

export type DecisaoDeCusto = 'SISTEMA' | 'NOTA' | 'MEDIA';

interface PrecoDeVenda {
    cents: number | null;
    segueOCusto: boolean;
}

/** Produto cujo custo na nota diverge do cadastro (vem do servidor, código COST_DIVERGENCE / PO_DIVERGENCE). */
export interface DivergenciaDeCusto {
    productId: string;
    nome: string;
    cobertura: number | null;
    saldoAntes: number;
    quantidadeEntrando: number;
    custoAtualCents: number;
    custoNotaCents: number;
    custoMediaCents: number;
    manualPrice: boolean;
    preco: { atual: PrecoDeVenda; seNota: PrecoDeVenda; seMedia: PrecoDeVenda };
}

export interface AprovacaoDaEntrada {
    justification?: string;
    supervisorEmail?: string;
    supervisorPassword?: string;
    costDecisions?: Record<string, DecisaoDeCusto>;
}

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    /** Divergências pedido de compra x nota (texto). */
    divergences: string[];
    costDivergences: DivergenciaDeCusto[];
    isLoading?: boolean;
    error?: string;
    onApprove: (aprovacao: AprovacaoDaEntrada) => void;
}

const brl = (cents: number) =>
    (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/** Custo da caixa e, em produto de área, também o do m² — para não confundir um com o outro. */
function Custo({ cents, cobertura }: { cents: number; cobertura: number | null }) {
    return (
        <span className="tabular-nums">
            <span className="font-semibold">{brl(cents)}</span>
            <span className="text-muted-foreground">/cx</span>
            {cobertura && cobertura > 0 ? (
                <span className="block text-xs text-muted-foreground">
                    {brl(Math.round(cents / cobertura))}/m²
                </span>
            ) : null}
        </span>
    );
}

const OPCOES: { key: DecisaoDeCusto; titulo: string }[] = [
    { key: 'SISTEMA', titulo: 'Manter o do sistema' },
    { key: 'NOTA', titulo: 'Usar o da nota' },
    { key: 'MEDIA', titulo: 'Média ponderada' },
];

export function AprovacaoEntradaDialog({ open, onOpenChange, divergences, costDivergences, isLoading, error, onApprove }: Props) {
    const [justification, setJustification] = useState('');
    const [supervisorEmail, setSupervisorEmail] = useState('');
    const [supervisorPassword, setSupervisorPassword] = useState('');
    const [decisoes, setDecisoes] = useState<Record<string, DecisaoDeCusto>>({});

    // Mantém só as escolhas dos produtos que ainda estão na lista
    useEffect(() => {
        setDecisoes(prev => {
            const next: Record<string, DecisaoDeCusto> = {};
            costDivergences.forEach(d => { if (prev[d.productId]) next[d.productId] = prev[d.productId]; });
            return next;
        });
    }, [costDivergences]);

    const temPedido = divergences.length > 0;
    const temCusto = costDivergences.length > 0;
    const faltaEscolher = costDivergences.some(d => !decisoes[d.productId]);
    const podeAprovar = !isLoading && !faltaEscolher && (!temPedido || justification.trim().length >= 5);

    const escolherTodos = (d: DecisaoDeCusto) =>
        setDecisoes(Object.fromEntries(costDivergences.map(c => [c.productId, d])));

    const custoDaOpcao = (c: DivergenciaDeCusto, d: DecisaoDeCusto) =>
        d === 'SISTEMA' ? c.custoAtualCents : d === 'NOTA' ? c.custoNotaCents : c.custoMediaCents;
    const precoDaOpcao = (c: DivergenciaDeCusto, d: DecisaoDeCusto) =>
        d === 'SISTEMA' ? c.preco.atual : d === 'NOTA' ? c.preco.seNota : c.preco.seMedia;

    const titulo = temPedido && temCusto
        ? 'Divergências na nota: pedido e custo'
        : temPedido
            ? 'Divergência Detectada (Preço / Quantidade)'
            : 'Custo da nota diferente do cadastro';

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className={temCusto ? 'sm:max-w-[860px] max-h-[90vh] overflow-y-auto' : 'sm:max-w-[500px]'}>
                <DialogHeader>
                    <DialogTitle className="text-red-600 flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5" />
                        {titulo}
                    </DialogTitle>
                    <DialogDescription>
                        {temPedido && 'Foram encontradas divergências entre esta Nota Fiscal e o Pedido de Compra original. '}
                        {temCusto && 'O custo de alguns produtos na nota é diferente do custo cadastrado. Escolha qual custo o produto deve ter. '}
                        A liberação é de Gerente ou Administrador.
                    </DialogDescription>
                </DialogHeader>

                <div className="py-2 space-y-5">
                    {temPedido && (
                        <div className="space-y-3">
                            <div className="bg-muted p-3 rounded-md text-sm space-y-2 max-h-[200px] overflow-y-auto">
                                {divergences.map((div, i) => (
                                    <div key={i} className="text-destructive font-medium">{div}</div>
                                ))}
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="justification">Justificativa da Aprovação</Label>
                                <Textarea
                                    id="justification"
                                    placeholder="Explique o motivo da divergência para aprovar..."
                                    value={justification}
                                    onChange={(e) => setJustification(e.target.value)}
                                />
                            </div>
                        </div>
                    )}

                    {temCusto && (
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm font-medium">Custo do produto</p>
                                {costDivergences.length > 1 && (
                                    <div className="flex flex-wrap gap-2">
                                        <Button type="button" size="sm" variant="outline" onClick={() => escolherTodos('SISTEMA')}>Manter todos</Button>
                                        <Button type="button" size="sm" variant="outline" onClick={() => escolherTodos('NOTA')}>Nota em todos</Button>
                                        <Button type="button" size="sm" variant="outline" onClick={() => escolherTodos('MEDIA')}>Média em todos</Button>
                                    </div>
                                )}
                            </div>

                            {costDivergences.map(c => {
                                const escolhida = decisoes[c.productId];
                                const diff = c.custoAtualCents > 0
                                    ? ((c.custoNotaCents - c.custoAtualCents) / c.custoAtualCents) * 100
                                    : 0;
                                return (
                                    <div key={c.productId} className="rounded-md border p-3 space-y-3">
                                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                                            <p className="font-medium text-sm">{c.nome}</p>
                                            <p className="text-xs text-muted-foreground tabular-nums">
                                                Em estoque: {c.saldoAntes} cx · Entrando: {c.quantidadeEntrando} cx ·{' '}
                                                <span className={diff > 0 ? 'text-red-600 font-medium' : 'text-green-700 font-medium'}>
                                                    nota {diff > 0 ? '+' : ''}{diff.toFixed(1).replace('.', ',')}%
                                                </span>
                                            </p>
                                        </div>

                                        <div role="radiogroup" aria-label={`Custo de ${c.nome}`} className="grid gap-2 sm:grid-cols-3">
                                            {OPCOES.map(op => {
                                                const ativo = escolhida === op.key;
                                                const preco = precoDaOpcao(c, op.key);
                                                return (
                                                    <button
                                                        key={op.key}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={ativo}
                                                        onClick={() => setDecisoes(prev => ({ ...prev, [c.productId]: op.key }))}
                                                        className={`text-left rounded-md border p-2.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${ativo ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted'}`}
                                                    >
                                                        <span className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                                            <span className={`h-3 w-3 rounded-full border ${ativo ? 'border-primary bg-primary' : 'border-muted-foreground'}`} />
                                                            {op.titulo}
                                                        </span>
                                                        <span className="mt-1 block">
                                                            <Custo cents={custoDaOpcao(c, op.key)} cobertura={c.cobertura} />
                                                        </span>
                                                        <span className="mt-1 block text-xs text-muted-foreground">
                                                            {preco.segueOCusto && preco.cents != null
                                                                ? <>Venda: {brl(preco.cents)}/cx</>
                                                                : c.manualPrice
                                                                    ? 'Preço manual: não muda'
                                                                    : preco.cents != null
                                                                        ? <>Venda: {brl(preco.cents)}/cx (não muda)</>
                                                                        : null}
                                                        </span>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                            <p className="text-xs text-muted-foreground">
                                A média é ponderada pelas caixas em estoque e as que estão entrando. O valor da nota continua registrado
                                na entrada e no contas a pagar, qualquer que seja a escolha.
                            </p>
                        </div>
                    )}

                    <div className="pt-2 border-t space-y-4">
                        <p className="text-xs text-muted-foreground">
                            Se você não for Gerente ou Administrador, solicite a liberação de um supervisor abaixo:
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div className="space-y-2">
                                <Label htmlFor="supervisorEmail">E-mail do Supervisor</Label>
                                <input
                                    id="supervisorEmail"
                                    type="email"
                                    autoComplete="off"
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                                    placeholder="admin@loja.com"
                                    value={supervisorEmail}
                                    onChange={(e) => setSupervisorEmail(e.target.value)}
                                />
                            </div>
                            <div className="space-y-2">
                                <Label htmlFor="supervisorPassword">Senha do Supervisor</Label>
                                <input
                                    id="supervisorPassword"
                                    type="password"
                                    autoComplete="new-password"
                                    className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                                    value={supervisorPassword}
                                    onChange={(e) => setSupervisorPassword(e.target.value)}
                                />
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div className="bg-destructive/15 text-destructive p-3 rounded-md flex items-center gap-2 text-sm font-medium">
                            <AlertTriangle className="h-4 w-4" />
                            {error}
                        </div>
                    )}
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
                    <Button
                        variant="destructive"
                        onClick={() => onApprove({
                            justification: temPedido ? justification : undefined,
                            supervisorEmail: supervisorEmail || undefined,
                            supervisorPassword: supervisorPassword || undefined,
                            costDecisions: temCusto ? decisoes : undefined,
                        })}
                        disabled={!podeAprovar}
                    >
                        {temCusto && !temPedido ? 'Aprovar e confirmar' : 'Aprovar Divergência'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
