import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RegraPisCofinsDto } from '../dto/regra-pis-cofins.dto';
import {
  fimDoDia,
  inicioDoDia,
  RegrasPisCofinsService,
  sobrepoe,
} from './regras-pis-cofins.service';
import { TaxCalculatorService } from '../../fiscal-rules/services/tax-calculator.service';

const SIMPLES = { regime: 1, cst: '01', aliquotaPis: 0.65, aliquotaCofins: 3 };

describe('regras de PIS/COFINS da loja: validação', () => {
  const erros = async (o: any) =>
    (await validate(plainToInstance(RegraPisCofinsDto, o))).map(
      (e) => e.property,
    );

  it('aceita a regra do Simples da loja (CST 01, 0,65% e 3,00%)', async () => {
    expect(await erros(SIMPLES)).toEqual([]);
    expect(
      await erros({
        ...SIMPLES,
        vigenciaInicio: '2026-11-01',
        observacao: 'contador',
      }),
    ).toEqual([]);
  });

  it('CST só dos que o serviço fiscal aceita (01, 02, 04–09, 49, 99)', async () => {
    for (const cst of [
      '01',
      '02',
      '04',
      '05',
      '06',
      '07',
      '08',
      '09',
      '49',
      '99',
    ])
      expect(await erros({ ...SIMPLES, cst })).toEqual([]);
    for (const cst of ['03', '50', '70', '1', ''])
      expect(await erros({ ...SIMPLES, cst })).toEqual(['cst']);
  });

  it('alíquotas entre 0 e 100; regime 1, 2 ou 3; datas AAAA-MM-DD', async () => {
    expect(await erros({ ...SIMPLES, aliquotaPis: -0.01 })).toEqual([
      'aliquotaPis',
    ]);
    expect(await erros({ ...SIMPLES, aliquotaCofins: 100.01 })).toEqual([
      'aliquotaCofins',
    ]);
    expect(
      await erros({ ...SIMPLES, aliquotaPis: 0, aliquotaCofins: 100 }),
    ).toEqual([]);
    expect(await erros({ ...SIMPLES, regime: 4 })).toEqual(['regime']);
    expect(await erros({ ...SIMPLES, vigenciaInicio: '01/11/2026' })).toEqual([
      'vigenciaInicio',
    ]);
  });

  it('vigência em dias inteiros no horário de Brasília', () => {
    expect(inicioDoDia('2026-11-26').toISOString()).toBe(
      '2026-11-26T03:00:00.000Z',
    );
    expect(fimDoDia('2026-11-26').toISOString()).toBe(
      '2026-11-27T02:59:59.999Z',
    );
    const d = (s: string) => new Date(s);
    expect(
      sobrepoe(
        { inicio: d('2026-01-01'), fim: null },
        { inicio: d('2026-06-01'), fim: d('2026-07-01') },
      ),
    ).toBe(true);
    expect(
      sobrepoe(
        { inicio: d('2026-01-01'), fim: d('2026-05-31') },
        { inicio: d('2026-06-01'), fim: null },
      ),
    ).toBe(false);
  });
});

