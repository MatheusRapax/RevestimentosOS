import { ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DefinirCodigoDto } from './dto/definir-codigo.dto';
import { ProfessionalsService } from './professionals.service';

describe('código do usuário na loja (vendedor na NF-e)', () => {
  function build(opts: { atual?: any; outro?: any } = {}) {
    const prisma: any = {
      clinicUser: {
        findFirst: jest
          .fn()
          .mockResolvedValueOnce(
            opts.atual === undefined ? { id: 'cu1', codigo: null } : opts.atual,
          )
          .mockResolvedValueOnce(opts.outro ?? null),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
    return {
      service: new ProfessionalsService(prisma, audit),
      prisma,
      audit,
    };
  }

  it('grava o código e registra na auditoria', async () => {
    const { service, prisma, audit } = build();
    const r = await service.definirCodigo('c1', 'u1', '12', 'admin');
    expect(r).toEqual({ id: 'u1', codigo: '12' });
    expect(prisma.clinicUser.update).toHaveBeenCalledWith({
      where: { id: 'cu1' },
      data: { codigo: '12' },
    });
    expect(audit.log.mock.calls[0][0].message).toMatch(/\(vazio\) → 12/);
  });

  it('código repetido na loja: 409 com o nome de quem já usa', async () => {
    const { service, prisma } = build({
      outro: { user: { name: 'Ana', email: 'ana@loja.com' } },
    });
    const erro = await service
      .definirCodigo('c1', 'u1', '12', 'admin')
      .catch((e) => e);
    expect(erro).toBeInstanceOf(ConflictException);
    expect(erro.message).toBe('O código 12 já é de Ana nesta loja.');
    expect(prisma.clinicUser.update).not.toHaveBeenCalled();
  });

  it('vazio apaga o código', async () => {
    const { service, prisma } = build({ atual: { id: 'cu1', codigo: '12' } });
    await service.definirCodigo('c1', 'u1', '', 'admin');
    expect(prisma.clinicUser.update.mock.calls[0][0].data).toEqual({
      codigo: null,
    });
  });

  it('usuário de outra loja: não encontrado', async () => {
    const { service } = build({ atual: null });
    await expect(
      service.definirCodigo('c1', 'u9', '12', 'admin'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('validação: letras e números, até 10, em maiúsculas', async () => {
    const dto = (codigo: unknown) =>
      plainToInstance(DefinirCodigoDto, { codigo });
    const erros = async (codigo: unknown) =>
      (await validate(dto(codigo))).map((e) => e.property);
    expect(dto(' v12 ').codigo).toBe('V12');
    expect(await erros('12')).toEqual([]);
    expect(await erros('')).toEqual([]);
    expect(await erros('12 3')).toEqual(['codigo']);
    expect(await erros('12-3')).toEqual(['codigo']);
    expect(await erros('12345678901')).toEqual(['codigo']);
  });
});
