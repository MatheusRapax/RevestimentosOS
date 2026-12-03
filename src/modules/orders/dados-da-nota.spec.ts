import { NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DadosDaNotaDto } from './dto/dados-da-nota.dto';
import { OrdersService } from './orders.service';

const OBRA = {
  logradouro: ' AV. DOS HOLANDESES ',
  numero: '500',
  complemento: 'LOTE 3',
  bairro: 'CALHAU',
  municipio: 'SAO LUIS',
  codigoMunicipio: '2111300',
  uf: 'ma',
  cep: '65071-380',
};

function build(existe = true) {
  const prisma: any = {
    order: {
      findFirst: jest.fn().mockResolvedValue(existe ? { id: 'o1' } : null),
      update: jest.fn().mockImplementation(({ data }) => Promise.resolve(data)),
    },
  };
  const service = new OrdersService(prisma, {} as any, {} as any, {} as any);
  return { service, prisma };
}

describe('pedido: entrega e volumes da nota (A23)', () => {
  it('grava o endereço de entrega normalizado e o resumo em deliveryAddress', async () => {
    const { service, prisma } = build();
    await service.salvarDadosDaNota('c1', 'o1', {
      entregaEndereco: {
        ...OBRA,
        cnpjCpf: '529.982.247-25',
        nome: 'MARIA',
        ie: '',
      },
    } as any);
    const { where, data } = prisma.order.update.mock.calls[0][0];
    expect(where).toEqual({ id: 'o1' });
    expect(prisma.order.findFirst.mock.calls[0][0].where).toEqual({
      id: 'o1',
      clinicId: 'c1',
    });
    expect(data.entregaEndereco).toEqual({
      logradouro: 'AV. DOS HOLANDESES',
      numero: '500',
      complemento: 'LOTE 3',
      bairro: 'CALHAU',
      municipio: 'SAO LUIS',
      codigoMunicipio: '2111300',
      uf: 'MA',
      cep: '65071380',
      cnpjCpf: '52998224725',
      nome: 'MARIA',
    });
    expect(data.deliveryAddress).toBe(
      'AV. DOS HOLANDESES, 500 - LOTE 3 - CALHAU, SAO LUIS/MA - CEP 65071380',
    );
  });

  it('null apaga a entrega; volumes vazios viram null; campo ausente não muda', async () => {
    const { service, prisma } = build();
    await service.salvarDadosDaNota('c1', 'o1', {
      entregaEndereco: null,
      volumesQuantidade: 0,
      volumesEspecie: '  ',
      pesoBrutoKg: 12.5,
    } as any);
    const { data } = prisma.order.update.mock.calls[0][0];
    expect(data.entregaEndereco).toBe(Prisma.DbNull);
    expect(data.volumesQuantidade).toBeNull();
    expect(data.volumesEspecie).toBeNull();
    expect(data.pesoBrutoKg).toBe(12.5);
    expect(data).not.toHaveProperty('volumesMarca');
    expect(data).not.toHaveProperty('deliveryAddress');
  });

  it('pedido de outra loja: não encontrado, nada gravado', async () => {
    const { service, prisma } = build(false);
    await expect(
      service.salvarDadosDaNota('c1', 'o9', { volumesQuantidade: 1 } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.order.update).not.toHaveBeenCalled();
  });

  it('validação: endereço completo com IBGE, UF e CEP; números de volume e peso', async () => {
    const erros = async (o: any) => {
      const e = await validate(plainToInstance(DadosDaNotaDto, o));
      return e.flatMap((x) =>
        x.children?.length
          ? x.children.map((c) => `${x.property}.${c.property}`)
          : [x.property],
      );
    };
    expect(
      await erros({
        entregaEndereco: OBRA,
        volumesQuantidade: 3,
        pesoBrutoKg: 10.2,
      }),
    ).toEqual([]);
    expect(await erros({ entregaEndereco: null })).toEqual([]);
    expect(
      await erros({
        entregaEndereco: { ...OBRA, codigoMunicipio: '21113', cep: '650' },
      }),
    ).toEqual(['entregaEndereco.codigoMunicipio', 'entregaEndereco.cep']);
    expect(await erros({ volumesQuantidade: 1.5, pesoBrutoKg: -1 })).toEqual([
      'volumesQuantidade',
      'pesoBrutoKg',
    ]);
  });
});
