// Rodar: npm test (node --test, com remoção de tipos do Node 22.18+/24)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { camposDoErroFiscal, camposParaDestacar, faltasDoCliente } from './cliente-campos.ts';

test('erros do ERP na revisão fiscal apontam para o campo certo do cadastro', () => {
    assert.deepEqual(camposDoErroFiscal('cliente.document'), ['document']);
    assert.deepEqual(camposDoErroFiscal('cliente.state'), ['state']);
    assert.deepEqual(camposDoErroFiscal('cliente.city'), ['city']);
    assert.deepEqual(camposDoErroFiscal('cliente.municipioIbge'), ['municipioIbge']);
    assert.deepEqual(camposDoErroFiscal('cliente.indicadorIe'), ['indicadorIe', 'stateRegistration']);
});

test('erros do serviço fiscal (destinatário) também destacam o campo', () => {
    assert.deepEqual(camposDoErroFiscal('destinatario.cnpjCpf'), ['document']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.cep'), ['zipCode']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.numero'), ['addressNumber']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.bairro'), ['neighborhood']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.logradouro'), ['address']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.municipio'), ['city']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.codigoMunicipio'), ['municipioIbge']);
    assert.deepEqual(camposDoErroFiscal('destinatario.endereco.uf'), ['state']);
    assert.deepEqual(camposDoErroFiscal('destinatario.inscricaoEstadual'), ['stateRegistration']);
});

test('erros que não são do cliente não destacam nada', () => {
    assert.deepEqual(camposDoErroFiscal('emitente.uf'), []);
    assert.deepEqual(camposDoErroFiscal('item.ncm'), []);
    assert.deepEqual(camposDoErroFiscal('cliente'), []);
});

test('destaque sem repetição, na ordem do formulário (o primeiro recebe o foco)', () => {
    const r = camposParaDestacar([
        { campo: 'cliente.municipioIbge' },
        { campo: 'cliente.state' },
        { campo: 'item.ncm' },
        { campo: 'cliente.document' },
        { campo: 'cliente.municipioIbge' },
    ]);
    assert.deepEqual(r, ['document', 'state', 'municipioIbge']);
});

test('faltas do cliente: mesma regra do servidor para aprovar orçamento', () => {
    assert.deepEqual(faltasDoCliente({}), ['document', 'zipCode', 'address', 'addressNumber', 'neighborhood', 'city', 'state']);
    const ok = { document: '123.456.789-09', zipCode: '65000-000', address: 'Rua A', addressNumber: 'S/N', neighborhood: 'Centro', city: 'São Luís', state: 'ma' };
    assert.deepEqual(faltasDoCliente(ok), []);
    assert.deepEqual(faltasDoCliente({ ...ok, addressNumber: '', address: 'Rua A, 45' }), []);
    assert.deepEqual(faltasDoCliente({ ...ok, state: 'XX', document: '1' }), ['document', 'state']);
});
