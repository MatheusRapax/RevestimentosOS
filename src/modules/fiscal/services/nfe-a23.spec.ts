import { BadRequestException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { of, throwError } from 'rxjs';
import {
  emailValido,
  hojeNoBrasil,
  montarCobranca,
  montarEntrega,
  montarVolumes,
  telefoneDestinatario,
} from './nfe-a23';
import { montarPagamento } from './nfe-payload';
import { camposA22DoPerfil } from './serie-numeracao';
import { FiscalService } from './fiscal.service';
import { CfopResolverService } from '../../fiscal-rules/services/cfop-resolver.service';
import { UpsertFiscalProfileDto } from '../dto/upsert-fiscal-profile.dto';

const ENDERECO_CLIENTE = {
  logradouro: 'RUA DAS FLORES',
  numero: '100',
  complemento: undefined as string | undefined,
  bairro: 'CENTRO',
  codigoMunicipio: '2111300',
  municipio: 'SAO LUIS',
  uf: 'MA',
  cep: '65010000',
};
const OBRA = {
  logradouro: 'AV. DOS HOLANDESES',
  numero: '500',
  complemento: 'LOTE 3',
  bairro: 'CALHAU',
  municipio: 'SAO LUIS',
  codigoMunicipio: '2111300',
  uf: 'ma',
  cep: '65071-380',
};

describe('A23: contatos do destinatário', () => {
  it('telefone só com dígitos, de 6 a 14; fora disso não vai', () => {
    expect(telefoneDestinatario('(98) 99114-5385')).toBe('98991145385');
    expect(telefoneDestinatario('12345')).toBeUndefined();
    expect(telefoneDestinatario('+55 (98) 99114-5385 r.12')).toBeUndefined(); // 15 dígitos
    expect(telefoneDestinatario('5598991145385')).toBe('5598991145385');
    expect(telefoneDestinatario(null)).toBeUndefined();
  });

  it('e-mail só com formato válido', () => {
    expect(emailValido(' compras@cliente.com.br ')).toBe(
      'compras@cliente.com.br',
    );
    expect(emailValido('sem-arroba.com')).toBeUndefined();
    expect(emailValido('')).toBeUndefined();
  });
});

describe('A23: entrega', () => {
  const dest = { endereco: ENDERECO_CLIENTE, cnpjCpf: '11222333000181' };

  it('sem endereço de entrega no pedido: não manda', () => {
    expect(montarEntrega(null, dest)).toEqual({ problemas: [] });
  });

  it('mesmo endereço do cliente: não manda', () => {
    expect(
      montarEntrega({ ...ENDERECO_CLIENTE, cep: '65010-000' }, dest),
    ).toEqual({ problemas: [] });
  });

  it('endereço diferente: manda só o endereço (cliente contribuinte: o serviço usa a IE dele)', () => {
    const r = montarEntrega(OBRA, dest);
    expect(r.problemas).toEqual([]);
    expect(r.entrega).toEqual({
      endereco: {
        logradouro: 'AV. DOS HOLANDESES',
        numero: '500',
        complemento: 'LOTE 3',
        bairro: 'CALHAU',
        codigoMunicipio: '2111300',
        municipio: 'SAO LUIS',
        uf: 'MA',
        cep: '65071380',
      },
    });
  });

  it('documento do próprio cliente não vira recebedor', () => {
    expect(
      montarEntrega({ ...OBRA, cnpjCpf: '11.222.333/0001-81', nome: 'X' }, dest)
        .entrega,
    ).not.toHaveProperty('cnpjCpf');
  });

  it('entrega para outra pessoa: cnpjCpf, nome e IE do recebedor', () => {
    const r = montarEntrega(
      { ...OBRA, cnpjCpf: '529.982.247-25', nome: 'MARIA OBRA', ie: '' },
      dest,
    );
    expect(r.entrega).toMatchObject({
      cnpjCpf: '52998224725',
      nome: 'MARIA OBRA',
    });
    expect(r.entrega).not.toHaveProperty('ie');
    expect(
      montarEntrega({ ...OBRA, cnpjCpf: '42580788000100', ie: 'isento' }, dest)
        .entrega,
    ).toMatchObject({ ie: 'ISENTO' });
  });

  it('endereço incompleto: erro no pré-flight, campo a campo', () => {
    const r = montarEntrega(
      {
        logradouro: 'RUA X',
        numero: '',
        bairro: '',
        municipio: 'SAO LUIS',
        codigoMunicipio: '211',
        uf: 'MA',
        cep: '650',
      },
      dest,
    );
    expect(r.problemas.map((p) => p.campo)).toEqual([
      'entrega.bairro',
      'entrega.codigoMunicipio',
      'entrega.cep',
    ]);
    expect(r.problemas.every((p) => p.severidade === 'error')).toBe(true);
    expect(r.entrega?.endereco).toMatchObject({ numero: 'S/N' });
  });
});

describe('A23: cobrança (venda a prazo)', () => {
  const hoje = '2026-11-25';
  const boleto = (
    dueDate: string,
    amountCents: number,
    status = 'PENDING',
  ) => ({
    dueDate: new Date(`${dueDate}T12:00:00Z`),
    amountCents,
    status,
  });

  it('boletos viram parcelas em ordem de vencimento, sem número de parcela; fatura = número do pedido', () => {
    const r = montarCobranca(
      67,
      [
        boleto('2027-01-24', 30000),
        boleto('2026-12-25', 30000),
        boleto('2026-12-01', 5000, 'CANCELLED'),
        boleto('2027-02-23', 40050),
      ],
      hoje,
    );
    expect(r.problemas).toEqual([]);
    expect(r.somaCents).toBe(100050);
    expect(r.cobranca).toEqual({
      numeroFatura: '67',
      valorOriginal: 1000.5,
      desconto: 0,
      valorLiquido: 1000.5,
      parcelas: [
        { vencimento: '2026-12-25', valor: 300 },
        { vencimento: '2027-01-24', valor: 300 },
        { vencimento: '2027-02-23', valor: 400.5 },
      ],
    });
    // soma das parcelas = valor líquido
    const soma = r.cobranca!.parcelas.reduce((s, p) => s + p.valor, 0);
    expect(Number(soma.toFixed(2))).toBe(r.cobranca!.valorLiquido);
    expect(r.cobranca!.parcelas[0]).not.toHaveProperty('numero');
  });

  it('venda à vista (sem boletos): não manda cobrança', () => {
    expect(montarCobranca(67, [], hoje)).toEqual({
      somaCents: 0,
      problemas: [],
    });
    expect(
      montarCobranca(67, [boleto('2027-01-01', 100, 'CANCELLED')], hoje)
        .cobranca,
    ).toBeUndefined();
  });

  it('parcela vencida: erro claro (a SEFAZ recusa vencimento no passado)', () => {
    const r = montarCobranca(
      67,
      [boleto('2026-11-24', 100), boleto('2026-11-25', 100)],
      hoje,
    );
    expect(r.problemas).toHaveLength(1);
    expect(r.problemas[0]).toMatchObject({
      campo: 'cobranca.parcelas[0].vencimento',
      severidade: 'error',
    });
    expect(r.problemas[0].mensagem).toMatch(/24\/11\/2026 já venceu/);
  });

  it('forma de pagamento: os boletos entram como BOLETO e fecham com o total', () => {
    const p = montarPagamento([], 100050, 100050);
    expect(p.formas).toEqual([{ meio: 'BOLETO', valor: 1000.5 }]);
    expect(p.fecha).toBe(true);
    expect(p.avisos).toEqual([]);
  });

  it('hoje no fuso de Brasília', () => {
    expect(hojeNoBrasil(new Date('2026-11-26T02:30:00Z'))).toBe('2026-11-25');
  });
});

describe('A23: volumes', () => {
  it('só com quantidade ou espécie; pesos e marca quando houver', () => {
    expect(montarVolumes({})).toBeUndefined();
    expect(
      montarVolumes({ volumesMarca: 'X', pesoBrutoKg: 10 }),
    ).toBeUndefined();
    expect(
      montarVolumes({
        volumesQuantidade: 12,
        volumesEspecie: ' CAIXA ',
        volumesMarca: 'PORTOBELLO',
        pesoBrutoKg: 380.5,
        pesoLiquidoKg: 0,
      }),
    ).toEqual([
      {
        quantidade: 12,
        especie: 'CAIXA',
        marca: 'PORTOBELLO',
        pesoBruto: 380.5,
      },
    ]);
  });
});

describe('A23: contatos e logo da loja', () => {
  it('telefone e e-mail do perfil vão ao serviço como a série e o texto (null não vai; "" limpa no PUT)', () => {
    expect(
      camposA22DoPerfil(
        { serieNfe: null, telefone: '(98) 99114-5385', email: 'loja@x.com' },
        'criar',
      ),
    ).toEqual({ telefone: '98991145385', email: 'loja@x.com' });
    expect(camposA22DoPerfil({ telefone: '', email: '' }, 'atualizar')).toEqual(
      { telefone: '', email: '' },
    );
    expect(camposA22DoPerfil({ telefone: '', email: '' }, 'criar')).toEqual({});
    expect(
      camposA22DoPerfil({ telefone: null, email: null }, 'atualizar'),
    ).toEqual({});
  });

  it('validação do perfil: telefone 10–11 dígitos (aceita máscara) e e-mail válido; vazio apaga', async () => {
    const erros = async (o: any) =>
      (await validate(plainToInstance(UpsertFiscalProfileDto, o))).map(
        (e) => e.property,
      );
    expect(
      await erros({ telefone: '(98) 3221-0000', email: 'loja@x.com' }),
    ).toEqual([]);
    expect(
      plainToInstance(UpsertFiscalProfileDto, { telefone: '(98) 3221-0000' })
        .telefone,
    ).toBe('9832210000');
    expect(await erros({ telefone: '', email: '' })).toEqual([]);
    expect(await erros({ telefone: '3221-0000' })).toEqual(['telefone']);
    expect(await erros({ email: 'loja.com' })).toEqual(['email']);
  });

  function servico() {
    const prisma: any = {
      clinicFiscalConfig: {
        findUnique: jest.fn().mockResolvedValue({ nexosTenantId: 't1' }),
      },
    };
    const http: any = { put: jest.fn(), get: jest.fn(), delete: jest.fn() };
    const env: Record<string, string> = {
      FISCAL_MASTER_API_KEY: 'master',
      FISCAL_MICROSERVICE_URL: 'http://fiscal/api/v1',
    };
    return {
      service: new FiscalService(
        prisma,
        http,
        { get: (k: string) => env[k] } as any,
        {} as any,
        {} as any,
      ),
      http,
    };
  }

  it('logo: PUT /tenants/{id}/logo multipart no campo file, com a chave mestra', async () => {
    const { service, http } = servico();
    http.put.mockReturnValue(of({ status: 204 }));
    await service.enviarLogo('c1', {
      buffer: Buffer.from('png'),
      originalname: 'logo.png',
      mimetype: 'image/png',
    });
    const [url, form, opcoes] = http.put.mock.calls[0];
    expect(url).toBe('http://fiscal/api/v1/tenants/t1/logo');
    expect(opcoes.headers['X-API-Key']).toBe('master');
    expect(opcoes.headers['content-type']).toMatch(/multipart\/form-data/);
    expect(form.getBuffer().toString()).toMatch(
      /name="file"; filename="logo.png"/,
    );
  });

  it('logo acima de 300 KB: recusado no ERP, sem chamar o serviço', async () => {
    const { service, http } = servico();
    await expect(
      service.enviarLogo('c1', { buffer: Buffer.alloc(301 * 1024) }),
    ).rejects.toThrow(/limite é 300 KB/);
    expect(http.put).not.toHaveBeenCalled();
  });

  it('recusa do serviço (arquivo inválido) aparece para o operador', async () => {
    const { service, http } = servico();
    http.put.mockReturnValue(
      throwError(() => ({
        response: {
          status: 400,
          data: {
            message:
              'Formato de logo inválido. Envie apenas PNG ou JPEG, identificado pelo conteúdo do arquivo.',
          },
        },
      })),
    );
    const erro = await service
      .enviarLogo('c1', { buffer: Buffer.from('gif') })
      .catch((e) => e);
    expect(erro).toBeInstanceOf(BadRequestException);
    expect(erro.message).toBe(
      'O serviço fiscal recusou o logo: Formato de logo inválido. Envie apenas PNG ou JPEG, identificado pelo conteúdo do arquivo.',
    );
  });

  it('sem logo no serviço (404): null; remover chama DELETE', async () => {
    const { service, http } = servico();
    http.get.mockReturnValue(throwError(() => ({ response: { status: 404 } })));
    expect(await service.obterLogo('c1')).toBeNull();
    http.delete.mockReturnValue(of({ status: 204 }));
    await service.removerLogo('c1');
    expect(http.delete.mock.calls[0][0]).toBe(
      'http://fiscal/api/v1/tenants/t1/logo',
    );
  });
});

describe('A23: payload da nota e pré-flight', () => {
  const perfil = {
    uf: 'MA',
    crt: 1,
    cnpj: '42580788000100',
    municipioIbge: '2111300',
  };
  const taxas = {
    calcular: jest.fn().mockResolvedValue({
      icms: { cst: '102', aliquota: 0, vBC: 0 },
      pis: { cst: '49', aliquota: 0, vBC: 0 },
      cofins: { cst: '49', aliquota: 0, vBC: 0 },
      icmsSt: null,
      fcp: null,
      difal: null,
      ipi: null,
      regrasAplicadas: [],
      avisos: [],
    }),
  };
  const service: any = new FiscalService(
    {} as any,
    {} as any,
    { get: () => undefined } as any,
    new CfopResolverService(),
    taxas as any,
  );
  const amanha = (dias: number) => {
    const d = new Date(`${hojeNoBrasil()}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d;
  };
  const pedido = (over: any = {}) => ({
    id: 'o1',
    clinicId: 'c1',
    number: 70,
    status: 'AGUARDANDO_PAGAMENTO',
    discountCents: 0,
    deliveryFee: 0,
    totalCents: 60000,
    notes: null,
    customer: {
      name: 'CLIENTE LTDA',
      document: '11222333000181',
      indicadorIe: 1,
      stateRegistration: '123456789',
      consumidorFinal: false,
      phone: '(98) 3221-0000',
      email: 'compras@cliente.com.br',
      address: 'RUA DAS FLORES',
      addressNumber: '100',
      neighborhood: 'CENTRO',
      city: 'SAO LUIS',
      state: 'MA',
      zipCode: '65010-000',
      municipioIbge: '2111300',
    },
    items: [
      {
        quantityBoxes: 2,
        totalCents: 60000,
        product: {
          id: 'p1',
          sku: 'P1',
          name: 'PISO',
          ncm: '69072100',
          origin: 0,
          unit: 'UN',
        },
      },
    ],
    payments: [],
    invoices: [
      { amountCents: 30000, dueDate: amanha(30), status: 'PENDING' },
      { amountCents: 30000, dueDate: amanha(60), status: 'PENDING' },
    ],
    entregaEndereco: OBRA,
    volumesQuantidade: 2,
    volumesEspecie: 'CAIXA',
    ...over,
  });

  it('manda contatos, entrega, cobrança, volumes e BOLETO; nada disso fica fixo', async () => {
    const p = await service.buildEmitPayload(pedido(), {}, perfil, {
      name: 'Ana',
    });
    expect(p.destinatario).toMatchObject({
      telefone: '9832210000',
      email: 'compras@cliente.com.br',
    });
    expect(p.entrega.endereco).toMatchObject({
      logradouro: 'AV. DOS HOLANDESES',
      uf: 'MA',
      cep: '65071380',
    });
    expect(p.cobranca.numeroFatura).toBe('70');
    expect(p.cobranca.parcelas).toHaveLength(2);
    expect(p.cobranca.valorLiquido).toBe(600);
    expect(p.pagamento).toEqual({
      tipo: 'A_PRAZO',
      formas: [{ meio: 'BOLETO', valor: 600 }],
    });
    expect(p.frete.volumes).toEqual([{ quantidade: 2, especie: 'CAIXA' }]);
    expect(p.itens[0]).not.toHaveProperty('valorAproximadoTributos'); // sem tabela do IBPT
    expect(p.frete).not.toHaveProperty('transportadora'); // sem cadastro de transportadora
    const t = service.toTransmissionPayload(p);
    expect(t).not.toHaveProperty('_problemasA23');
    // venda a prazo aguardando pagamento pode emitir
    const erros = service.runLocalPreflight(pedido(), p, perfil);
    expect(erros.find((e: any) => e.campo === 'pedido.status')).toBeUndefined();
  });

  it('sem boleto, sem entrega e sem volume: a nota sai como antes', async () => {
    const p = await service.buildEmitPayload(
      pedido({
        invoices: [],
        entregaEndereco: null,
        volumesQuantidade: null,
        volumesEspecie: null,
        status: 'PAGO',
        payments: [{ method: 'PIX', status: 'APPROVED', amountCents: 60000 }],
      }),
      {},
      perfil,
    );
    expect(p).not.toHaveProperty('cobranca');
    expect(p).not.toHaveProperty('entrega');
    expect(p.frete).not.toHaveProperty('volumes');
    expect(p.pagamento).toEqual({
      tipo: 'A_VISTA',
      formas: [{ meio: 'PIX', valor: 600 }],
    });
  });

  it('aguardando pagamento sem boleto continua bloqueado; parcela vencida e entrega incompleta barram', async () => {
    const semBoleto = pedido({ invoices: [] });
    const p1 = await service.buildEmitPayload(semBoleto, {}, perfil);
    expect(
      service
        .runLocalPreflight(semBoleto, p1, perfil)
        .find((e: any) => e.campo === 'pedido.status'),
    ).toBeDefined();

    const vencida = pedido({
      invoices: [
        { amountCents: 60000, dueDate: amanha(-1), status: 'PENDING' },
      ],
      entregaEndereco: { ...OBRA, cep: '' },
    });
    const p2 = await service.buildEmitPayload(vencida, {}, perfil);
    const campos = service
      .runLocalPreflight(vencida, p2, perfil)
      .filter((e: any) => e.severidade === 'error')
      .map((e: any) => e.campo);
    expect(campos).toEqual(
      expect.arrayContaining([
        'cobranca.parcelas[0].vencimento',
        'entrega.cep',
      ]),
    );
  });
});
