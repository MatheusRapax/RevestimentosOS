import { of, throwError } from 'rxjs';
import {
  contatosDaLoja,
  decodificarDataUri,
  fonteDoLogo,
  hashDoLogo,
  telefoneDaLoja,
  tipoDaImagem,
} from './logo-da-loja';
import { FiscalService } from './fiscal.service';
import { QuoteTemplatesService } from '../../quotes/quote-templates.service';
import { AdminService } from '../../admin/admin.service';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('resto-do-png'),
]);
const dataUri = (b: Buffer, tipo = 'image/png') =>
  `data:${tipo};base64,${b.toString('base64')}`;

describe('logo e contatos da loja: de onde vêm (A23)', () => {
  it('logo: o da loja; vazio, o do modelo de orçamento padrão; nenhum, null', () => {
    expect(fonteDoLogo('https://x/logo.png', dataUri(PNG))).toEqual({
      valor: 'https://x/logo.png',
      origem: 'loja',
    });
    expect(fonteDoLogo('  ', dataUri(PNG))).toEqual({
      valor: dataUri(PNG),
      origem: 'modelo-orcamento',
    });
    expect(fonteDoLogo(null, null)).toBeNull();
  });

  it('lê a imagem do data URI do modelo de orçamento e reconhece PNG/JPEG pelo conteúdo', () => {
    const d = decodificarDataUri(dataUri(PNG));
    expect(d?.conteudo.equals(PNG)).toBe(true);
    expect(tipoDaImagem(PNG)).toBe('image/png');
    expect(tipoDaImagem(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0]))).toBe(
      'image/jpeg',
    );
    expect(tipoDaImagem(Buffer.from('<svg/>'))).toBeNull();
    expect(decodificarDataUri('https://x/logo.png')).toBeNull();
  });

  it('contatos: os do perfil; vazios, os do modelo (só se válidos)', () => {
    const modelo = {
      companyPhone: '+55 (98) 3221-0000',
      companyEmail: 'vendas@loja.com',
    };
    expect(
      contatosDaLoja(
        { telefone: '98991145385', email: 'fiscal@loja.com' },
        modelo,
      ),
    ).toEqual({
      telefone: '98991145385',
      email: 'fiscal@loja.com',
    });
    expect(contatosDaLoja({ telefone: null, email: '' }, modelo)).toEqual({
      telefone: '9832210000',
      email: 'vendas@loja.com',
    });
    // modelo com dado inválido não entra (nem trava a sincronização)
    expect(
      contatosDaLoja(
        { telefone: null, email: null },
        { companyPhone: '3221-0000', companyEmail: 'x' },
      ),
    ).toEqual({
      telefone: null,
      email: null,
    });
    expect(telefoneDaLoja('(98) 99114-5385')).toBe('98991145385');
  });
});

