'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

interface EstadoLogo {
    origem: 'loja' | 'modelo-orcamento' | null;
    enviadoEm: string | null;
    enviadoPeloErp: boolean;
    erro: string | null;
}

const ORIGEM: Record<string, string> = {
    loja: 'logo da loja (cadastro da loja)',
    'modelo-orcamento': 'logo do modelo de orçamento padrão',
};

/**
 * Logo da loja no DANFE (A23). Não há logo novo para cadastrar: vale o logo da loja e, se ele estiver vazio, o do
 * modelo de orçamento padrão. O sistema envia sozinho ao serviço fiscal; aqui aparecem o resultado e a recusa.
 */
export function LogoLojaCard({ clinicId }: { clinicId?: string }) {
    const [url, setUrl] = useState<string | null>(null);
    const [estado, setEstado] = useState<EstadoLogo | null>(null);
    const [carregando, setCarregando] = useState(false);
    const [enviando, setEnviando] = useState(false);
    const headers = clinicId ? { 'X-Clinic-Id': clinicId } : {};

    const carregar = useCallback(async () => {
        setCarregando(true);
        try {
            setEstado((await api.get('/fiscal/logo/estado', { headers })).data);
        } catch {
            setEstado(null);
        }
        try {
            const r = await api.get('/fiscal/logo', { headers, responseType: 'blob' });
            setUrl((antigo) => {
                if (antigo) URL.revokeObjectURL(antigo);
                return URL.createObjectURL(r.data as Blob);
            });
        } catch {
            setUrl((antigo) => {
                if (antigo) URL.revokeObjectURL(antigo);
                return null;
            });
        } finally {
            setCarregando(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clinicId]);

    useEffect(() => {
        carregar();
    }, [carregar]);

    async function enviarDeNovo() {
        setEnviando(true);
        try {
            const r = (await api.post('/fiscal/logo/sincronizar', {}, { headers })).data;
            if (r.ok && r.acao === 'enviado') toast.success('Logo enviado ao serviço fiscal.');
            else if (r.ok) toast.info('A loja não tem logo para enviar.');
            else toast.error(r.message || 'O logo não foi enviado.', { duration: 15000 });
        } catch (e) {
            const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
            toast.error((Array.isArray(m) ? m.join(' ') : m) || 'Não foi possível enviar o logo.');
        } finally {
            setEnviando(false);
            carregar();
        }
    }

    return (
        <div className="p-4 bg-gray-50 rounded-lg border space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                    <p className="font-medium text-sm">Logo da loja no DANFE</p>
                    <p className="text-xs text-gray-500">
                        Vale o logo da loja; se ela não tiver, o do modelo de orçamento padrão. O sistema envia sozinho ao
                        serviço fiscal quando o logo é trocado. PNG ou JPEG até 300 KB, de preferência{' '}
                        <b>recortado, sem margem branca</b>.
                    </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={enviarDeNovo} disabled={enviando || carregando}>
                    {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Enviar de novo'}
                </Button>
            </div>
            <div className="flex flex-wrap items-center gap-4">
                <div className="h-20 w-40 rounded border bg-white flex items-center justify-center overflow-hidden">
                    {carregando && !url ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    ) : url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="Logo da loja no serviço fiscal" className="max-h-full max-w-full object-contain" />
                    ) : (
                        <span className="text-xs text-gray-400">Sem logo no serviço</span>
                    )}
                </div>
                {estado && (
                    <dl className="text-sm space-y-1">
                        <div>
                            <dt className="inline text-gray-500">Origem: </dt>
                            <dd className="inline font-medium">{estado.origem ? ORIGEM[estado.origem] : 'a loja não tem logo'}</dd>
                        </div>
                        {estado.enviadoEm && (
                            <div>
                                <dt className="inline text-gray-500">Último envio: </dt>
                                <dd className="inline font-medium">{new Date(estado.enviadoEm).toLocaleString('pt-BR')}</dd>
                            </div>
                        )}
                    </dl>
                )}
            </div>
            {estado?.erro && (
                <p className="text-sm rounded border border-red-300 bg-red-50 text-red-800 p-2">
                    ⛔ {estado.erro} Troque o logo da loja (ou o do modelo de orçamento padrão) por uma imagem PNG ou JPEG de até
                    300 KB.
                </p>
            )}
        </div>
    );
}
