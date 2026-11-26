// Montagem dos campos fiscais do payload de emissão que vêm do cadastro/pedido (A1 do contrato
// NexosFiscal/docs/AJUSTES_ERP.md). Funções puras, sem Prisma nem HTTP.

export const soDigitos = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** Meios aceitos pelo NexosFiscal; o ERP só tem estes seis em `PaymentMethod`. */
const MEIO_POR_METODO: Record<string, string> = {
  PIX: 'PIX',
  CASH: 'DINHEIRO',
  CREDIT_CARD: 'CARTAO_CREDITO',
  DEBIT_CARD: 'CARTAO_DEBITO',
  BOLETO: 'BOLETO',
  TRANSFER: 'TED',
};

export interface PagamentoPedido {
  method: string;
  status: string;
  amountCents: number;
}

export interface FormaPagamento {
  meio: string;
  valor: number;
}

const reais = (cents: number) => Number((cents / 100).toFixed(2));

/**
 * Forma de pagamento real da nota, a partir dos pagamentos APROVADOS do pedido (agrupados por meio).
 * `fecha` diz se a soma bate com o total da nota (±1 centavo). Soma diferente devolve o que existe e
 * um aviso (o serviço também só avisa); sem pagamento aprovado vira SEM_PAGAMENTO com aviso.
 */
export function montarPagamento(
  pagamentos: PagamentoPedido[] | undefined | null,
  totalNotaCents: number,
  /** Soma dos boletos em aberto do pedido (venda a prazo, A23): entra como BOLETO. */
  boletosCents = 0,
): {
  formas: FormaPagamento[];
  fecha: boolean;
  /** Soma maior que o total: o serviço fiscal recusa (menor só avisa). */
  excede: boolean;
  somaCents: number;
  avisos: string[];
} {
  const aprovados = (pagamentos ?? []).filter(
    (p) => p.status === 'APPROVED' && p.amountCents > 0,
  );
  const porMeio = new Map<string, number>();
  for (const p of aprovados) {
    const meio = MEIO_POR_METODO[p.method];
    if (!meio) continue; // método desconhecido: não inventa um meio
    porMeio.set(meio, (porMeio.get(meio) ?? 0) + p.amountCents);
  }
  if (boletosCents > 0) {
    porMeio.set('BOLETO', (porMeio.get('BOLETO') ?? 0) + boletosCents);
  }
  let formas = [...porMeio.entries()].map(([meio, cents]) => ({
    meio,
    valor: reais(cents),
  }));
  const somaCents = [...porMeio.values()].reduce((s, c) => s + c, 0);
  const fecha = Math.abs(somaCents - totalNotaCents) <= 1;
  const excede = somaCents - totalNotaCents > 1;
  const avisos: string[] = [];

  if (formas.length === 0) {
    // O serviço recusa lista vazia e aceita SEM_PAGAMENTO com o valor total. Melhor que rotular
    // como PIX (o que o ERP fazia antes): a nota diz a verdade e o operador é avisado.
    formas = [{ meio: 'SEM_PAGAMENTO', valor: reais(totalNotaCents) }];
    avisos.push(
      'O pedido não tem pagamento aprovado registrado: a nota sairá com a forma de pagamento "sem pagamento".',
    );
  } else if (!fecha) {
    avisos.push(
      `Os pagamentos aprovados somam R$ ${reais(somaCents).toFixed(2)}, diferente do total da nota (R$ ${reais(totalNotaCents).toFixed(2)}).`,
    );
  }
  return { formas, fecha, excede, somaCents, avisos };
}

/**
 * GTIN (EAN/UPC/DUN) válido: só dígitos, 8, 12, 13 ou 14 posições, não zerado e com o dígito verificador
 * certo (módulo 10, pesos 3 e 1 da direita para a esquerda). GTIN inválido faz a SEFAZ recusar a nota.
 */
export function gtinValido(valor: unknown): boolean {
  const d = String(valor ?? '').replace(/\s+/g, '');
  if (!/^\d+$/.test(d) || ![8, 12, 13, 14].includes(d.length)) return false;
  if (/^0+$/.test(d)) return false;
  const corpo = d.slice(0, -1);
  let soma = 0;
  for (let i = 0; i < corpo.length; i++) {
    const digito = Number(corpo[corpo.length - 1 - i]);
    soma += digito * (i % 2 === 0 ? 3 : 1);
  }
  return (10 - (soma % 10)) % 10 === Number(d[d.length - 1]);
}

/**
 * GTIN do item: o primeiro válido entre o GTIN fiscal e o código de barras do cadastro. Nenhum válido: não
 * envia (o serviço usa "SEM GTIN").
 */
export function gtinParaNota(...candidatos: unknown[]): string | undefined {
  for (const c of candidatos) {
    const t = String(c ?? '').replace(/\s+/g, '');
    if (gtinValido(t)) return t;
  }
  return undefined;
}

/** Limite do campo cProd da NF-e. */
const LIMITE_CODIGO = 60;

