// Lógica pura sobre o cadastro do cliente (sem imports, para rodar nos testes com `node --test`).

/** Campos do formulário de cliente, na ordem em que aparecem na tela. */
export const CAMPOS_DO_CLIENTE = [
    'name',
    'type',
    'document',
    'birthDate',
    'stateRegistration',
    'email',
    'phone',
    'zipCode',
    'address',
    'addressNumber',
    'complement',
    'neighborhood',
    'city',
    'state',
    'architectId',
    'indicadorIe',
    'consumidorFinal',
    'municipioIbge',
] as const;

export type CampoDoCliente = (typeof CAMPOS_DO_CLIENTE)[number];

const ordem = (campos: Iterable<CampoDoCliente>) =>
    [...new Set(campos)].sort((a, b) => CAMPOS_DO_CLIENTE.indexOf(a) - CAMPOS_DO_CLIENTE.indexOf(b));

/**
 * Campos do formulário ligados a um erro da revisão fiscal. O campo vem do ERP (`cliente.state`) ou do serviço
 * fiscal (`destinatario.endereco.cep`, `dest.enderDest.nro`...); erro que não é do cliente não destaca nada.
 */
export function camposDoErroFiscal(campo: string): CampoDoCliente[] {
    const c = campo.toLowerCase();
    if (!/^(cliente|destinatario|dest)\b/.test(c)) return [];
    const ultimo = c.split('.').pop() ?? '';
    if (/municipioibge|codigomunicipio|cmun|ibge/.test(c)) return ['municipioIbge'];
    if (/indicadorie|indiedest/.test(c)) return ['indicadorIe', 'stateRegistration'];
    if (/stateregistration|inscricaoestadual/.test(c) || ultimo === 'ie') return ['stateRegistration'];
    if (/document|cnpjcpf|cpf|cnpj/.test(c)) return ['document'];
    if (/zipcode|cep/.test(c)) return ['zipCode'];
    if (/addressnumber|numero|nro/.test(c)) return ['addressNumber'];
    if (/neighborhood|bairro/.test(c)) return ['neighborhood'];
    if (/complement|cpl/.test(c)) return ['complement'];
    if (/city|xmun|municipio/.test(c)) return ['city'];
    if (/state|\buf\b/.test(c) || ultimo === 'uf') return ['state'];
    if (/address|logradouro|xlgr|endereco|ender/.test(c)) return ['address'];
    if (/email/.test(c)) return ['email'];
    if (/phone|fone|telefone/.test(c)) return ['phone'];
    if (/razaosocial|nome|xnome|name/.test(c)) return ['name'];
    return [];
}

/** Campos a destacar para uma lista de erros, sem repetir e na ordem da tela (o primeiro recebe o foco). */
export function camposParaDestacar(erros: { campo: string }[]): CampoDoCliente[] {
    return ordem(erros.flatMap((e) => camposDoErroFiscal(e.campo)));
}

export interface ClienteParaConferir {
    document?: string | null;
    zipCode?: string | null;
    address?: string | null;
    addressNumber?: string | null;
    neighborhood?: string | null;
    city?: string | null;
    state?: string | null;
}

const UFS = new Set('AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '));

/**
 * O que falta para o cliente poder ir para um pedido (mesma regra do servidor ao aprovar/converter orçamento).
 * O número aceita "S/N" e o formato antigo "Rua X, 123" no endereço.
 */
export function faltasDoCliente(c: ClienteParaConferir | null | undefined): CampoDoCliente[] {
    if (!c) return ['document'];
    const t = (v?: string | null) => (v ?? '').trim();
    const d = (v?: string | null) => (v ?? '').replace(/\D/g, '');
    const faltas: CampoDoCliente[] = [];
    if (![11, 14].includes(d(c.document).length)) faltas.push('document');
    if (d(c.zipCode).length !== 8) faltas.push('zipCode');
    const [rua, numero] = t(c.address).split(',').map((s) => s.trim());
    if (!rua) faltas.push('address');
    if (!t(c.addressNumber) && !numero) faltas.push('addressNumber');
    if (!t(c.neighborhood)) faltas.push('neighborhood');
    if (!t(c.city)) faltas.push('city');
    if (!UFS.has(t(c.state).toUpperCase())) faltas.push('state');
    return faltas;
}

export const ROTULO_DO_CAMPO: Record<CampoDoCliente, string> = {
    name: 'Nome',
    type: 'Tipo',
    document: 'CPF/CNPJ',
    birthDate: 'Data de nascimento',
    stateRegistration: 'Inscrição Estadual',
    email: 'E-mail',
    phone: 'Telefone',
    zipCode: 'CEP',
    address: 'Endereço (rua)',
    addressNumber: 'Número (ou S/N)',
    complement: 'Complemento',
    neighborhood: 'Bairro',
    city: 'Cidade',
    state: 'Estado (UF)',
    architectId: 'Arquiteto',
    indicadorIe: 'Indicador de IE',
    consumidorFinal: 'Consumidor final',
    municipioIbge: 'Código do município (IBGE)',
};
