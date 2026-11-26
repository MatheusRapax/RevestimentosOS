import { ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { of, throwError } from 'rxjs';
import { camposA22DoPerfil, lerNumeracao } from './serie-numeracao';
import { FiscalService } from './fiscal.service';
import { DefinirNumeracaoDto } from '../dto/definir-numeracao.dto';
import { UpsertFiscalProfileDto } from '../dto/upsert-fiscal-profile.dto';

const CLINIC = 'clinic-1';
const TENANT = 'b0f83fb5-f870-4df5-95f6-95ad939cca08';
const API = 'http://fiscal.teste/api/v1';
const TEXTO =
  'DOCUMENTO EMITIDO POR ME OU EPP OPTANTE PELO SIMPLES NACIONAL. NAO GERA DIREITO A CREDITO FISCAL DE IPI.';

const perfil = (over: any = {}) => ({
  clinicId: CLINIC,
  cnpj: '42580788000100',
  ie: '123456789',
  im: null,
  crt: 1,
  logradouro: 'RUA TESTE',
  numero: '08',
  complemento: 'QUADRA25',
  bairro: 'COHAMA',
  municipioIbge: '2111300',
  municipioNome: 'SAO LUIS',
  uf: 'MA',
  cep: '65073830',
  serieNfe: 10,
  serieNfeDefinida: true,
  informacoesComplementaresPadrao: TEXTO,
  ...over,
});

function build(opts: { config?: any; perfil?: any } = {}) {
  const prisma: any = {
    clinicFiscalConfig: {
      findUnique: jest.fn().mockResolvedValue(opts.config ?? null),
      upsert: jest.fn().mockResolvedValue({}),
      update: jest.fn().mockResolvedValue({}),
    },
    quoteTemplate: { findFirst: jest.fn().mockResolvedValue(null) },

    fiscalProfile: {
      findUnique: jest
        .fn()
        .mockResolvedValue(opts.perfil === undefined ? perfil() : opts.perfil),
    },
  };
  const http: any = { get: jest.fn(), post: jest.fn(), put: jest.fn() };
  const env: Record<string, string> = {
    FISCAL_MASTER_API_KEY: 'master-teste',
    FISCAL_MICROSERVICE_URL: API,
  };
  const service = new FiscalService(
    prisma,
    http,
    { get: (k: string) => env[k] } as any,
    {} as any,
    {} as any,
  );
  jest.spyOn(service, 'registrarWebhook').mockResolvedValue({ ok: true });
  return { service, prisma, http };
}

const comTenant = {
  clinicId: CLINIC,
  nexosTenantId: TENANT,
  nexosApiKey: 'k',
  environment: '2',
};

describe('A22: campos do perfil enviados ao serviço', () => {
  it('série sempre que houver; texto no POST só se tiver conteúdo', () => {
    expect(camposA22DoPerfil(perfil(), 'criar')).toEqual({
      serieNfe: 10,
      informacoesComplementaresPadrao: TEXTO,
    });
    expect(
      camposA22DoPerfil(
        perfil({ informacoesComplementaresPadrao: '  ' }),
        'criar',
      ),
    ).toEqual({ serieNfe: 10 });
  });

  it('no PUT, texto vazio vai para limpar; texto nunca definido (null) não vai', () => {
    expect(
      camposA22DoPerfil(
        perfil({ informacoesComplementaresPadrao: '' }),
        'atualizar',
      ),
    ).toEqual({ serieNfe: 10, informacoesComplementaresPadrao: '' });
    expect(
      camposA22DoPerfil(
        perfil({ informacoesComplementaresPadrao: null }),
        'atualizar',
      ),
    ).toEqual({ serieNfe: 10 });
  });

  it('série nunca escolhida no ERP (padrão da coluna) não vai; escolhida vai', () => {
    expect(
      camposA22DoPerfil({ serieNfe: 1, serieNfeDefinida: false }, 'atualizar'),
    ).toEqual({});
    expect(
      camposA22DoPerfil({ serieNfe: 10, serieNfeDefinida: true }, 'atualizar'),
    ).toEqual({ serieNfe: 10 });
  });

  it('série 0 é válida e vai', () => {
    expect(camposA22DoPerfil({ serieNfe: 0 }, 'atualizar')).toEqual({
      serieNfe: 0,
    });
  });
});

describe('A22: validação dos dados da loja', () => {
  const erros = async (cls: any, obj: any) =>
    (await validate(plainToInstance(cls, obj))).map((e) => e.property);

  it('série da NF-e de 0 a 889 e texto até 1000 caracteres no perfil', async () => {
    expect(await erros(UpsertFiscalProfileDto, { serieNfe: 0 })).toEqual([]);
    expect(await erros(UpsertFiscalProfileDto, { serieNfe: 889 })).toEqual([]);
    expect(await erros(UpsertFiscalProfileDto, { serieNfe: 890 })).toEqual([
      'serieNfe',
    ]);
    expect(await erros(UpsertFiscalProfileDto, { serieNfe: -1 })).toEqual([
      'serieNfe',
    ]);
    expect(
      await erros(UpsertFiscalProfileDto, {
        informacoesComplementaresPadrao: 'x'.repeat(1000),
      }),
    ).toEqual([]);
    expect(
      await erros(UpsertFiscalProfileDto, {
        informacoesComplementaresPadrao: 'x'.repeat(1001),
      }),
    ).toEqual(['informacoesComplementaresPadrao']);
  });

  it('próximo número: ambiente, série 0 a 889 e número de 1 a 999999999', async () => {
    const ok = { environment: 'producao', serie: 10, proximoNumero: 263 };
    expect(await erros(DefinirNumeracaoDto, ok)).toEqual([]);
    expect(
      await erros(DefinirNumeracaoDto, { ...ok, environment: 'teste' }),
    ).toEqual(['environment']);
    expect(await erros(DefinirNumeracaoDto, { ...ok, serie: 890 })).toEqual([
      'serie',
    ]);
    expect(
      await erros(DefinirNumeracaoDto, { ...ok, proximoNumero: 0 }),
    ).toEqual(['proximoNumero']);
    expect(
      await erros(DefinirNumeracaoDto, { ...ok, proximoNumero: 1000000000 }),
    ).toEqual(['proximoNumero']);
  });
});

describe('A22: setup e sincronização levam a série e o texto da loja', () => {
  it('POST /tenants com série e texto do perfil, sempre em homologação e sem confirmarProducao', async () => {
    const { service, http } = build();
    http.post
      .mockReturnValueOnce(of({ data: { id: TENANT } }))
      .mockReturnValueOnce(of({ data: { apiKey: 'k' } }))
      .mockReturnValueOnce(of({ data: {} }));
    await service.setupNexosFiscal(
      CLINIC,
      'LOJA',
      '',
      Buffer.from('x'),
      's',
      'a.pfx',
      {},
    );
    const corpo = http.post.mock.calls[0][1];
    expect(corpo.serieNfe).toBe(10);
    expect(corpo.informacoesComplementaresPadrao).toBe(TEXTO);
    expect(corpo.environment).toBe('homologacao');
    expect(corpo).not.toHaveProperty('confirmarProducao');
  });

  it('CNPJ já cadastrado (409): erro com o cadastro existente, sem adotar nem seguir o setup', async () => {
    const { service, http, prisma } = build();
    http.post.mockReturnValueOnce(
      throwError(() => ({
        response: {
          status: 409,
          data: {
            message: 'Já existe uma empresa com este CNPJ.',
            tenantId: 'outro-tenant',
          },
        },
      })),
    );
    const erro = await service
      .setupNexosFiscal(CLINIC, 'LOJA', '', Buffer.from('x'), 's', 'a.pfx', {})
      .catch((e) => e);
    expect(erro).toBeInstanceOf(ConflictException);
    expect(erro.message).toMatch(
      /já tem uma empresa com este CNPJ \(cadastro outro-tenant\)/,
    );
    expect(erro.message).toMatch(/não liga esta loja a esse cadastro sozinho/);
    expect(http.post).toHaveBeenCalledTimes(1); // nem chave, nem certificado
    expect(prisma.clinicFiscalConfig.upsert).not.toHaveBeenCalled();
    expect(prisma.clinicFiscalConfig.update).not.toHaveBeenCalled();
  });

  it('PUT /tenants/{id} da sincronização leva série e texto (vazio limpa)', async () => {
    const { service, http } = build({
      config: comTenant,
      perfil: perfil({ informacoesComplementaresPadrao: '' }),
    });
    http.get.mockReturnValue(of({ data: { cnpj: '42580788000100' } }));
    http.put.mockReturnValue(
      of({ data: { serieNfe: 10, informacoesComplementaresPadrao: '' } }),
    );
    const r = await service.syncTenantFromProfile(CLINIC);
    const corpo = http.put.mock.calls[0][1];
    expect(corpo.serieNfe).toBe(10);
    expect(corpo.informacoesComplementaresPadrao).toBe('');
    expect(corpo).not.toHaveProperty('environment');
    expect(r.tenant.serieNfe).toBe(10);
  });
});

describe('A22: numeração da NF-e', () => {
  it('lê numeracao[] do GET /tenants/{id} com a chave mestra', async () => {
    const { service, http } = build({ config: comTenant });
    http.get.mockReturnValue(
      of({
        data: {
          environment: 'homologacao',
          serieNfe: 10,
          informacoesComplementaresPadrao: TEXTO,
          numeracao: [
            {
              environment: 'homologacao',
              serie: 1,
              ultimoNumero: 24,
              proximoNumero: 25,
            },
            {
              environment: 'producao',
              serie: 10,
              ultimoNumero: 262,
              proximoNumero: 263,
            },
          ],
        },
      }),
    );
    const r = await service.consultarNumeracao(CLINIC);
    expect(http.get.mock.calls[0][0]).toBe(`${API}/tenants/${TENANT}`);
    expect(http.get.mock.calls[0][1].headers['X-API-Key']).toBe('master-teste');
    expect(r.numeracao).toEqual([
      {
        environment: 'homologacao',
        serie: 1,
        ultimoNumero: 24,
        proximoNumero: 25,
      },
      {
        environment: 'producao',
        serie: 10,
        ultimoNumero: 262,
        proximoNumero: 263,
      },
    ]);
    expect(r).toMatchObject({
      ambienteDaLoja: 'homologacao',
      serieNoServico: 10,
      seriePerfil: 10,
      textoPadraoNoServico: TEXTO,
    });
  });

  it('serviço que ainda não informa a numeração: numeracao null (a tela avisa)', async () => {
    const { service, http } = build({ config: comTenant });
    http.get.mockReturnValue(of({ data: { environment: 'homologacao' } }));
    expect((await service.consultarNumeracao(CLINIC)).numeracao).toBeNull();
    expect(
      lerNumeracao({
        Numeracao: [
          {
            Environment: 'producao',
            Serie: 10,
            UltimoNumero: 5,
            ProximoNumero: 6,
          },
        ],
      }),
    ).toEqual([
      { environment: 'producao', serie: 10, ultimoNumero: 5, proximoNumero: 6 },
    ]);
  });

  it('define o próximo número com PUT /tenants/{id}/numeracao e a chave mestra', async () => {
    const { service, http } = build({ config: comTenant });
    http.put.mockReturnValue(
      of({
        data: {
          environment: 'producao',
          serie: 10,
          ultimoNumero: 262,
          proximoNumero: 263,
        },
      }),
    );
    const r = await service.definirProximoNumero(CLINIC, {
      environment: 'producao',
      serie: 10,
      proximoNumero: 263,
    });
    const [url, corpo, opcoes] = http.put.mock.calls[0];
    expect(url).toBe(`${API}/tenants/${TENANT}/numeracao`);
    expect(corpo).toEqual({
      environment: 'producao',
      serie: 10,
      proximoNumero: 263,
    });
    expect(opcoes.headers['X-API-Key']).toBe('master-teste');
    expect(r).toEqual({
      ok: true,
      environment: 'producao',
      serie: 10,
      ultimoNumero: 262,
      proximoNumero: 263,
    });
  });

  it('número já usado (409): mostra a recusa do serviço', async () => {
    const { service, http } = build({ config: comTenant });
    http.put.mockReturnValue(
      throwError(() => ({
        response: {
          status: 409,
          data: {
            message:
              'O próximo número não pode ser menor ou igual a um número já usado (último: 24).',
          },
        },
      })),
    );
    const erro = await service
      .definirProximoNumero(CLINIC, {
        environment: 'homologacao',
        serie: 1,
        proximoNumero: 10,
      })
      .catch((e) => e);
    expect(erro).toBeInstanceOf(ConflictException);
    expect(erro.message).toMatch(
      /recusou: O próximo número não pode ser menor .*último: 24.*Nada foi alterado/,
    );
  });

  it('serviço sem a rota (404) ou fora do ar: erro claro', async () => {
    const { service, http } = build({ config: comTenant });
    http.put.mockReturnValueOnce(
      throwError(() => ({ response: { status: 404, data: '' } })),
    );
    await expect(
      service.definirProximoNumero(CLINIC, {
        environment: 'producao',
        serie: 10,
        proximoNumero: 263,
      }),
    ).rejects.toThrow(
      /não encontrou o cadastro desta loja ou ainda não tem a rota de numeração/,
    );
    http.put.mockReturnValueOnce(
      throwError(() => ({
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED',
      })),
    );
    await expect(
      service.definirProximoNumero(CLINIC, {
        environment: 'producao',
        serie: 10,
        proximoNumero: 263,
      }),
    ).rejects.toThrow(/não respondeu/);
  });

  it('loja sem cadastro no serviço: pede o setup, sem chamar o serviço', async () => {
    const { service, http } = build({ config: null });
    await expect(service.consultarNumeracao(CLINIC)).rejects.toThrow(
      /Setup Inicial/,
    );
    await expect(
      service.definirProximoNumero(CLINIC, {
        environment: 'producao',
        serie: 10,
        proximoNumero: 263,
      }),
    ).rejects.toThrow(/Setup Inicial/);
    expect(http.get).not.toHaveBeenCalled();
    expect(http.put).not.toHaveBeenCalled();
  });
});