/**
 * Código do item (cProd): o SKU do cadastro. Sem SKU, um código curto derivado do id (o pré-flight avisa
 * para cadastrar o SKU); nunca o UUID inteiro.
 */
export function codigoDoItem(produto: { id: string; sku?: string | null }): {
  codigo: string;
  semSku: boolean;
} {
  const sku = String(produto.sku ?? '')
    .replace(/\s+/g, ' ')
    .trim();
  if (sku) return { codigo: sku.slice(0, LIMITE_CODIGO), semSku: false };
  return {
    codigo: String(produto.id).replace(/-/g, '').slice(0, 8).toUpperCase(),
    semSku: true,
  };
}

/** Limite do campo xProd da NF-e. */
export const LIMITE_DESCRICAO = 120;

/** Lote criado sem número informado na entrada (produto que não controla lote). */
export const LOTE_SEM_CONTROLE = 'PADRAO';

const dataBr = (d: Date | string) => {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return null;
  const dd = String(x.getUTCDate()).padStart(2, '0');
  const mm = String(x.getUTCMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${x.getUTCFullYear()}`;
};

/**
 * Descrição do item (xProd): nome do produto e, quando existirem no cadastro, " / MARCA: …", " / REF.: …"
 * (referência do fornecedor) e, se o item tem lote controlado (número diferente do lote padrão), " / LOTE: …"
 * e " / VAL.: dd/mm/aaaa". Até 120 caracteres: o corte é sempre no final, o nome vem primeiro.
 */
export function descricaoDoItem(dados: {
  nome: string;
  marca?: string | null;
  referencia?: string | null;
  lote?: { numero?: string | null; validade?: Date | string | null } | null;
}): string {
  const limpa = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  const partes = [limpa(dados.nome)];
  const marca = limpa(dados.marca);
  const ref = limpa(dados.referencia);
  if (marca) partes.push(`MARCA: ${marca}`);
  if (ref) partes.push(`REF.: ${ref}`);
  const numeroLote = limpa(dados.lote?.numero);
  if (numeroLote && numeroLote.toUpperCase() !== LOTE_SEM_CONTROLE) {
    partes.push(`LOTE: ${numeroLote}`);
    const validade = dados.lote?.validade ? dataBr(dados.lote.validade) : null;
    if (validade) partes.push(`VAL.: ${validade}`);
  }
  const completa = partes.join(' / ');
  if (completa.length <= LIMITE_DESCRICAO) return completa;
  // corta o final e não deixa separador pendurado
  return completa
    .slice(0, LIMITE_DESCRICAO)
    .replace(/[\s/]+$/, '')
    .trim();
}

/** Limite que o ERP usa para o infCpl dele (o serviço ainda põe o texto padrão da loja na frente). */
const LIMITE_INF_CPL = 2000;

/**
 * Informações complementares: "Pedido: <número> - Vendedor: <código>-<nome> - Usuário: <quem emitiu>" e,
 * depois, as observações do pedido. Tudo vem do pedido e do usuário logado. O cabeçalho nunca é cortado;
 * se passar do limite, corta o final das observações.
 */
export function informacoesComplementares(dados: {
  numeroPedido?: number | string | null;
  vendedor?: { codigo?: string | null; nome?: string | null } | null;
  usuario?: string | null;
  observacoes?: unknown;
}): string | undefined {
  const limpa = (v: unknown) =>
    String(v ?? '')
      .replace(/\s+/g, ' ')
      .trim();
  const cabecalho: string[] = [];
  const numero = limpa(dados.numeroPedido);
  if (numero) cabecalho.push(`Pedido: ${numero}`);
  const nomeVendedor = limpa(dados.vendedor?.nome);
  const codigoVendedor = limpa(dados.vendedor?.codigo);
  if (nomeVendedor || codigoVendedor) {
    cabecalho.push(
      `Vendedor: ${[codigoVendedor, nomeVendedor].filter(Boolean).join('-')}`,
    );
  }
  const usuario = limpa(dados.usuario);
  if (usuario) cabecalho.push(`Usuário: ${usuario}`);
  const inicio = cabecalho.join(' - ');
  const obs = limpa(dados.observacoes);
  if (!inicio) return obs ? obs.slice(0, LIMITE_INF_CPL) : undefined;
  if (!obs) return inicio;
  return `${inicio} | ${obs}`.slice(0, Math.max(LIMITE_INF_CPL, inicio.length));
}

/** Dados do destinatário que o serviço aceita desde a A1. */
export function dadosIeDestinatario(customer: {
  indicadorIe?: number | null;
  stateRegistration?: string | null;
}): { indicadorIe?: number; ie?: string } {
  const ind = customer?.indicadorIe;
  const out: { indicadorIe?: number; ie?: string } = {};
  if (ind === 1 || ind === 2 || ind === 9) out.indicadorIe = ind;
  // IE só acompanha o contribuinte (indicador 1): é obrigatória nele e o serviço recusa sem ela.
  const ie = soDigitos(customer?.stateRegistration);
  if (ind === 1 && ie) out.ie = ie;
  return out;
}
