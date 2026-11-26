'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { FileText, Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';

interface Entrega {
    logradouro: string;
    numero?: string;
    complemento?: string;
    bairro: string;
    municipio: string;
    codigoMunicipio: string;
    uf: string;
    cep: string;
    cnpjCpf?: string;
    nome?: string;
    ie?: string;
}

interface PedidoDadosNota {
    id: string;
    entregaEndereco?: Entrega | null;
    volumesQuantidade?: number | null;
    volumesEspecie?: string | null;
    volumesMarca?: string | null;
    pesoBrutoKg?: number | null;
    pesoLiquidoKg?: number | null;
}

const VAZIO: Entrega = { logradouro: '', numero: '', complemento: '', bairro: '', municipio: '', codigoMunicipio: '', uf: '', cep: '', cnpjCpf: '', nome: '', ie: '' };

/**
 * Dados do pedido que vão na NF-e além dos itens (A23): entrega em endereço diferente do cadastro do cliente e
 * os volumes transportados. Tudo opcional.
 */
export function DadosDaNotaCard({ pedido, aoSalvar }: { pedido: PedidoDadosNota; aoSalvar: () => void }) {
    const [aberto, setAberto] = useState(false);
    const [outroEndereco, setOutroEndereco] = useState(false);
    const [outraPessoa, setOutraPessoa] = useState(false);
    const [entrega, setEntrega] = useState<Entrega>(VAZIO);
    const [vol, setVol] = useState({ quantidade: '', especie: '', marca: '', bruto: '', liquido: '' });
    const [salvando, setSalvando] = useState(false);

    function abrir() {
        const e = pedido.entregaEndereco;
        setOutroEndereco(!!e);
        setOutraPessoa(!!e?.cnpjCpf);
        setEntrega(e ? { ...VAZIO, ...e } : VAZIO);
        setVol({
            quantidade: pedido.volumesQuantidade ? String(pedido.volumesQuantidade) : '',
            especie: pedido.volumesEspecie ?? '',
            marca: pedido.volumesMarca ?? '',
            bruto: pedido.pesoBrutoKg ? String(pedido.pesoBrutoKg) : '',
            liquido: pedido.pesoLiquidoKg ? String(pedido.pesoLiquidoKg) : '',
        });
        setAberto(true);
    }

    async function salvar() {
        setSalvando(true);
        try {
            const numero = (v: string) => (v.trim() ? Number(v.replace(',', '.')) : null);
            const entregaEndereco = outroEndereco
                ? {
                      ...entrega,
                      uf: entrega.uf.toUpperCase(),
                      ...(outraPessoa ? {} : { cnpjCpf: '', nome: '', ie: '' }),
                  }
                : null;
            await api.patch(`/orders/${pedido.id}/dados-da-nota`, {
                entregaEndereco,
                volumesQuantidade: vol.quantidade.trim() ? Math.round(Number(vol.quantidade)) : null,
                volumesEspecie: vol.especie,
                volumesMarca: vol.marca,
                pesoBrutoKg: numero(vol.bruto),
                pesoLiquidoKg: numero(vol.liquido),
            });
            toast.success('Dados da nota salvos.');
            setAberto(false);
            aoSalvar();
        } catch (e) {
            const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
            toast.error((Array.isArray(m) ? m.join(' ') : m) || 'Não foi possível salvar.', { duration: 12000 });
        } finally {
            setSalvando(false);
        }
    }

    const e = pedido.entregaEndereco;
    const campo = (k: keyof Entrega, rotulo: string, extra: Record<string, unknown> = {}) => (
        <div className="space-y-1">
            <Label>{rotulo}</Label>
            <Input value={entrega[k] ?? ''} onChange={(ev) => setEntrega({ ...entrega, [k]: ev.target.value })} {...extra} />
        </div>
    );

    return (
        <div className="bg-gray-50 rounded-xl p-4">
            <div className="flex justify-between items-center mb-3">
                <h3 className="font-medium text-gray-900 flex items-center gap-2">
                    <FileText className="h-4 w-4" />
                    Dados da nota fiscal
                </h3>
                <Button variant="ghost" size="sm" onClick={abrir}>
                    Editar
                </Button>
            </div>
            <div className="space-y-1 text-sm">
                <p>
                    <span className="text-gray-500">Entrega na nota: </span>
                    {e ? (
                        <>
                            {e.logradouro}, {e.numero} - {e.bairro}, {e.municipio}/{e.uf}
                            {e.nome ? ` (recebedor: ${e.nome})` : ''}
                        </>
                    ) : (
                        'no endereço do cliente'
                    )}
                </p>
                <p>
                    <span className="text-gray-500">Volumes: </span>
                    {pedido.volumesQuantidade || pedido.volumesEspecie
                        ? [pedido.volumesQuantidade, pedido.volumesEspecie, pedido.pesoBrutoKg ? `${pedido.pesoBrutoKg} kg` : null].filter(Boolean).join(' · ')
                        : 'não informados'}
                </p>
            </div>

            <Dialog open={aberto} onOpenChange={setAberto}>
                <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Dados da nota fiscal</DialogTitle>
                        <DialogDescription>Saem na NF-e deste pedido. Tudo opcional.</DialogDescription>
                    </DialogHeader>

                    <label className="flex items-center gap-2 text-sm font-medium">
                        <input type="checkbox" checked={outroEndereco} onChange={(ev) => setOutroEndereco(ev.target.checked)} />
                        Entregar em endereço diferente do cadastro do cliente
                    </label>
                    {outroEndereco && (
                        <div className="space-y-3 border rounded-lg p-3">
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                                <div className="sm:col-span-3">{campo('logradouro', 'Logradouro')}</div>
                                {campo('numero', 'Número')}
                                <div className="sm:col-span-2">{campo('complemento', 'Complemento')}</div>
                                <div className="sm:col-span-2">{campo('bairro', 'Bairro')}</div>
                                <div className="sm:col-span-2">{campo('municipio', 'Município')}</div>
                                {campo('codigoMunicipio', 'Código IBGE', { inputMode: 'numeric', maxLength: 7 })}
                                {campo('uf', 'UF', { maxLength: 2 })}
                                {campo('cep', 'CEP', { inputMode: 'numeric' })}
                            </div>
                            <label className="flex items-center gap-2 text-sm">
                                <input type="checkbox" checked={outraPessoa} onChange={(ev) => setOutraPessoa(ev.target.checked)} />
                                Quem recebe é outra pessoa (não o cliente)
                            </label>
                            {outraPessoa && (
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {campo('cnpjCpf', 'CPF/CNPJ do recebedor')}
                                    {campo('nome', 'Nome do recebedor')}
                                    {campo('ie', 'IE do recebedor (se contribuinte)')}
                                </div>
                            )}
                            <p className="text-xs text-gray-500">
                                Se for o próprio cliente, não precisa preencher o recebedor: a nota usa a inscrição estadual dele.
                            </p>
                        </div>
                    )}

                    <div className="space-y-2">
                        <p className="text-sm font-medium">Volumes transportados</p>
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                            <div className="space-y-1">
                                <Label>Quantidade</Label>
                                <Input type="number" min={0} value={vol.quantidade} onChange={(ev) => setVol({ ...vol, quantidade: ev.target.value })} />
                            </div>
                            <div className="space-y-1">
                                <Label>Espécie</Label>
                                <Input value={vol.especie} placeholder="ex.: caixa" onChange={(ev) => setVol({ ...vol, especie: ev.target.value })} />
                            </div>
                            <div className="space-y-1">
                                <Label>Marca</Label>
                                <Input value={vol.marca} onChange={(ev) => setVol({ ...vol, marca: ev.target.value })} />
                            </div>
                            <div className="space-y-1">
                                <Label>Peso bruto (kg)</Label>
                                <Input inputMode="decimal" value={vol.bruto} onChange={(ev) => setVol({ ...vol, bruto: ev.target.value })} />
                            </div>
                            <div className="space-y-1">
                                <Label>Peso líquido (kg)</Label>
                                <Input inputMode="decimal" value={vol.liquido} onChange={(ev) => setVol({ ...vol, liquido: ev.target.value })} />
                            </div>
                        </div>
                    </div>

                    <DialogFooter>
                        <Button variant="ghost" onClick={() => setAberto(false)}>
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
