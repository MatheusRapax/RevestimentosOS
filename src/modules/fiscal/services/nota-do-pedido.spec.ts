import { of, throwError } from 'rxjs';
import { FiscalService } from './fiscal.service';
import {
  documentoDaNotaRemota,
  documentoParaGravarEmissao,
  situacaoFiscalDoPedido,
} from './nota-do-pedido';

const API = 'http://fiscal.teste/api/v1';

// Pedido que teve nota de homologação autorizada antes de a loja passar para produção
const homologada = {
  id: 'loc-hom',
  uuid: 'doc-hom',
  status: 'APPROVED',
  environment: 'homologacao',
  createdAt: '2026-12-20T10:00:00Z',
};
const recusada = {
  id: 'loc-rec',
  uuid: 'doc-rec',
  status: 'REJECTED',
  environment: 'producao',
  createdAt: '2026-12-28T10:00:00Z',
};
const oficial = {
  id: 'loc-ofi',
  uuid: 'doc-ofi',
  status: 'APPROVED',
  environment: 'producao',
  createdAt: '2026-12-28T11:00:00Z',
};

describe('situação fiscal do pedido (uma nota viva por ambiente)', () => {
  it('loja em produção e só nota de homologação: oferece "Emitir NF-e" (oficial)', () => {
    expect(situacaoFiscalDoPedido([homologada], 'producao')).toEqual({
      ambienteDaLoja: 'producao',
      notaVivaId: null,
      podeEmitir: true,
      soTemNotaDeTeste: true,
    });
  });

  it('loja ainda em homologação: a nota de homologação autorizada impede outra', () => {
    const s = situacaoFiscalDoPedido([homologada], 'homologacao');
    expect(s.podeEmitir).toBe(false);
    expect(s.notaVivaId).toBe('loc-hom');
  });

  it('com a oficial autorizada não oferece emitir de novo', () => {
    const s = situacaoFiscalDoPedido([homologada, oficial], 'producao');
    expect(s.podeEmitir).toBe(false);
    expect(s.notaVivaId).toBe('loc-ofi');
    expect(s.soTemNotaDeTeste).toBe(false);
  });

  it('depois de uma recusa (ex.: 232, IE do destinatário) oferece emitir de novo', () => {
    expect(situacaoFiscalDoPedido([recusada], 'producao').podeEmitir).toBe(
      true,
    );
  });

  it('nota de homologação cancelada, loja em produção: oferece emitir', () => {
    const cancelada = { ...homologada, status: 'CANCELLED' };
    const s = situacaoFiscalDoPedido([cancelada], 'producao');
    expect(s.podeEmitir).toBe(true);
    expect(s.notaVivaId).toBeNull();
  });

  it('nota cancelada no próprio ambiente também libera nova emissão', () => {
    const cancelada = { ...oficial, status: 'CANCELLED' };
    expect(situacaoFiscalDoPedido([cancelada], 'producao').podeEmitir).toBe(
      true,
    );
  });

  it('nota em processamento conta como viva', () => {
    const s = situacaoFiscalDoPedido(
      [{ ...oficial, status: 'PROCESSING' }],
      'producao',
    );
    expect(s.podeEmitir).toBe(false);
  });

  it('registro sem ambiente gravado (anterior à A20) vale como homologação', () => {
    const antigo = { ...homologada, environment: null };
    expect(situacaoFiscalDoPedido([antigo], 'producao').podeEmitir).toBe(true);
    expect(situacaoFiscalDoPedido([antigo], 'homologacao').podeEmitir).toBe(
      false,
    );
  });
});

describe('qual registro recebe a emissão', () => {
  it('nota nova do serviço: nunca sobrescreve a de homologação autorizada', () => {
    expect(documentoParaGravarEmissao([homologada], 'doc-novo')).toBeNull();
  });

  it('reaproveita o registro recusado', () => {
    expect(
      documentoParaGravarEmissao([homologada, recusada], 'doc-novo')?.id,
    ).toBe('loc-rec');
  });

  it('nota repetida (mesmo documentId) grava no próprio registro', () => {
    expect(
      documentoParaGravarEmissao([homologada, oficial], 'doc-ofi')?.id,
    ).toBe('loc-ofi');
  });

  it('nota cancelada também não é sobrescrita', () => {
    expect(
      documentoParaGravarEmissao(
        [{ ...oficial, status: 'CANCELLED' }],
        'doc-novo',
      ),
    ).toBeNull();
  });
});

describe('qual registro recebe o webhook / a reconciliação', () => {
  it('pelo documentId', () => {
    expect(
      documentoDaNotaRemota([homologada, oficial], 'doc-ofi', 'producao')?.id,
    ).toBe('loc-ofi');
  });

  it('documentId desconhecido de produção não cai na nota de homologação', () => {
    expect(documentoDaNotaRemota([homologada], 'doc-x', 'producao')).toBeNull();
  });

  it('registro ainda sem documentId recebe a nota', () => {
    const semId = { ...recusada, uuid: null, status: 'PROCESSING' };
    expect(
      documentoDaNotaRemota([homologada, semId], 'doc-x', 'producao')?.id,
    ).toBe('loc-rec');
  });
});

