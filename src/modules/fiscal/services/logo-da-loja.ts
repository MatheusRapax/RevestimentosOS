// A23: logo e contatos da loja que vão ao serviço fiscal. Nada novo é cadastrado: o logo é o da loja
// (Clinic.logoUrl) ou, se vazio, o do modelo de orçamento padrão (QuoteTemplate.companyLogo); telefone e e-mail
// são os do Perfil do Emitente ou, se vazios, os do modelo de orçamento padrão. Funções puras.

import { createHash } from 'crypto';

export type OrigemDoLogo = 'loja' | 'modelo-orcamento';

/** Qual logo vale para a loja: o da loja; sem ele, o do modelo de orçamento padrão. */
export function fonteDoLogo(
  logoDaLoja: string | null | undefined,
  logoDoModelo: string | null | undefined,
): { valor: string; origem: OrigemDoLogo } | null {
  const loja = String(logoDaLoja ?? '').trim();
  if (loja) return { valor: loja, origem: 'loja' };
  const modelo = String(logoDoModelo ?? '').trim();
  if (modelo) return { valor: modelo, origem: 'modelo-orcamento' };
  return null;
}

/** Imagem guardada como data URI (é assim que o modelo de orçamento salva o logo enviado pela tela). */
export function decodificarDataUri(
  valor: string,
): { conteudo: Buffer; tipo: string } | null {
  const m = /^data:([\w/+.-]+)?(;base64)?,(.*)$/s.exec(valor.trim());
  if (!m) return null;
  const conteudo = m[2]
    ? Buffer.from(m[3], 'base64')
    : Buffer.from(decodeURIComponent(m[3]), 'utf8');
  return { conteudo, tipo: m[1] || 'application/octet-stream' };
}

/** Tipo pela assinatura do arquivo (o serviço fiscal também confere pelo conteúdo, não pela extensão). */
export function tipoDaImagem(
  conteudo: Buffer,
): 'image/png' | 'image/jpeg' | null {
  if (
    conteudo.length > 8 &&
    conteudo
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  )
    return 'image/png';
  if (
    conteudo.length > 3 &&
    conteudo[0] === 0xff &&
    conteudo[1] === 0xd8 &&
    conteudo[2] === 0xff
  )
    return 'image/jpeg';
  return null;
}

export const hashDoLogo = (conteudo: Buffer) =>
  createHash('sha256').update(conteudo).digest('hex');

/** Telefone no formato do serviço (10 ou 11 dígitos, com DDD). Aceita +55 na frente. */
export function telefoneDaLoja(v: unknown): string | null {
  let d = String(v ?? '').replace(/\D/g, '');
  if ((d.length === 12 || d.length === 13) && d.startsWith('55'))
    d = d.slice(2);
  return d.length === 10 || d.length === 11 ? d : null;
}

export function emailDaLoja(v: unknown): string | null {
  const e = String(v ?? '').trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 60 ? e : null;
}

/**
 * Telefone e e-mail que valem para a loja: os do Perfil do Emitente; o que estiver vazio lá vem do modelo de
 * orçamento padrão (só se for válido; um valor inválido no modelo não pode travar a sincronização).
 * `null` no perfil = nunca preenchido; `""` = apagado. Sem nenhum dos dois, fica como o perfil diz.
 */
export function contatosDaLoja(
  perfil:
    | { telefone?: string | null; email?: string | null }
    | null
    | undefined,
  modelo:
    | { companyPhone?: string | null; companyEmail?: string | null }
    | null
    | undefined,
): { telefone?: string | null; email?: string | null } {
  const telefone = String(perfil?.telefone ?? '').trim()
    ? perfil?.telefone
    : (telefoneDaLoja(modelo?.companyPhone) ?? perfil?.telefone);
  const email = String(perfil?.email ?? '').trim()
    ? perfil?.email
    : (emailDaLoja(modelo?.companyEmail) ?? perfil?.email);
  return { telefone, email };
}
