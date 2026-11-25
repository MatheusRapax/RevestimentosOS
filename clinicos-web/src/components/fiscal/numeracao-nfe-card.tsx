'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Ambiente = 'homologacao' | 'producao';

interface Faixa {
    environment: string;
    serie: number;
    ultimoNumero: number;
    proximoNumero: number;
}

interface EstadoNumeracao {
    ambienteDaLoja: Ambiente | null;
    numeracao: Faixa[] | null;
    serieNoServico: number | null;
    textoPadraoNoServico: string | null;
    seriePerfil: number | null;
    textoPadraoPerfil: string | null;
}

const NOME_AMBIENTE: Record<string, string> = { homologacao: 'Homologação', producao: 'Produção' };

function mensagemDoErro(e: unknown, padrao: string) {
    const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
    return (Array.isArray(m) ? m.join(' ') : m) || padrao;
}

/**
 * Numeração da NF-e no serviço fiscal (A22): último e próximo número por ambiente e série, e a ação de
 * administrador "Próximo número da NF-e" (por exemplo, para continuar a numeração de outro sistema).
 */
export function NumeracaoNfeCard({ clinicId }: { clinicId?: string }) {
    const [estado, setEstado] = useState<EstadoNumeracao | null>(null);
    const [erroConsulta, setErroConsulta] = useState<string | null>(null);
    const [carregando, setCarregando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const [ambiente, setAmbiente] = useState<Ambiente>('homologacao');
    const [serie, setSerie] = useState('');
    const [proximo, setProximo] = useState('');
    const headers = clinicId ? { 'X-Clinic-Id': clinicId } : {};

    const carregar = useCallback(async () => {
        setCarregando(true);
        try {
            const data: EstadoNumeracao = (await api.get('/fiscal/numeracao', { headers })).data;
            setEstado(data);
            setErroConsulta(null);
            // Sugestão inicial: a série do perfil e o ambiente em que a loja está; nada fixo
            setSerie((s) => (s === '' && data.seriePerfil != null ? String(data.seriePerfil) : s));
            if (data.ambienteDaLoja) setAmbiente(data.ambienteDaLoja);
        } catch (e) {
            setEstado(null);
            setErroConsulta(mensagemDoErro(e, 'Não foi possível consultar a numeração.'));
        } finally {
            setCarregando(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clinicId]);

    useEffect(() => {
        carregar();
    }, [carregar]);

    const faixaAtual = estado?.numeracao?.find((f) => f.environment === ambiente && String(f.serie) === serie);

    async function definir() {
        const serieN = Number(serie);
        const proximoN = Number(proximo);
        if (serie === '' || !Number.isInteger(serieN) || serieN < 0 || serieN > 889) {
            toast.error('Série da NF-e deve ser um número de 0 a 889.');
            return;
        }
        if (proximo === '' || !Number.isInteger(proximoN) || proximoN < 1 || proximoN > 999999999) {
            toast.error('Próximo número deve ser um número inteiro de 1 a 999999999.');
            return;
        }
        if (
            !window.confirm(
                `Definir o próximo número da NF-e em ${NOME_AMBIENTE[ambiente]}, série ${serieN}, como ${proximoN}?\n\n` +
                    'A próxima nota dessa série sai com esse número. Não dá para voltar para um número já usado.',
            )
        ) {
            return;
        }
        setSalvando(true);
        try {
            const r = (await api.put('/fiscal/numeracao', { environment: ambiente, serie: serieN, proximoNumero: proximoN }, { headers })).data;
            toast.success(`Próximo número da NF-e: ${r.proximoNumero} (${NOME_AMBIENTE[ambiente]}, série ${r.serie}).`);
            setProximo('');
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível definir o próximo número.'), { duration: 15000 });
        } finally {
            setSalvando(false);
        }
    }

    const serieDivergente =
        estado && estado.serieNoServico != null && estado.seriePerfil != null && estado.serieNoServico !== estado.seriePerfil;

    return (
        <div className="p-4 bg-gray-50 rounded-lg border space-y-3">
            <div>
                <p className="font-medium text-sm">Numeração da NF-e</p>
                <p className="text-xs text-gray-500">
                    Último número usado e próximo número de cada série, por ambiente, como estão no serviço fiscal. A série
                    padrão das notas vem do Perfil do Emitente.
                </p>
            </div>

            {carregando && !estado && (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Consultando o serviço fiscal…
                </p>
            )}
            {erroConsulta && <p className="text-sm rounded border border-red-300 bg-red-50 text-red-800 p-2">⛔ {erroConsulta}</p>}

            {estado && (
                <>
                    {estado.numeracao === null ? (
                        <p className="text-sm rounded border border-amber-300 bg-amber-50 text-amber-900 p-2">
                            O serviço fiscal ainda não informa a numeração. Ela aparece aqui quando o serviço for atualizado.
                        </p>
                    ) : estado.numeracao.length === 0 ? (
                        <p className="text-sm text-gray-600">Nenhuma nota emitida ainda; a numeração começa quando a primeira nota sair.</p>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm tabular-nums">
                                <thead>
                                    <tr className="text-left text-xs text-gray-500">
                                        <th className="py-1 pr-4 font-medium">Ambiente</th>
                                        <th className="py-1 pr-4 font-medium">Série</th>
                                        <th className="py-1 pr-4 font-medium">Último número</th>
                                        <th className="py-1 font-medium">Próximo número</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {estado.numeracao.map((f) => (
                                        <tr key={`${f.environment}-${f.serie}`} className="border-t">
                                            <td className="py-1 pr-4">{NOME_AMBIENTE[f.environment] ?? f.environment}</td>
                                            <td className="py-1 pr-4">{f.serie}</td>
                                            <td className="py-1 pr-4">{f.ultimoNumero}</td>
                                            <td className="py-1 font-semibold">{f.proximoNumero}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {serieDivergente && (
                        <p className="text-sm rounded border border-amber-300 bg-amber-50 text-amber-900 p-2">
                            ⚠️ A série no serviço fiscal ({estado.serieNoServico}) é diferente da do Perfil do Emitente ({estado.seriePerfil}).
                            Clique em <b>Salvar Perfil</b> para enviar a série do perfil.
                        </p>
                    )}

                    <div className="border-t pt-3 space-y-2">
                        <p className="text-sm font-medium">Próximo número da NF-e</p>
                        <p className="text-xs text-gray-500">
                            Use para continuar a numeração de outro sistema (informe o número seguinte à última nota autorizada
                            lá). O serviço fiscal recusa número igual ou menor que um já usado.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                            <div className="space-y-1">
                                <Label>Ambiente</Label>
                                <Select value={ambiente} onValueChange={(v) => setAmbiente(v as Ambiente)}>
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="homologacao">Homologação</SelectItem>
                                        <SelectItem value="producao">Produção</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                            <div className="space-y-1">
                                <Label>Série</Label>
                                <Input type="number" min={0} max={889} value={serie} onChange={(e) => setSerie(e.target.value)} />
                            </div>
                            <div className="space-y-1">
                                <Label>Próximo número</Label>
                                <Input
                                    type="number"
                                    min={1}
                                    value={proximo}
                                    onChange={(e) => setProximo(e.target.value)}
                                    placeholder={faixaAtual ? `hoje: ${faixaAtual.proximoNumero}` : 'número da próxima nota'}
                                />
                            </div>
                            <Button type="button" variant="outline" onClick={definir} disabled={salvando || carregando}>
                                {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Definir próximo número'}
                            </Button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
