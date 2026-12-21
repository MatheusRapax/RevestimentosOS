import { BadRequestException } from '@nestjs/common';
import { exigirClienteCompleto, faltasDoCliente } from './cliente-completo';

const completo = {
  id: 'c1',
  name: 'Maria',
  document: '123.456.789-09',
  zipCode: '65000-000',
  address: 'Rua das Flores',
  addressNumber: '10',
  neighborhood: 'Centro',
  city: 'São Luís',
  state: 'ma',
};

describe('cliente completo para aprovar orçamento', () => {
  it('cadastro completo não tem faltas (UF em minúscula vale)', () => {
    expect(faltasDoCliente(completo)).toEqual([]);
  });

  it('cliente rápido (só nome e telefone) lista tudo o que falta, na ordem do formulário', () => {
    expect(faltasDoCliente({ name: 'João' }).map((f) => f.campo)).toEqual([
      'document',
      'zipCode',
      'address',
      'addressNumber',
      'neighborhood',
      'city',
      'state',
    ]);
  });

  it('número aceita S/N e o formato antigo "Rua, 123" no endereço', () => {
    expect(faltasDoCliente({ ...completo, addressNumber: 'S/N' })).toEqual([]);
    expect(
      faltasDoCliente({ ...completo, addressNumber: '', address: 'Rua A, 45' }),
    ).toEqual([]);
    expect(
      faltasDoCliente({ ...completo, addressNumber: '' }).map((f) => f.campo),
    ).toEqual(['addressNumber']);
  });

  it('documento, CEP e UF inválidos contam como faltando', () => {
    const f = faltasDoCliente({
      ...completo,
      document: '123',
      zipCode: '6500',
      state: 'XX',
    });
    expect(f.map((x) => x.campo)).toEqual(['document', 'zipCode', 'state']);
    expect(
      faltasDoCliente({ ...completo, document: '12.345.678/0001-90' }),
    ).toEqual([]);
  });

  it('exigirClienteCompleto recusa com code CLIENTE_INCOMPLETO, o cliente e as faltas', () => {
    expect(() => exigirClienteCompleto(completo, 'aprovar')).not.toThrow();
    try {
      exigirClienteCompleto({ id: 'c2', name: 'João' }, 'aprovar o orçamento');
      fail('deveria recusar');
    } catch (e) {
      expect(e).toBeInstanceOf(BadRequestException);
      const r = (e as BadRequestException).getResponse() as any;
      expect(r.code).toBe('CLIENTE_INCOMPLETO');
      expect(r.customerId).toBe('c2');
      expect(r.faltas).toHaveLength(7);
      expect(r.message).toContain('João');
      expect(r.message).toContain('CPF/CNPJ');
    }
  });
});
