/**
 * Notas fiscais de um pedido em cada ambiente.
 *
 * O serviço fiscal mantém UMA nota viva por pedido em cada ambiente (homologação e produção). Recusada ou
 * cancelada não conta: o mesmo pedido gera nota nova. Assim, depois que a loja passa para produção, o pedido
 * que já teve nota de homologação autorizada recebe a nota oficial, e a de homologação continua guardada
 * como teste, sem valor fiscal.
 *
 * Aqui ficam as regras do lado do ERP: qual registro local recebe o resultado de uma emissão ou de um webhook
 * e se a tela deve oferecer "Emitir NF-e".
 */
import { normalizarAmbiente } from './nexos-status';

export type Ambiente = 'homologacao' | 'producao';

export interface DocumentoDoPedido {
  id: string;
  uuid?: string | null;
  status: string;
  environment?: string | null;
  createdAt?: Date | string | null;
}

/** Nota que segue valendo no ambiente: autorizada ou em processamento. */
const VIVOS = ['APPROVED', 'PROCESSING'];
/** Sem valor nenhum: o registro pode ser reaproveitado por uma emissão nova. */
const REAPROVEITAVEIS = ['REJECTED', 'DRAFT'];

/**
 * Ambiente do registro. Sem ambiente gravado vale homologação: o campo existe desde antes de qualquer loja
 * emitir em produção (a produção só é liberada depois de uma nota de homologação autorizada).
 */
export function ambienteDoDocumento(doc: DocumentoDoPedido): Ambiente {
  return normalizarAmbiente(doc.environment) ?? 'homologacao';
}

const maisRecentePrimeiro = (a: DocumentoDoPedido, b: DocumentoDoPedido) =>
  new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime();

/** A nota viva do pedido no ambiente, se houver. */
export function notaVivaNoAmbiente<T extends DocumentoDoPedido>(
  docs: T[],
  ambiente: Ambiente,
): T | null {
  return (
    [...docs]
      .sort(maisRecentePrimeiro)
      .find(
        (d) =>
          VIVOS.includes(String(d.status).toUpperCase()) &&
          ambienteDoDocumento(d) === ambiente,
      ) ?? null
  );
}

export interface SituacaoFiscalDoPedido {
  ambienteDaLoja: Ambiente;
  /** Id do registro local da nota viva no ambiente da loja. */
  notaVivaId: string | null;
  /** A tela oferece "Emitir NF-e": não há nota viva no ambiente atual da loja. */
  podeEmitir: boolean;
  /** Loja em produção e o pedido só tem nota de homologação (teste): a próxima é a oficial. */
  soTemNotaDeTeste: boolean;
}

export function situacaoFiscalDoPedido(
  docs: DocumentoDoPedido[],
  ambienteDaLoja: Ambiente,
): SituacaoFiscalDoPedido {
  const viva = notaVivaNoAmbiente(docs, ambienteDaLoja);
  const soTemNotaDeTeste =
    ambienteDaLoja === 'producao' &&
    !viva &&
    docs.some(
      (d) =>
        String(d.status).toUpperCase() === 'APPROVED' &&
        ambienteDoDocumento(d) === 'homologacao',
    );
  return {
    ambienteDaLoja,
    notaVivaId: viva?.id ?? null,
    podeEmitir: !viva,
    soTemNotaDeTeste,
  };
}

/**
 * Registro local que recebe o resultado de uma emissão:
 * 1. o que já tem o documentId devolvido pelo serviço (nota repetida / reenvio);
 * 2. um registro sem valor (recusado ou rascunho), que é reaproveitado;
 * 3. nenhum: cria um registro novo. Nota autorizada ou cancelada nunca é sobrescrita, de nenhum ambiente.
 */
export function documentoParaGravarEmissao<T extends DocumentoDoPedido>(
  docs: T[],
  documentId: string | null | undefined,
): T | null {
  if (documentId) {
    const mesmo = docs.find((d) => d.uuid === documentId);
    if (mesmo) return mesmo;
  }
  return (
    [...docs]
      .sort(maisRecentePrimeiro)
      .find((d) => REAPROVEITAVEIS.includes(String(d.status).toUpperCase())) ??
    null
  );
}

/**
 * Registro local de uma nota que o serviço informou (webhook ou reconciliação). Procura pelo documentId;
 * sem ele, só aceita um registro ainda sem documentId ou, no mesmo ambiente, um que não esteja finalizado.
 * Nunca devolve a nota de outro ambiente: o retorno da oficial não pode cair na de homologação.
 */
export function documentoDaNotaRemota<T extends DocumentoDoPedido>(
  docs: T[],
  documentId: string | null | undefined,
  ambiente?: string | null,
): T | null {
  if (documentId) {
    const mesmo = docs.find((d) => d.uuid === documentId);
    if (mesmo) return mesmo;
  }
  const ordenados = [...docs].sort(maisRecentePrimeiro);
  const semId = ordenados.find((d) => !d.uuid);
  if (semId) return semId;
  if (!documentId) return ordenados[0] ?? null; // payload antigo, sem documentId
  const amb = normalizarAmbiente(ambiente);
  return (
    ordenados.find(
      (d) =>
        (!amb || ambienteDoDocumento(d) === amb) &&
        !['APPROVED', 'CANCELLED'].includes(String(d.status).toUpperCase()),
    ) ?? null
  );
}
