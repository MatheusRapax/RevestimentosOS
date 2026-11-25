/**
 * A22: série da NF-e, texto padrão das informações complementares e numeração, por loja.
 * Nada disso é fixo no ERP: a série e o texto vêm do Perfil do Emitente; o próximo número fica no
 * serviço fiscal e só muda pela ação "Próximo número da NF-e".
 */

export interface PerfilA22 {
  serieNfe?: number | null;
  informacoesComplementaresPadrao?: string | null;
}

/**
 * Campos do A22 que vão ao serviço. Série: sempre que o perfil tiver uma. Texto: no POST /tenants só se
 * houver texto; no PUT também vai vazio ("" limpa no serviço). null = nunca definido no ERP: não envia,
 * para não apagar o que já estiver no serviço.
 */
export function camposA22DoPerfil(
  perfil: PerfilA22 | null | undefined,
  modo: 'criar' | 'atualizar',
): { serieNfe?: number; informacoesComplementaresPadrao?: string } {
  const campos: {
    serieNfe?: number;
    informacoesComplementaresPadrao?: string;
  } = {};
  if (typeof perfil?.serieNfe === 'number') campos.serieNfe = perfil.serieNfe;
  const texto = perfil?.informacoesComplementaresPadrao;
  if (typeof texto === 'string' && (modo === 'atualizar' || texto.trim())) {
    campos.informacoesComplementaresPadrao = texto;
  }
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
