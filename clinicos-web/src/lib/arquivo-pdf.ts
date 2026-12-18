import { useEffect } from 'react';

// Baixar e compartilhar PDF com nome de arquivo de verdade. Abrir o PDF numa aba (window.open de um blob) faz o
// celular mostrar uma visualização, e ao compartilhar ou "imprimir" de lá o arquivo sai com o nome da página.

/** Tira o que nenhum sistema de arquivos aceita e garante a extensão .pdf. */
export function nomeDeArquivoPdf(nome: string, padrao = 'documento'): string {
    const limpo = nome
        .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
        .replace(/\s+/g, ' ')
        .replace(/\.pdf$/i, '')
        .trim()
        .replace(/^\.+|\.+$/g, '')
        .slice(0, 120)
        .trim();
    return `${limpo || padrao}.pdf`;
}

/** "Orçamento 123 - Nome do Cliente" (sem extensão), o nome que vem preenchido para o orçamento. */
export function nomeDoOrcamento(numero: number | string | null | undefined, cliente?: string | null): string {
    const partes = [numero != null && numero !== '' ? `Orçamento ${numero}` : 'Orçamento'];
    const c = (cliente ?? '').trim();
    if (c) partes.push(c);
    return partes.join(' - ');
}

/** Baixa o arquivo com o nome dado (no celular também: vai para os downloads, com esse nome). */
export function baixarArquivo(conteudo: Blob, nome: string) {
    const url = URL.createObjectURL(conteudo);
    const link = document.createElement('a');
    link.href = url;
    link.download = nome;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
    // dá tempo ao navegador de começar o download antes de liberar a memória
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** O aparelho consegue compartilhar arquivos (WhatsApp, e-mail…) direto do navegador? */
export function podeCompartilharArquivo(): boolean {
    if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') return false;
    try {
        return navigator.canShare({ files: [new File([new Blob(['%PDF'])], 'teste.pdf', { type: 'application/pdf' })] });
    } catch {
        return false;
    }
}

/** Compartilha o PDF com o nome dado. Devolve false se a pessoa cancelar. */
export async function compartilharArquivo(conteudo: Blob, nome: string, titulo?: string): Promise<boolean> {
    const arquivo = new File([conteudo], nome, { type: 'application/pdf' });
    try {
        await navigator.share({ files: [arquivo], title: titulo ?? nome.replace(/\.pdf$/i, '') });
        return true;
    } catch (e) {
        if ((e as { name?: string })?.name === 'AbortError') return false;
        throw e;
    }
}

/**
 * Título da página de impressão = nome que o "Salvar como PDF" do navegador sugere. Usar nas páginas que imprimem
 * (recibo, romaneio…), para o arquivo não sair com o nome do sistema.
 */
export function useTituloParaPdf(titulo: string | null | undefined) {
    useEffect(() => {
        if (!titulo) return;
        const anterior = document.title;
        document.title = nomeDeArquivoPdf(titulo).replace(/\.pdf$/i, '');
        return () => {
            document.title = anterior;
        };
    }, [titulo]);
}

/** "Recibo - Pedido 65 - Nome do Cliente" e afins. */
export function nomeDoPedido(tipo: string, numero: number | string | null | undefined, cliente?: string | null): string {
    return [tipo, numero != null && numero !== '' ? `Pedido ${numero}` : null, (cliente ?? '').trim() || null].filter(Boolean).join(' - ');
}
