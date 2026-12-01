import { describe, expect, it } from 'vitest';
import { parseBoletoTexto } from './boletoPdfParser';

describe('parser de boleto', () => {
  it('extrai apenas campos rotulados e não inventa beneficiário', () => {
    const resultado = parseBoletoTexto('Banco: Banco Exemplo | Valor do documento: R$ 1.234,56 | Vencimento: 10/12/2026 | CNPJ: 12.345.678/0001-90');
    expect(resultado.banco).toBe('Banco Exemplo');
    expect(resultado.valor).toBe(1234.56);
    expect(resultado.vencimento).toBe('2026-12-10');
    expect(resultado.fornecedor).toBeNull();
    expect(resultado.camposNaoIdentificados).toContain('beneficiário');
  });
});