describe('regras de PIS/COFINS da loja: cadastro', () => {
  function build(regras: any[] = []) {
    const prisma: any = {
      regraPisCofins: {
        findMany: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              regras.filter(
                (r) =>
                  (where.clinicId === undefined ||
                    r.clinicId === where.clinicId) &&
                  (where.regime === undefined || r.regime === where.regime) &&
                  (!where.NOT || r.id !== where.NOT.id),
              ),
            ),
          ),
        findFirst: jest
          .fn()
          .mockImplementation(({ where }) =>
            Promise.resolve(
              regras.find(
                (r) => r.id === where.id && r.clinicId === where.clinicId,
              ) ?? null,
            ),
          ),
        create: jest
          .fn()
          .mockImplementation(({ data }) =>
            Promise.resolve({ id: 'nova', ...data }),
          ),
        update: jest
          .fn()
          .mockImplementation(({ where, data }) =>
            Promise.resolve({ id: where.id, ...data }),
          ),
      },
    };
    return { service: new RegrasPisCofinsService(prisma), prisma };
  }
  const global = {
    id: 'g1',
    clinicId: null,
    regime: 1,
    cst: '08',
    aliquotaPis: 0,
    aliquotaCofins: 0,
    vigenciaInicio: new Date('2025-01-01'),
    vigenciaFim: null,
  };

  it('cria a regra da loja com os valores do contador (nada fixo)', async () => {
    const { service, prisma } = build([global]);
    await service.criar('c1', {
      ...SIMPLES,
      vigenciaInicio: '2026-11-01',
      observacao: ' notas do sistema antigo ',
    } as any);
    const data = prisma.regraPisCofins.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      clinicId: 'c1',
      regime: 1,
      cst: '01',
      aliquotaPis: 0.65,
      aliquotaCofins: 3,
      vigenciaFim: null,
      observacao: 'notas do sistema antigo',
    });
    expect(data.vigenciaInicio.toISOString()).toBe('2026-11-01T03:00:00.000Z');
  });

  it('não deixa duas regras da loja vigentes no mesmo período e regime', async () => {
    const atual = { ...global, id: 'l1', clinicId: 'c1', cst: '01' };
    const { service, prisma } = build([atual]);
    await expect(service.criar('c1', SIMPLES as any)).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(prisma.regraPisCofins.create).not.toHaveBeenCalled();
    // outro regime pode
    await service.criar('c1', { ...SIMPLES, regime: 3 } as any);
    // editar a própria regra não conflita com ela mesma
    await service.editar('c1', 'l1', {
      ...SIMPLES,
      vigenciaInicio: '2025-01-01',
    } as any);
    expect(prisma.regraPisCofins.update).toHaveBeenCalled();
  });

  it('regra do sistema ou de outra loja não pode ser editada nem encerrada aqui', async () => {
    const { service } = build([
      global,
      { ...global, id: 'x9', clinicId: 'outra' },
    ]);
    await expect(
      service.editar('c1', 'g1', SIMPLES as any),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.encerrar('c1', 'x9', {})).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('encerrar vigência: no dia informado (inclusive) ou agora; nunca antes do início', async () => {
    const regra = {
      ...global,
      id: 'l1',
      clinicId: 'c1',
      vigenciaInicio: new Date('2026-11-01T03:00:00Z'),
    };
    const { service, prisma } = build([regra]);
    await service.encerrar('c1', 'l1', { vigenciaFim: '2026-11-30' });
    expect(
      prisma.regraPisCofins.update.mock.calls[0][0].data.vigenciaFim.toISOString(),
    ).toBe('2026-12-01T02:59:59.999Z');
    await expect(
      service.encerrar('c1', 'l1', { vigenciaFim: '2026-10-01' }),
    ).rejects.toThrow(/antes do início/);
  });

  it('lista o que vale hoje por regime: a da loja vigente; sem ela, a do sistema', async () => {
    const loja = {
      ...global,
      id: 'l1',
      clinicId: 'c1',
      cst: '01',
      aliquotaPis: 0.65,
      aliquotaCofins: 3,
      vigenciaInicio: new Date('2026-01-01'),
    };
    const encerrada = {
      ...loja,
      id: 'l0',
      vigenciaInicio: new Date('2025-01-01'),
      vigenciaFim: new Date('2025-12-31'),
    };
    const normal = {
      ...global,
      id: 'g3',
      regime: 3,
      cst: '01',
      aliquotaPis: 1.65,
      aliquotaCofins: 7.6,
    };
    const { service } = build([global, normal, loja, encerrada]);
    const r = await service.listar('c1');
    expect(r.emVigor.find((e) => e.regime === 1)).toMatchObject({
      origem: 'loja',
      cst: '01',
      aliquotaPis: 0.65,
      aliquotaCofins: 3,
    });
    expect(r.emVigor.find((e) => e.regime === 3)).toMatchObject({
      origem: 'sistema',
      aliquotaPis: 1.65,
    });
    expect(r.emVigor.find((e) => e.regime === 2)).toMatchObject({
      origem: null,
    });
    expect(r.daLoja.find((x: any) => x.id === 'l0')?.vigente).toBe(false);
  });
});

describe('motor de impostos: a regra da loja vale sobre a do sistema', () => {
  it('Simples com a regra da loja: CST 01, PIS 0,65% e COFINS 3,00% sobre o valor do item', async () => {
    const agora = new Date();
    const prisma: any = {
      regraIcms: { findMany: jest.fn().mockResolvedValue([]) },
      regraIpi: { findFirst: jest.fn().mockResolvedValue(null) },
      regraPisCofins: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'g1',
            clinicId: null,
            regime: 1,
            cst: '08',
            aliquotaPis: 0,
            aliquotaCofins: 0,
            vigenciaInicio: new Date('2025-01-01'),
          },
          {
            id: 'l1',
            clinicId: 'c1',
            regime: 1,
            cst: '01',
            aliquotaPis: 0.65,
            aliquotaCofins: 3,
            vigenciaInicio: new Date(agora.getTime() - 1000),
          },
        ]),
      },
    };
    const t = await new TaxCalculatorService(prisma).calcular(
      {
        clinicId: 'c1',
        ufOrigem: 'MA',
        ufDestino: 'MA',
        regime: 1,
        consumidorFinal: false,
        contribuinte: true,
      },
      { ncm: '69072100', origin: 0, baseCalculo: 1000 },
    );
    expect(t.pis).toEqual({ cst: '01', aliquota: 0.65, vBC: 1000, vPIS: 6.5 });
    expect(t.cofins).toEqual({
      cst: '01',
      aliquota: 3,
      vBC: 1000,
      vCOFINS: 30,
    });
    expect(t.regrasAplicadas).toContain('l1');
  });
});
