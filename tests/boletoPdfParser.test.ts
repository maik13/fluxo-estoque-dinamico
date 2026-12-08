import { describe, expect, it } from 'vitest';
import { parseBoletoTexto } from '@/lib/boletoPdfParser';

describe('parseBoletoTexto', () => {
  it('lê os campos de um boleto do Banco do Brasil com layout em colunas', () => {
    const boleto = `BANCO DO BRASIL 001 - 9
Recibo do Pagador Recibo de Entrega
Texto de responsabilidade do Beneficiário
(-) Desconto
Local de Pagamento Vencimento
PAGAVEL EM QUALQUER AGENCIA BANCARIA ATE O VENCIMENTO 07/12/2026
Beneficiário CPF/CNPJ
ESCOPLAN - ESCRITORIO CONTABIL PLANALTO S/S 78.199.130/0001-92
Data do Documento N° do Documento Data de Processamento
26/11/2026 9002970 NFSe: 2969 26/11/2026
Nosso Número
1431388000064123
(=) Valor do Documento
1.811,77
Pagador
BAMBUSA ARQUITETURA LTDA - CNPJ: 48.041.996/0001-00
00190.00009 01431.388006 00064.123177 1 16530000181177`;

    expect(parseBoletoTexto(boleto)).toMatchObject({
      fornecedor: 'ESCOPLAN - ESCRITORIO CONTABIL PLANALTO S/S',
      documento: '78199130000192',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      valor: 1811.77,
      vencimento: '2026-12-07',
      numero_documento: '9002970 NFSe: 2969',
      nosso_numero: '1431388000064123',
      linha_digitavel: { linha: '00190000090143138800600064123177116530000181177' },
    });
  });

  it('mantém rótulos em linhas separadas ao processar boleto escaneado por OCR', () => {
    const boleto = `Beneficiário
FEDERAÇÃO DOS TRABALHADORES NAS IND. CONST. MÓB. ESTADO PR
CPF/CNPJ 76.703.347/0001-62
Vencimento
21/12/2026
Número do Documento
AUX202611
(=) Valor do Documento
187,00
Pagador
BAMBUSA ARQUITETURA LTDA - 3921
CPF/CNPJ: 48.041.996/0001-00
10499.76572 60000.100044 00013.997390 1 16670000018700`;

    expect(parseBoletoTexto(boleto)).toMatchObject({
      fornecedor: 'FEDERAÇÃO DOS TRABALHADORES NAS IND. CONST. MÓB. ESTADO PR',
      documento: '76703347000162',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      valor: 187,
      vencimento: '2026-12-21',
      numero_documento: 'AUX202611',
      linha_digitavel: { linha: '10499765726000010004400013997390116670000018700' },
    });
  });

  it('ignora rótulos técnicos do OCR e corrige apenas o dia divergente da linha digitável', () => {
    const boleto = `Beneficiário
Carteira
CPF/CNPJ:
FEDERAÇÃO DOS TRABALHADORES NAS IND. CONST. MÓB. ESTADO PR
76.703.347/0001-62
Vencimento
01/12/2026
Pagador CPF/CNPJ:
CPF/CNPJ:
BAMBUSA ARQUITETURA LTDA - 3921
10499.76572 60000.100044 00013.997390 1 16670000018700`;

    expect(parseBoletoTexto(boleto)).toMatchObject({
      fornecedor: 'FEDERAÇÃO DOS TRABALHADORES NAS IND. CONST. MÓB. ESTADO PR',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      vencimento: '2026-12-21',
    });
  });

  it('lê boleto fotografado com documento composto por texto e números', () => {
    const boleto = `SICOOB
Beneficiário
NEW SEG CLINICA DE SEGURANCA E MEDICINA DO TRABALH 25.297.829/0001-29
Vencimento 12/12/2026
Valor do Documento 179,90
Dados do Pagador
Nome do pagador BAMBUSA ARQUITETURA LTDA
Número do Documento PARCELA 12-12-10
75691.43402 01146.953300 02460.330109 5 1658000017990`;

    expect(parseBoletoTexto(boleto)).toMatchObject({
      fornecedor: 'NEW SEG CLINICA DE SEGURANCA E MEDICINA DO TRABALH',
      documento: '25297829000129',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      valor: 179.9,
      vencimento: '2026-12-12',
      numero_documento: 'PARCELA 12-12-10',
      linha_digitavel: { linha: '7569143402011469533000246033010951658000017990' },
    });
  });

  it('lê guia do FGTS Digital sem linha digitável bancária', () => {
    const guia = `GFD - Guia do FGTS Digital
CPF/CNPJ do Empregador 48.041.996/0001-00
Nome/Razão Social do Empregador BAMBUSA ARQUITETURA LTDA
Identificador 0126120877727964-0
Tag 48041996 11/2026 MENSAL
Competência 11/2026
Pagar este documento até 18/12/2026
Valor a Recolher 3.198,78`;

    expect(parseBoletoTexto(guia)).toMatchObject({
      fornecedor: 'FGTS Digital',
      documento: '48041996000100',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      descricao: 'Guia do FGTS Digital · 11/2026',
      valor: 3198.78,
      vencimento: '2026-12-18',
    });
  });

  it('mantém a empresa pagadora quando o OCR quebra o rótulo do empregador', () => {
    const guiaComRotuloQuebrado = `GFD - Guia do FGTS Digital
CPF CNPJ Empregador
48.041.996/0001-00
Nome Razão Social Empregador
BAMBUSA ARQUITETURA LTDA
Pagar até 18/12/2026
Valor a Recolher 3.198,78`;

    expect(parseBoletoTexto(guiaComRotuloQuebrado)).toMatchObject({
      fornecedor: 'FGTS Digital',
      documento: '48041996000100',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      valor: 3198.78,
      vencimento: '2026-12-18',
    });
  });

  it('lê DARF DCTFWeb com código de arrecadação', () => {
    const darf = `Documento de Arrecadação de Receitas Federais
CNPJ 48.041.996/0001-00
Razão Social BAMBUSA ARQUITETURA LTDA
Período de Apuração Novembro/2026
Data de Vencimento 18/12/2026
Número do Documento 07.16.26342.8757093-6
Valor Total do Documento 11.007,98
85820000110 0 07980385263 5 52071626342 0 87570936569 4`;

    expect(parseBoletoTexto(darf)).toMatchObject({
      fornecedor: 'Receita Federal do Brasil',
      documento: '48041996000100',
      pagador: 'BAMBUSA ARQUITETURA LTDA',
      descricao: 'DARF DCTFWeb · Novembro/2026',
      valor: 11007.98,
      vencimento: '2026-12-18',
      numero_documento: '07.16.26342.8757093-6',
      linha_digitavel: { linha: '858200001100079803852635520716263420875709365694' },
    });
  });
});
