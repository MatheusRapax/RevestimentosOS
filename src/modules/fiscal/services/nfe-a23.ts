// A23 do contrato NexosFiscal: contatos do destinatário, entrega em outro endereço, cobrança (parcelas) e volumes.
// Funções puras, sem Prisma nem HTTP. Tudo opcional: sem dado no cadastro/pedido, o campo não vai.

import { soDigitos } from './nfe-payload';

const limpa = (v: unknown) =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim();

const reais = (cents: number) => Number((cents / 100).toFixed(2));

/** Telefone do destinatário: só dígitos, de 6 a 14 (regra do serviço). Fora disso não vai. */
export function telefoneDestinatario(v: unknown): string | undefined {
  const d = soDigitos(v);
  return d.length >= 6 && d.length <= 14 ? d : undefined;
}

/** E-mail com formato aceitável (o serviço recusa e-mail inválido). */
export function emailValido(v: unknown): string | undefined {
  const e = limpa(v);
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 60 ? e : undefined;
}

/** Endereço no formato do destinatário/entrega do serviço. */
export interface EnderecoNota {
  logradouro: string;
  numero: string;
  complemento?: string;
  bairro: string;
  codigoMunicipio: string;
  municipio: string;
  uf: string;
  cep: string;
}

/** Endereço de entrega guardado no pedido (`Order.entregaEndereco`). */
export interface EntregaDoPedido {
  logradouro?: string | null;
  numero?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  municipio?: string | null;
  codigoMunicipio?: string | null;
  uf?: string | null;
  cep?: string | null;
  /** Recebedor, só quando a entrega é para outra pessoa. */
  cnpjCpf?: string | null;
  nome?: string | null;
  ie?: string | null;
}

export interface Problema {
  campo: string;
  mensagem: string;
  severidade: 'error' | 'warning';
}

/** Normaliza o endereço de entrega do pedido para o formato da nota. */
export function enderecoDaEntrega(e: EntregaDoPedido): EnderecoNota {
  const complemento = limpa(e.complemento);
  return {
    logradouro: limpa(e.logradouro),
    numero: limpa(e.numero) || 'S/N',
    ...(complemento ? { complemento } : {}),
    bairro: limpa(e.bairro),
    codigoMunicipio: soDigitos(e.codigoMunicipio),
    municipio: limpa(e.municipio),
    uf: limpa(e.uf).toUpperCase(),
    cep: soDigitos(e.cep),
  };
}

const mesmoTexto = (a: unknown, b: unknown) =>
  limpa(a).toLowerCase() === limpa(b).toLowerCase();

/**
 * `entrega` da nota: só quando o pedido tem endereço de entrega e ele é diferente do endereço do destinatário.
 * Recebedor (cnpjCpf/nome/ie) só quando é outra pessoa; com o próprio cliente contribuinte o serviço usa a IE dele.
 * Endereço incompleto vira erro do pré-flight (a nota não sai com entrega errada).
 */
export function montarEntrega(
  entrega: EntregaDoPedido | null | undefined,
  destinatario: { endereco: EnderecoNota; cnpjCpf?: string },
): { entrega?: Record<string, unknown>; problemas: Problema[] } {
  if (!entrega || typeof entrega !== 'object') return { problemas: [] };
  const endereco = enderecoDaEntrega(entrega);
  const problemas: Problema[] = [];
  const err = (campo: string, mensagem: string) =>
    problemas.push({
      campo: `entrega.${campo}`,
      mensagem,
      severidade: 'error',
    });
  if (!endereco.logradouro)
    err('logradouro', 'Endereço de entrega sem logradouro.');
  if (!endereco.bairro) err('bairro', 'Endereço de entrega sem bairro.');
  if (!endereco.municipio)
    err('municipio', 'Endereço de entrega sem município.');
  if (!/^\d{7}$/.test(endereco.codigoMunicipio))
    err(
      'codigoMunicipio',
      'Endereço de entrega sem o código IBGE do município (7 dígitos).',
    );
  if (!/^[A-Z]{2}$/.test(endereco.uf)) err('uf', 'Endereço de entrega sem UF.');
  if (!/^\d{8}$/.test(endereco.cep))
    err('cep', 'Endereço de entrega sem CEP (8 dígitos).');

  const d = destinatario.endereco;
  const igual =
    mesmoTexto(endereco.logradouro, d.logradouro) &&
    mesmoTexto(endereco.numero, d.numero) &&
    mesmoTexto(endereco.complemento, d.complemento) &&
    soDigitos(endereco.cep) === soDigitos(d.cep) &&
    soDigitos(endereco.codigoMunicipio) === soDigitos(d.codigoMunicipio);
  if (igual) return { problemas: [] }; // mesmo endereço do cliente: não manda entrega

  const doc = soDigitos(entrega.cnpjCpf);
  const outraPessoa = !!doc && doc !== soDigitos(destinatario.cnpjCpf);
  const recebedor: Record<string, string> = {};
  if (outraPessoa) {
    if (doc.length !== 11 && doc.length !== 14)
      err(
        'cnpjCpf',
        'Documento do recebedor deve ter 11 (CPF) ou 14 (CNPJ) dígitos.',
      );
    recebedor.cnpjCpf = doc;
    const nome = limpa(entrega.nome).slice(0, 60);
    if (nome) recebedor.nome = nome;
    const ie = limpa(entrega.ie).toUpperCase();
    const ieNorm = ie === 'ISENTO' ? ie : soDigitos(ie);
    if (ieNorm) recebedor.ie = ieNorm;
  }
  return { entrega: { ...recebedor, endereco }, problemas };
}

