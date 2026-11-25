'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import api from '@/lib/api';
import { Button } from '@/components/ui/button';

const LIMITE = 300 * 1024;

function mensagemDoErro(e: unknown, padrao: string) {
    const m = (e as { response?: { data?: { message?: string | string[] } } }).response?.data?.message;
    return (Array.isArray(m) ? m.join(' ') : m) || padrao;
}

/**
 * Logo da loja (A23): fica no serviço fiscal e sai no DANFE. O ERP só envia, mostra e remove.
 */
export function LogoLojaCard({ clinicId }: { clinicId?: string }) {
    const [url, setUrl] = useState<string | null>(null);
    const [carregando, setCarregando] = useState(false);
    const [salvando, setSalvando] = useState(false);
    const input = useRef<HTMLInputElement>(null);
    const headers = clinicId ? { 'X-Clinic-Id': clinicId } : {};

    const carregar = useCallback(async () => {
        setCarregando(true);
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

    async function enviar(arquivo: File) {
        if (!['image/png', 'image/jpeg'].includes(arquivo.type)) {
            toast.error('O logo precisa ser PNG ou JPEG.');
            return;
        }
        if (arquivo.size > LIMITE) {
            toast.error(`O logo tem ${Math.ceil(arquivo.size / 1024)} KB; o limite é 300 KB. Reduza a imagem e envie de novo.`);
            return;
        }
        setSalvando(true);
        try {
            const form = new FormData();
            form.append('file', arquivo);
            await api.put('/fiscal/logo', form, { headers: { ...headers, 'Content-Type': 'multipart/form-data' } });
            toast.success('Logo enviado. Ele sai no DANFE das próximas notas.');
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível enviar o logo.'), { duration: 12000 });
        } finally {
            setSalvando(false);
            if (input.current) input.current.value = '';
        }
    }

    async function remover() {
        if (!window.confirm('Remover o logo da loja? As próximas notas saem sem logo no DANFE.')) return;
        setSalvando(true);
        try {
            await api.delete('/fiscal/logo', { headers });
            toast.success('Logo removido.');
            carregar();
        } catch (e) {
            toast.error(mensagemDoErro(e, 'Não foi possível remover o logo.'));
        } finally {
            setSalvando(false);
        }
    }

    return (
        <div className="p-4 bg-gray-50 rounded-lg border space-y-3">
            <div>
                <p className="font-medium text-sm">Logo da loja no DANFE</p>
                <p className="text-xs text-gray-500">
                    PNG ou JPEG, até 300 KB. Use o logo <b>recortado, sem margem branca</b> em volta: ele fica pequeno no
                    cabeçalho do DANFE e a margem o deixa ainda menor.
                </p>
            </div>
            <div className="flex flex-wrap items-center gap-4">
                <div className="h-20 w-40 rounded border bg-white flex items-center justify-center overflow-hidden">
                    {carregando ? (
                        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                    ) : url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={url} alt="Logo da loja" className="max-h-full max-w-full object-contain" />
                    ) : (
                        <span className="text-xs text-gray-400">Sem logo</span>
                    )}
                </div>
                <div className="flex gap-2">
                    <input
                        ref={input}
                        type="file"
                        accept="image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) enviar(f);
                        }}
                    />
                    <Button type="button" variant="outline" size="sm" disabled={salvando} onClick={() => input.current?.click()}>
                        {salvando ? <Loader2 className="h-4 w-4 animate-spin" /> : url ? 'Trocar logo' : 'Enviar logo'}
                    </Button>
                    {url && (
                        <Button type="button" variant="ghost" size="sm" disabled={salvando} onClick={remover}>
                            Remover
                        </Button>
                    )}
                </div>
            </div>
        </div>
    );
}
