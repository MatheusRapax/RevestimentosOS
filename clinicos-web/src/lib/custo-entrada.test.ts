import { test } from 'node:test';
import assert from 'node:assert/strict';
import { custoParaOServidor, unidadeDoXml } from './custo-entrada.ts';

const COB = 213.84 / 72; // 2,97 m²/cx (nota real de porcelanato 100x100)

test('nota em M2: o custo do m² vai como está (antes ia o da caixa e o servidor multiplicava de novo)', () => {
    assert.equal(custoParaOServidor(39.9, 'M2', COB), 39.9);
});

test('custo informado por caixa vira custo do m²', () => {
    assert.equal(Math.round(custoParaOServidor(118.5, 'CX', COB)! * 100) / 100, 39.9);
});

test('produto sem m²/caixa: custo segue como informado', () => {
    assert.equal(custoParaOServidor(12.5, 'CX', null), 12.5);
    assert.equal(custoParaOServidor(12.5, 'UN', 0), 12.5);
    assert.equal(custoParaOServidor(undefined, 'M2', COB), undefined);
});

test('unidade do XML', () => {
    assert.equal(unidadeDoXml('M2'), 'M2');
    assert.equal(unidadeDoXml('m²'), 'M2');
    assert.equal(unidadeDoXml('PC'), 'UN');
    assert.equal(unidadeDoXml('CX'), 'CX');
    assert.equal(unidadeDoXml(undefined), 'CX');
});
