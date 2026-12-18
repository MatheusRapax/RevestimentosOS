import { nomeDoPdfDoOrcamento } from './nome-do-pdf';

describe('nome do PDF do orçamento', () => {
  it('número e cliente, com versão sem acento para navegadores antigos', () => {
    expect(nomeDoPdfDoOrcamento(123, 'João da Silva Construções')).toEqual({
      nome: 'Orçamento 123 - João da Silva Construções.pdf',
      ascii: 'Orcamento 123 - Joao da Silva Construcoes.pdf',
    });
  });

  it('sem cliente, só o número; caracteres proibidos em nome de arquivo saem', () => {
    expect(nomeDoPdfDoOrcamento(7).nome).toBe('Orçamento 7.pdf');
    expect(nomeDoPdfDoOrcamento(7, 'A/B: "Obra" <1>').nome).toBe(
      'Orçamento 7 - A B Obra 1.pdf',
    );
  });

  it('nome muito longo é cortado sem perder a extensão', () => {
    const r = nomeDoPdfDoOrcamento(1, 'X'.repeat(300));
    expect(r.nome.endsWith('.pdf')).toBe(true);
    expect(r.nome.length).toBeLessThanOrEqual(124);
  });
});