describe('sincronização do logo com o serviço fiscal (A23)', () => {
  function build(
    opts: { config?: any; logoUrl?: string | null; modelo?: any } = {},
  ) {
    const prisma: any = {
      clinicFiscalConfig: {
        findUnique: jest
          .fn()
          .mockResolvedValue(
            opts.config === undefined
              ? { nexosTenantId: 't1', logoHash: null, logoErro: null }
              : opts.config,
          ),
        update: jest.fn().mockResolvedValue({}),
      },
      clinic: {
        findUnique: jest
          .fn()
          .mockResolvedValue({ logoUrl: opts.logoUrl ?? null }),
      },
      quoteTemplate: {
        findFirst: jest.fn().mockResolvedValue(opts.modelo ?? null),
      },
    };
    const http: any = { put: jest.fn(), get: jest.fn(), delete: jest.fn() };
    const env: Record<string, string> = {
      FISCAL_MASTER_API_KEY: 'master',
      FISCAL_MICROSERVICE_URL: 'http://fiscal/api/v1',
    };
    const service = new FiscalService(
      prisma,
      http,
      { get: (k: string) => env[k] } as any,
      {} as any,
      {} as any,
    );
    return { service, prisma, http };
  }
  const gravado = (prisma: any) =>
    prisma.clinicFiscalConfig.update.mock.calls.at(-1)?.[0].data;

  it('sem logo na loja, envia o do modelo de orçamento (PUT multipart no campo file, chave mestra) e guarda o hash', async () => {
    const { service, http, prisma } = build({
      modelo: { companyLogo: dataUri(PNG) },
    });
    http.put.mockReturnValue(of({ status: 204 }));
    const r = await service.sincronizarLogo('c1');
    expect(r).toEqual({
      ok: true,
      acao: 'enviado',
      origem: 'modelo-orcamento',
    });
    const [url, form, opcoes] = http.put.mock.calls[0];
    expect(url).toBe('http://fiscal/api/v1/tenants/t1/logo');
    expect(opcoes.headers['X-API-Key']).toBe('master');
    const corpo = form.getBuffer();
    expect(corpo.toString('latin1')).toMatch(
      /name="file"; filename="logo.png"\r\nContent-Type: image\/png/,
    );
    expect(corpo.includes(PNG)).toBe(true);
    expect(gravado(prisma)).toMatchObject({
      logoHash: hashDoLogo(PNG),
      logoErro: null,
    });
  });

  it('logo da loja por URL: baixa e envia; logo da loja tem prioridade sobre o do modelo', async () => {
    const { service, http } = build({
      logoUrl: 'https://cdn.loja.com/logo.png',
      modelo: { companyLogo: dataUri(Buffer.from('outro')) },
    });
    http.get.mockReturnValue(of({ data: PNG }));
    http.put.mockReturnValue(of({ status: 204 }));
    const r = await service.sincronizarLogo('c1');
    expect(http.get.mock.calls[0][0]).toBe('https://cdn.loja.com/logo.png');
    expect(r.origem).toBe('loja');
    expect(http.put.mock.calls[0][1].getBuffer().includes(PNG)).toBe(true);
  });

  it('mesma imagem já enviada: não reenvia (a não ser no setup, com forcar)', async () => {
    const { service, http } = build({
      config: {
        nexosTenantId: 't1',
        logoHash: hashDoLogo(PNG),
        logoErro: null,
      },
      modelo: { companyLogo: dataUri(PNG) },
    });
    expect(await service.sincronizarLogo('c1')).toMatchObject({
      acao: 'sem-mudanca',
    });
    expect(http.put).not.toHaveBeenCalled();
    http.put.mockReturnValue(of({ status: 204 }));
    await service.sincronizarLogo('c1', { forcar: true });
    expect(http.put).toHaveBeenCalledTimes(1);
  });

  it('recusa do serviço (formato) fica gravada com o motivo, sem lançar', async () => {
    const { service, http, prisma } = build({
      modelo: { companyLogo: dataUri(Buffer.from('<svg/>'), 'image/svg+xml') },
    });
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
    const r = await service.sincronizarLogo('c1');
    expect(r.ok).toBe(false);
    expect(r.message).toBe(
      'O serviço fiscal recusou o logo: Formato de logo inválido. Envie apenas PNG ou JPEG, identificado pelo conteúdo do arquivo.',
    );
    expect(gravado(prisma)).toMatchObject({ logoErro: r.message });
    expect(gravado(prisma)).not.toHaveProperty('logoHash');
  });

  it('arquivo grande demais (413 sem corpo): motivo claro com o tamanho', async () => {
    const { service, http } = build({
      modelo: { companyLogo: dataUri(Buffer.alloc(500 * 1024)) },
    });
    http.put.mockReturnValue(
      throwError(() => ({ response: { status: 413, data: '' } })),
    );
    const r = await service.sincronizarLogo('c1');
    expect(r.message).toMatch(/grande demais \(500 KB; o limite é 300 KB\)/);
  });

  it('logo removido da loja: DELETE só se foi o ERP que enviou', async () => {
    const enviado = build({
      config: { nexosTenantId: 't1', logoHash: 'abc', logoErro: null },
    });
    enviado.http.delete.mockReturnValue(of({ status: 204 }));
    expect(await enviado.service.sincronizarLogo('c1')).toEqual({
      ok: true,
      acao: 'removido',
    });
    expect(enviado.http.delete.mock.calls[0][0]).toBe(
      'http://fiscal/api/v1/tenants/t1/logo',
    );
    expect(gravado(enviado.prisma)).toMatchObject({
      logoHash: null,
      logoErro: null,
    });

    const deOutroLugar = build({
      config: { nexosTenantId: 't1', logoHash: null, logoErro: null },
    });
    expect(
      await deOutroLugar.service.sincronizarLogo('c1', { forcar: true }),
    ).toEqual({ ok: true, acao: 'sem-logo' });
    expect(deOutroLugar.http.delete).not.toHaveBeenCalled();
  });

  it('loja sem cadastro no serviço: não faz nada', async () => {
    const { service, http } = build({
      config: null,
      modelo: { companyLogo: dataUri(PNG) },
    });
    expect(await service.sincronizarLogo('c1')).toEqual({
      ok: false,
      acao: 'ignorado',
    });
    expect(http.put).not.toHaveBeenCalled();
  });

  it('caminho de arquivo fora da pasta de uploads é recusado (sem ler o disco)', async () => {
    const { service, prisma } = build({ logoUrl: '../../etc/passwd' });
    const r = await service.sincronizarLogo('c1');
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(
      /não é uma imagem, uma URL nem um arquivo da pasta de uploads/,
    );
    expect(gravado(prisma).logoErro).toMatch(
      /Não foi possível ler o logo da loja/,
    );
  });
});

