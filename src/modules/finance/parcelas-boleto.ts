import { BadRequestException } from '@nestjs/common';

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília. */
export function hojeIso(agora = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/**
 * Confere as parcelas de uma venda a prazo antes de gerar os boletos. As mesmas regras que a SEFAZ aplica às
 * duplicatas da NF-e (A23): soma igual ao total do pedido, vencimentos em ordem crescente e nenhum no passado.
 * Devolve as parcelas com a data normalizada (AAAA-MM-DD).
 */
export function conferirParcelas(
  parcelas: { dueDate: string; amountCents: number }[],
  totalCents: number,
  hoje: string,
): { dueDate: string; amountCents: number }[] {
  const lista = parcelas.map((p) => ({
    dueDate: String(p.dueDate).slice(0, 10),
    amountCents: p.amountCents,
  }));
  const fmt = (d: string) => d.split('-').reverse().join('/');
  for (let i = 0; i < lista.length; i++) {
    const p = lista[i];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.dueDate)) {
      throw new BadRequestException(`Parcela ${i + 1}: vencimento inválido.`);
    }
    if (!Number.isInteger(p.amountCents) || p.amountCents <= 0) {
      throw new BadRequestException(
        `Parcela ${i + 1}: o valor deve ser maior que zero.`,
      );
    }
    if (p.dueDate < hoje) {
      throw new BadRequestException(
        `Parcela ${i + 1}: o vencimento ${fmt(p.dueDate)} já passou.`,
      );
    }
    if (i > 0 && p.dueDate < lista[i - 1].dueDate) {
      throw new BadRequestException(
        'Os vencimentos das parcelas precisam estar em ordem (da primeira para a última).',
      );
    }
  }
  const soma = lista.reduce((s, p) => s + p.amountCents, 0);
  if (soma !== totalCents) {
    const reais = (c: number) => (c / 100).toFixed(2).replace('.', ',');
    throw new BadRequestException(
      `As parcelas somam R$ ${reais(soma)}, mas o pedido é de R$ ${reais(totalCents)}. Ajuste os valores.`,
    );
  }
  return lista;
}
