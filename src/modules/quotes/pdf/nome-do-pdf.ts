/**
 * Nome do arquivo do PDF do orçamento: "Orçamento 123 - Nome do Cliente.pdf". `ascii` vai no `filename` do
 * Content-Disposition (navegadores antigos); `nome`, com acentos, no `filename*` (UTF-8).
 */
export function nomeDoPdfDoOrcamento(
  numero: number | string,
  cliente?: string | null,
): { nome: string; ascii: string } {
  const c = String(cliente ?? '')
    // eslint-disable-next-line no-control-regex
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const nome =
    `Orçamento ${numero}${c ? ` - ${c}` : ''}`.slice(0, 120).trim() + '.pdf';
  const ascii = nome
    .normalize('NFD')
    .replace(/[^\x20-\x7e]/g, '')
    .replace(/"/g, '');
  return { nome, ascii };
}
