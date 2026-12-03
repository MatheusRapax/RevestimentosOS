/**
 * A22: série da NF-e, texto padrão das informações complementares e numeração, por loja.
 * Nada disso é fixo no ERP: a série e o texto vêm do Perfil do Emitente; o próximo número fica no
 * serviço fiscal e só muda pela ação "Próximo número da NF-e".
 */

export interface PerfilA22 {
  serieNfe?: number | null;
  /** false = a série nunca foi escolhida no ERP (o padrão da coluna): não vai e vale a do serviço. */
  serieNfeDefinida?: boolean | null;
  informacoesComplementaresPadrao?: string | null;
  /** A23: contatos da loja (telefone 10–11 dígitos; e-mail). */
  telefone?: string | null;
  email?: string | null;
}

type CamposDoPerfil = {
  serieNfe?: number;
  informacoesComplementaresPadrao?: string;
  telefone?: string;
  email?: string;
};

/**
 * Campos do A22 que vão ao serviço. Série: sempre que o perfil tiver uma. Texto: no POST /tenants só se
 * houver texto; no PUT também vai vazio ("" limpa no serviço). null = nunca definido no ERP: não envia,
 * para não apagar o que já estiver no serviço.
 */
export function camposA22DoPerfil(
  perfil: PerfilA22 | null | undefined,
  modo: 'criar' | 'atualizar',
): CamposDoPerfil {
  const campos: CamposDoPerfil = {};
  if (typeof perfil?.serieNfe === 'number' && perfil.serieNfeDefinida !== false)
    campos.serieNfe = perfil.serieNfe;
  // Texto, telefone e e-mail: null = nunca definido no ERP (não vai); "" = apagado (no PUT, limpa no serviço)
  const opcional = (v: string | null | undefined) =>
    typeof v === 'string' && (modo === 'atualizar' || v.trim());
  const texto = perfil?.informacoesComplementaresPadrao;
  if (opcional(texto)) campos.informacoesComplementaresPadrao = texto as string;
  if (opcional(perfil?.telefone))
    campos.telefone = String(perfil?.telefone).replace(/\D/g, '');
  if (opcional(perfil?.email)) campos.email = String(perfil?.email).trim();
  return campos;
}

export interface FaixaDeNumeracao {
  environment: 'homologacao' | 'producao' | string;
  serie: number;
  ultimoNumero: number;
  proximoNumero: number;
}

const campo = (o: any, nome: string) =>
  o?.[nome] ?? o?.[nome.charAt(0).toUpperCase() + nome.slice(1)];

/** `numeracao[]` do GET /tenants/{id} (camelCase ou PascalCase). null se o serviço não informar. */
export function lerNumeracao(tenant: any): FaixaDeNumeracao[] | null {
  const lista = campo(tenant, 'numeracao');
  if (!Array.isArray(lista)) return null;
  return lista
    .map((n: any) => {
      const ultimo = Number(campo(n, 'ultimoNumero') ?? 0);
      const proximo = Number(campo(n, 'proximoNumero') ?? ultimo + 1);
      return {
        environment: String(campo(n, 'environment') ?? ''),
        serie: Number(campo(n, 'serie') ?? campo(n, 'series')),
        ultimoNumero: ultimo,
        proximoNumero: proximo,
      };
    })
    .filter((n) => Number.isFinite(n.serie));
}