/** Boleto do pedido (`Invoice`), que vira parcela da fatura. */
export interface BoletoDoPedido {
  amountCents: number;
  dueDate: Date | string;
  status: string;
}

const dataIso = (d: Date | string) => new Date(d).toISOString().slice(0, 10);

/**
 * Venda a prazo: os boletos não cancelados do pedido são as parcelas (`cobranca`). Número da fatura = número do
 * pedido; sem número de parcela (o serviço numera 001, 002…). valorOriginal = valorLiquido = soma das parcelas e
 * desconto 0 (o desconto do pedido já está nos itens da nota). Vencimento no passado ou fora de ordem é erro do
 * pré-flight (a SEFAZ recusa). `hoje` no formato AAAA-MM-DD, no fuso da loja.
 */
export function montarCobranca(
  numeroPedido: number | string | null | undefined,
  boletos: BoletoDoPedido[] | null | undefined,
  hoje: string,
): {
  cobranca?: {
    numeroFatura?: string;
    valorOriginal: number;
    desconto: number;
    valorLiquido: number;
    parcelas: { vencimento: string; valor: number }[];
  };
  somaCents: number;
  problemas: Problema[];
} {
  const validos = (boletos ?? [])
    .filter((b) => b.status !== 'CANCELLED' && b.amountCents > 0)
    .sort((a, b) => dataIso(a.dueDate).localeCompare(dataIso(b.dueDate)));
  if (validos.length === 0) return { somaCents: 0, problemas: [] };
  const problemas: Problema[] = [];
  const parcelas = validos.map((b) => ({
    vencimento: dataIso(b.dueDate),
    valor: reais(b.amountCents),
  }));
  parcelas.forEach((p, i) => {
    if (p.vencimento < hoje) {
      const [a, m, d] = p.vencimento.split('-');
      problemas.push({
        campo: `cobranca.parcelas[${i}].vencimento`,
        mensagem: `A parcela que vence em ${d}/${m}/${a} já venceu: a NF-e não aceita vencimento no passado. Emita a nota antes do vencimento ou gere os boletos de novo.`,
        severidade: 'error',
      });
    }
  });
  const somaCents = validos.reduce((s, b) => s + b.amountCents, 0);
  const total = reais(somaCents);
  const numero = limpa(numeroPedido);
  return {
    cobranca: {
      ...(numero ? { numeroFatura: numero.slice(0, 60) } : {}),
      valorOriginal: total,
      desconto: 0,
      valorLiquido: total,
      parcelas,
    },
    somaCents,
    problemas,
  };
}

/** Volumes do pedido (`Order.volumes*`). */
export interface VolumesDoPedido {
  volumesQuantidade?: number | null;
  volumesEspecie?: string | null;
  volumesMarca?: string | null;
  pesoBrutoKg?: number | null;
  pesoLiquidoKg?: number | null;
}

/** `frete.volumes`: só quando o pedido tem quantidade ou espécie de volumes. */
export function montarVolumes(
  v: VolumesDoPedido | null | undefined,
): Record<string, unknown>[] | undefined {
  if (!v) return undefined;
  const quantidade =
    Number.isInteger(v.volumesQuantidade) && (v.volumesQuantidade as number) > 0
      ? (v.volumesQuantidade as number)
      : undefined;
  const especie = limpa(v.volumesEspecie).slice(0, 60);
  if (quantidade === undefined && !especie) return undefined;
  const marca = limpa(v.volumesMarca).slice(0, 60);
  const peso = (x: number | null | undefined) =>
    typeof x === 'number' && x > 0 ? Number(x.toFixed(3)) : undefined;
  const volume: Record<string, unknown> = {};
  if (quantidade !== undefined) volume.quantidade = quantidade;
  if (especie) volume.especie = especie;
  if (marca) volume.marca = marca;
  if (peso(v.pesoBrutoKg) !== undefined) volume.pesoBruto = peso(v.pesoBrutoKg);
  if (peso(v.pesoLiquidoKg) !== undefined)
    volume.pesoLiquido = peso(v.pesoLiquidoKg);
  return [volume];
}

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília, usada para conferir vencimentos. */
export function hojeNoBrasil(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}