describe('emitirNota com o serviço fiscal (oficial depois da homologação)', () => {
  function emissao(docs: any[], post: any) {
    const prisma: any = {
      fiscalDocument: {
        findMany: jest.fn().mockResolvedValue(docs),
        create: jest.fn().mockResolvedValue({}),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const http: any = {
      post: jest.fn().mockReturnValue(post),
      get: jest.fn().mockReturnValue(of({ data: { environment: 'producao' } })),
    };
    const service: any = new FiscalService(
      prisma,
      http,
      { get: () => undefined } as any,
      {} as any,
      {} as any,
    );
    service.assertEmissionAllowed = jest.fn().mockResolvedValue(undefined);
    service.buildEmitContext = jest.fn().mockResolvedValue({
      order: { id: 'o1', items: [] },
      profile: {},
      config: { environment: '1' },
      apiKey: 'k',
      apiUrl: API,
    });
    service.buildEmitPayload = jest.fn().mockResolvedValue({ itens: [] });
    service.runLocalPreflight = jest.fn().mockReturnValue([]);
    service.missingItemFiscalProducts = jest.fn().mockReturnValue([]);
    return { service, prisma };
  }

  it('cria o registro da oficial (documentId e ambiente do retorno) e mantém a de homologação', async () => {
    const { service, prisma } = emissao(
      [homologada],
      of({ data: { documentId: 'doc-ofi' } }),
    );
    const r = await service.emitirNota('o1', 'c1');
    expect(r.status).toBe('PROCESSING');
    expect(prisma.fiscalDocument.update).not.toHaveBeenCalled();
    expect(prisma.fiscalDocument.create.mock.calls[0][0].data).toMatchObject({
      orderId: 'o1',
      status: 'PROCESSING',
      uuid: 'doc-ofi',
      environment: 'producao',
    });
  });

  it('com a nota de homologação cancelada emite a oficial num registro novo', async () => {
    const { service, prisma } = emissao(
      [{ ...homologada, status: 'CANCELLED' }],
      of({ data: { documentId: 'doc-ofi' } }),
    );
    const r = await service.emitirNota('o1', 'c1');
    expect(r.status).toBe('PROCESSING');
    expect(prisma.fiscalDocument.update).not.toHaveBeenCalled();
    expect(prisma.fiscalDocument.create.mock.calls[0][0].data).toMatchObject({
      uuid: 'doc-ofi',
      environment: 'producao',
    });
  });

  it('depois de uma recusa envia normalmente e o registro recusado passa a apontar para a nota nova', async () => {
    const { service, prisma } = emissao(
      [homologada, recusada],
      of({ data: { documentId: 'doc-novo' } }),
    );
    const r = await service.emitirNota('o1', 'c1');
    expect(r.status).toBe('PROCESSING');
    expect(prisma.fiscalDocument.create).not.toHaveBeenCalled();
    const chamada = prisma.fiscalDocument.update.mock.calls[0][0];
    expect(chamada.where.id).toBe('loc-rec');
    expect(chamada.data).toMatchObject({
      status: 'PROCESSING',
      uuid: 'doc-novo',
      errorMessage: null,
      environment: 'producao',
    });
  });

  it('falha ao emitir a oficial não marca a de homologação como recusada', async () => {
    const erro: any = new Error('400');
    erro.response = { data: { message: 'IE do destinatário inválida' } };
    const { service, prisma } = emissao(
      [homologada],
      throwError(() => erro),
    );
    await expect(service.emitirNota('o1', 'c1')).rejects.toBeDefined();
    expect(prisma.fiscalDocument.update).not.toHaveBeenCalled();
    expect(prisma.fiscalDocument.create.mock.calls[0][0].data).toMatchObject({
      status: 'REJECTED',
      errorMessage: 'IE do destinatário inválida',
    });
  });
});

describe('webhook da nota oficial', () => {
  it('atualiza a oficial pelo documentId, não a de homologação', async () => {
    const processando = { ...oficial, status: 'PROCESSING' };
    const prisma: any = {
      fiscalDocument: {
        findMany: jest.fn().mockResolvedValue([homologada, processando]),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const service = new FiscalService(
      prisma,
      {} as any,
      { get: () => undefined } as any,
      {} as any,
      {} as any,
    );
    const r = await service.handleWebhook({
      event: 'NFeAuthorized',
      data: {
        ExternalId: 'o1',
        DocumentId: 'doc-ofi',
        Environment: 'producao',
        AccessKey: '1'.repeat(44),
        Number: 10,
        Series: 1,
      },
    });
    expect(r.status).toBe('SUCCESS');
    expect(prisma.fiscalDocument.update.mock.calls[0][0].where.id).toBe(
      'loc-ofi',
    );
  });
});