describe('gatilhos: modelo de orçamento e logo da loja (A23)', () => {
  it('salvar o modelo de orçamento reenvia e devolve a recusa como avisoFiscal', async () => {
    const prisma: any = {
      quoteTemplate: {
        findFirst: jest.fn().mockResolvedValue({ id: 'm1', isDefault: true }),
        update: jest.fn().mockResolvedValue({ id: 'm1', name: 'Padrão' }),
        updateMany: jest.fn(),
      },
    };
    const fiscal: any = {
      avisoAoMudarDadosDaLoja: jest
        .fn()
        .mockResolvedValue('O serviço fiscal recusou o logo: X'),
    };
    const s = new QuoteTemplatesService(prisma, fiscal);
    expect(
      await s.update('m1', 'c1', { companyLogo: 'data:,' } as any),
    ).toEqual({
      id: 'm1',
      name: 'Padrão',
      avisoFiscal: 'O serviço fiscal recusou o logo: X',
    });
    fiscal.avisoAoMudarDadosDaLoja.mockResolvedValue(null);
    expect(await s.update('m1', 'c1', {} as any)).toEqual({
      id: 'm1',
      name: 'Padrão',
    });
    expect(fiscal.avisoAoMudarDadosDaLoja).toHaveBeenCalledWith('c1');
  });

  it('trocar o logo da loja (admin) reenvia; sem troca de logo, não chama', async () => {
    const prisma: any = {
      clinic: { update: jest.fn().mockResolvedValue({ id: 'c1' }) },
    };
    const fiscal: any = {
      avisoAoMudarDadosDaLoja: jest.fn().mockResolvedValue(null),
    };
    const s = new AdminService(prisma, fiscal);
    await s.updateTenant('c1', { name: 'Loja' } as any);
    expect(fiscal.avisoAoMudarDadosDaLoja).not.toHaveBeenCalled();
    await s.updateTenant('c1', { logoUrl: 'https://cdn/logo.png' } as any);
    expect(fiscal.avisoAoMudarDadosDaLoja).toHaveBeenCalledWith('c1');
  });

  it('aviso para a tela junta logo e contatos; sem cadastro no serviço, nada', async () => {
    const service = new FiscalService(
      {} as any,
      {} as any,
      { get: () => undefined } as any,
      {} as any,
      {} as any,
    );
    jest.spyOn(service, 'aoMudarDadosDaLoja').mockResolvedValue({
      logo: {
        ok: false,
        acao: 'enviado',
        message: 'O serviço fiscal recusou o logo: grande.',
      },
      contatos: { ok: false, message: 'Telefone inválido.' },
    });
    expect(await service.avisoAoMudarDadosDaLoja('c1')).toBe(
      'O serviço fiscal recusou o logo: grande. Telefone e e-mail da loja não foram atualizados no serviço fiscal: Telefone inválido.',
    );
    (service.aoMudarDadosDaLoja as jest.Mock).mockResolvedValue({
      logo: { ok: false, acao: 'ignorado' },
      contatos: { ok: false, skipped: true },
    });
    expect(await service.avisoAoMudarDadosDaLoja('c1')).toBeNull();
  });
});
