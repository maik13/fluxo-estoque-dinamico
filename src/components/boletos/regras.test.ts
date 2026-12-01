import { describe, expect, it } from 'vitest';
import { diasEntre, gerarParcelas, lerLinhaDigitavel, modulo10 } from './regras';

const linhaArrecadacaoValida = () => {
  const codigoSemDv = `8360${'00000012345'}${'12345678901234567890123456789'}`;
  const geral = modulo10(codigoSemDv.slice(0, 3) + codigoSemDv.slice(4));
  const codigo = codigoSemDv.slice(0, 3) + geral + codigoSemDv.slice(4);
  return [0, 1, 2, 3].map((indice) => {
    const bloco = codigo.slice(indice * 11, indice * 11 + 11);
    return `${bloco}${modulo10(bloco)}`;
  }).join('');
};

describe('gestão de boletos', () => {
  it('divide centavos sem diferença', () => {
    const parcelas = gerarParcelas(100, 3, '2026-12-01', 30);
    expect(parcelas.map((parcela) => parcela.valor)).toEqual([33.34, 33.33, 33.33]);
    expect(parcelas[2].vencimento).toBe('2027-01-30');
  });

  it('rejeita vencimento impossível e quantidade superior aos centavos', () => {
    expect(() => gerarParcelas(100, 1, '2026-02-30', 30)).toThrow();
    expect(() => gerarParcelas(0.01, 2, '2026-12-01', 30)).toThrow();
  });

  it('calcula dias de calendário', () => expect(diasEntre('2026-12-03', '2026-12-01')).toBe(2));

  it('valida boleto bancário e mantém os dois ciclos possíveis do fator', () => {
    const linha = lerLinhaDigitavel('00190500954014481606906809350314337370000000100');
    expect(linha.tipo).toBe('bancario');
    expect(linha.valor).toBe(1);
    expect(linha.datas.length).toBe(2);
  });

  it('valida código de arrecadação de 48 dígitos', () => {
    const linha = lerLinhaDigitavel(linhaArrecadacaoValida());
    expect(linha.tipo).toBe('arrecadacao');
    expect(linha.valor).toBe(123.45);
  });

  it('rejeita linhas inválidas', () => {
    expect(() => lerLinhaDigitavel('1'.repeat(47))).toThrow();
    expect(() => lerLinhaDigitavel('8'.repeat(48))).toThrow();
  });
});
