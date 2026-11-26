'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Regra {
    id: string;
    regime: number;
    cst: string;
    aliquotaPis: number;
    aliquotaCofins: number;
    vigenciaInicio: string;
    vigenciaFim: string | null;
    observacao: string | null;
    vigente: boolean;
}

interface EmVigor {
    regime: number;
    origem: 'loja' | 'sistema' | null;
    cst: string | null;
    aliquotaPis: number | null;
    aliquotaCofins: number | null;
}

/** CST que o serviço fiscal aceita para PIS/COFINS (o servidor confere de novo). */
const CSTS: [string, string][] = [
    ['01', '01 – Tributável, alíquota básica'],
    ['02', '02 – Tributável, alíquota diferenciada'],
    ['04', '04 – Monofásica, revenda a alíquota zero'],
    ['05', '05 – Substituição tributária'],
    ['06', '06 – Alíquota zero'],
    ['07', '07 – Isenta'],
    ['08', '08 – Sem incidência'],
    ['09', '09 – Com suspensão'],
    ['49', '49 – Outras operações de saída'],
    ['99', '99 – Outras operações'],
];
const REGIMES: Record<number, string> = { 1: 'Simples Nacional', 2: 'Simples (excesso de sublimite)', 3: 'Regime Normal' };

const pct = (v: number | null) => (v == null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}%`);
const dataBr = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '';
const dataIso = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso)) : '';
const numero = (v: string) => Number(v.replace(',', '.'));

function mensagemDoErro(e: unknown, padrao: string) {
    const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
    return (Array.isArray(m) ? m.join(' ') : m) || padrao;
}

const VAZIO = { regime: '1', cst: '01', aliquotaPis: '', aliquotaCofins: '', vigenciaInicio: '', vigenciaFim: '', observacao: '' };

/**
 * Regras de PIS/COFINS da loja. Os valores vêm do contador; a regra da loja vigente vale sobre a do sistema no cálculo
 * da nota. Sem regra da loja, vale a do sistema (mostrada aqui só para consulta).
 */
export function RegrasPisCofinsCard({ clinicId }: { clinicId?: string }) {
    const [daLoja, setDaLoja] = useState<Regra[]>([]);
    const [emVigor, setEmVigor] = useState<EmVigor[]>([]);
    const [carregando, setCarregando] = useState(false);
    const [editando, setEditando] = useState<Regra | 'nova' | null>(null);
    const [form, setForm] = useState(VAZIO);
    const [salvando, setSalvando] = useState(false);
    const headers = clinicId ? { 'X-Clinic-Id': clinicId } : {};

    const carregar = useCallback(async () => {
        setCarregando(true);
        try {
            const r = (await api.get('/fiscal/regras-pis-cofins', { headers })).data;
            setDaLoja(r.daLoja);
            setEmVigor(r.emVigor);
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível carregar as regras de PIS/COFINS.'));
        } finally {
            setCarregando(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clinicId]);

    useEffect(() => {
        carregar();
    }, [carregar]);

    function abrir(r: Regra | 'nova') {
        setForm(
            r === 'nova'
                ? VAZIO
                : {
                      regime: String(r.regime),
                      cst: r.cst,
                      aliquotaPis: String(r.aliquotaPis).replace('.', ','),
                      aliquotaCofins: String(r.aliquotaCofins).replace('.', ','),
                      vigenciaInicio: dataIso(r.vigenciaInicio),
                      vigenciaFim: dataIso(r.vigenciaFim),
                      observacao: r.observacao ?? '',
                  },
        );
        setEditando(r);
    }

    async function salvar() {
        const pis = numero(form.aliquotaPis);
        const cofins = numero(form.aliquotaCofins);
        if (form.aliquotaPis.trim() === '' || !(pis >= 0 && pis <= 100) || form.aliquotaCofins.trim() === '' || !(cofins >= 0 && cofins <= 100)) {
            toast.error('Informe as alíquotas de PIS e COFINS entre 0 e 100.');
            return;
        }
        const corpo = {
            regime: Number(form.regime),
            cst: form.cst,
            aliquotaPis: pis,
            aliquotaCofins: cofins,
            ...(form.vigenciaInicio ? { vigenciaInicio: form.vigenciaInicio } : {}),
            ...(form.vigenciaFim ? { vigenciaFim: form.vigenciaFim } : {}),
            observacao: form.observacao,
        };
        setSalvando(true);
        try {
            if (editando === 'nova') await api.post('/fiscal/regras-pis-cofins', corpo, { headers });
            else if (editando) await api.patch(`/fiscal/regras-pis-cofins/${editando.id}`, corpo, { headers });
            toast.success('Regra de PIS/COFINS salva. Vale para as próximas notas.');
            setEditando(null);
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível salvar a regra.'), { duration: 12000 });
        } finally {
            setSalvando(false);
        }
    }

    async function encerrar(r: Regra) {
        if (!window.confirm(`Encerrar a regra ${REGIMES[r.regime]} (CST ${r.cst}) agora? As próximas notas passam a usar outra regra (ou a do sistema).`)) return;
        try {
            await api.post(`/fiscal/regras-pis-cofins/${r.id}/encerrar`, {}, { headers });
            toast.success('Vigência encerrada.');
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível encerrar a regra.'));
        }
    }

    return (
        <div className="p-4 bg-gray-50 rounded-lg border space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <p className="font-medium text-sm">PIS/COFINS da loja</p>
                    <p className="text-xs text-gray-500">
                        CST e alíquotas que vão nas notas, conforme o contador. A regra da loja vale sobre a padrão do sistema.
                    </p>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => abrir('nova')}>
                    Nova regra
                </Button>
            </div>

            {carregando && daLoja.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
                </p>
            ) : (
                <>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm tabular-nums">
                            <thead>
                                <tr className="text-left text-xs text-gray-500">
                                    <th className="py-1 pr-3 font-medium">Valendo hoje</th>
                                    <th className="py-1 pr-3 font-medium">CST</th>
                                    <th className="py-1 pr-3 font-medium">PIS</th>
                                    <th className="py-1 pr-3 font-medium">COFINS</th>
                                    <th className="py-1 font-medium">Origem</th>
                                </tr>
                            </thead>
                            <tbody>
                                {emVigor.map((v) => (
                                    <tr key={v.regime} className="border-t">
                                        <td className="py-1 pr-3">{REGIMES[v.regime]}</td>
                                        <td className="py-1 pr-3">{v.cst ?? '—'}</td>
                                        <td className="py-1 pr-3">{pct(v.aliquotaPis)}</td>
                                        <td className="py-1 pr-3">{pct(v.aliquotaCofins)}</td>
                                        <td className="py-1 text-gray-600">
                                            {v.origem === 'loja' ? 'regra da loja' : v.origem === 'sistema' ? 'padrão do sistema' : 'sem regra (0%)'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    <div className="border-t pt-3 space-y-2">
                        <p className="text-sm font-medium">Regras cadastradas pela loja</p>
                        {daLoja.length === 0 ? (
                            <p className="text-sm text-gray-500">Nenhuma ainda: valem as regras padrão do sistema.</p>
                        ) : (
                            <div className="overflow-x-auto">
                                <table className="w-full text-sm tabular-nums">
                                    <thead>
                                        <tr className="text-left text-xs text-gray-500">
                                            <th className="py-1 pr-3 font-medium">Regime</th>
                                            <th className="py-1 pr-3 font-medium">CST</th>
                                            <th className="py-1 pr-3 font-medium">PIS</th>
                                            <th className="py-1 pr-3 font-medium">COFINS</th>
                                            <th className="py-1 pr-3 font-medium">Vigência</th>
                                            <th className="py-1 font-medium"></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {daLoja.map((r) => (
                                            <tr key={r.id} className={`border-t ${r.vigente ? '' : 'text-gray-400'}`}>
                                                <td className="py-1 pr-3">{REGIMES[r.regime]}</td>
                                                <td className="py-1 pr-3">{r.cst}</td>
                                                <td className="py-1 pr-3">{pct(r.aliquotaPis)}</td>
                                                <td className="py-1 pr-3">{pct(r.aliquotaCofins)}</td>
                                                <td className="py-1 pr-3 whitespace-nowrap">
                                                    {dataBr(r.vigenciaInicio)} – {r.vigenciaFim ? dataBr(r.vigenciaFim) : 'sem fim'}
                                                    {r.vigente && <span className="ml-2 text-xs text-green-700">vigente</span>}
                                                </td>
                                                <td className="py-1 text-right whitespace-nowrap">
                                                    <Button type="button" variant="ghost" size="sm" onClick={() => abrir(r)}>
                                                        Editar
                                                    </Button>
                                                    {r.vigente && (
                                                        <Button type="button" variant="ghost" size="sm" onClick={() => encerrar(r)}>
                                                            Encerrar
                                                        </Button>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </>
            )}

            <Dialog open={editando !== null} onOpenChange={(o) => !o && setEditando(null)}>
                <DialogContent className="max-w-lg">
                    <DialogHeader>
                        <DialogTitle>{editando === 'nova' ? 'Nova regra de PIS/COFINS' : 'Editar regra de PIS/COFINS'}</DialogTitle>
                        <DialogDescription>Use os valores informados pelo contador da loja.</DialogDescription>
                    </DialogHeader>
                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1 col-span-2">
                            <Label>Regime tributário</Label>
                            <select className="w-full h-9 px-2 border rounded-md text-sm bg-white" value={form.regime} onChange={(e) => setForm({ ...form, regime: e.target.value })}>
                                {Object.entries(REGIMES).map(([v, n]) => (
                                    <option key={v} value={v}>
                                        {v} – {n}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1 col-span-2">
                            <Label>CST de PIS/COFINS</Label>
                            <select className="w-full h-9 px-2 border rounded-md text-sm bg-white" value={form.cst} onChange={(e) => setForm({ ...form, cst: e.target.value })}>
                                {CSTS.map(([v, n]) => (
                                    <option key={v} value={v}>
                                        {n}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-1">
                            <Label>Alíquota de PIS (%)</Label>
                            <Input inputMode="decimal" value={form.aliquotaPis} placeholder="0,00" onChange={(e) => setForm({ ...form, aliquotaPis: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Alíquota de COFINS (%)</Label>
                            <Input inputMode="decimal" value={form.aliquotaCofins} placeholder="0,00" onChange={(e) => setForm({ ...form, aliquotaCofins: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Vale a partir de</Label>
                            <Input type="date" value={form.vigenciaInicio} onChange={(e) => setForm({ ...form, vigenciaInicio: e.target.value })} />
                        </div>
                        <div className="space-y-1">
                            <Label>Até (opcional)</Label>
                            <Input type="date" value={form.vigenciaFim} onChange={(e) => setForm({ ...form, vigenciaFim: e.target.value })} />
                        </div>
                        <div className="space-y-1 col-span-2">
                            <Label>Observação</Label>
                            <Input value={form.observacao} maxLength={500} placeholder="ex.: orientação do contador em 26/11/2026" onChange={(e) => setForm({ ...form, observacao: e.target.value })} />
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
        </div>
    );
}
