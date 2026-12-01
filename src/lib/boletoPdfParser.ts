import { lerLinhaDigitavel, type LinhaDigitavelLida } from '@/components/boletos/regras';

export type BoletoExtraido = {
  fornecedor: string | null;
  documento: string | null;
  banco: string | null;
  valor: number | null;
  vencimento: string | null;
  emissao: string | null;
  linha_digitavel: LinhaDigitavelLida | null;
  numero_documento: string | null;
  nosso_numero: string | null;
  camposNaoIdentificados: string[];
};

const normalizarEspacos = (texto: string) => texto.replace(/\s+/g, ' ').trim();

const dataBr = (texto: string | undefined) => {
  const match = texto?.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (!match) return null;
  const resultado = `${match[3]}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
  const instante = Date.parse(`${resultado}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === resultado ? resultado : null;
};

const moedaBr = (texto: string | undefined) => {
  if (!texto) return null;
  const limpo = texto.replace(/[^0-9,.-]/g, '').replace(/\./g, '').replace(',', '.');
  const valor = Number(limpo);
  return Number.isFinite(valor) && valor > 0 ? valor : null;
};

const depoisDoRotulo = (texto: string, rotulo: RegExp) => {
  const match = texto.match(rotulo);
  return match ? normalizarEspacos(match[1]).slice(0, 300) || null : null;
};

/**
 * Extrai somente dados explicitamente presentes no texto já obtido do PDF/OCR.
 * Não tenta adivinhar o beneficiário e não escolhe um dos ciclos do fator.
 */
export const parseBoletoTexto = (textoOriginal: string): BoletoExtraido => {
  const texto = normalizarEspacos(textoOriginal);
  const sequencias = texto.match(/(?:\d[ .-]?){47,95}/g) || [];
  let linhaDigitavel: LinhaDigitavelLida | null = null;
  for (const sequencia of sequencias) {
    try {
      linhaDigitavel = lerLinhaDigitavel(sequencia);
      break;
    } catch {
      // Uma sequência numérica longa pode ser CNPJ, código interno ou OCR ruim.
    }
  }

  const fornecedor = depoisDoRotulo(texto, /(?:benefici[aá]rio|cedente|sacado\s+benefici[aá]rio)\s*[:\-]?\s*([^|]{2,160})/i);
  const documento = texto.match(/(?:CNPJ|CPF)\s*[:\-]?\s*([\d./-]{11,18})/i)?.[1]?.replace(/\D/g, '') || null;
  const banco = depoisDoRotulo(texto, /(?:banco|institui[cç][aã]o)\s*[:\-]?\s*([^|]{2,100})/i);
  const valorTexto = texto.match(/(?:valor(?:\s+do\s+documento)?|total\s+a\s+pagar)\s*[:\-]?\s*(R?\$?\s*[\d.]+,\d{2})/i)?.[1];
  const vencimentoTexto = texto.match(/(?:vencimento|data\s+de\s+vencimento)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i)?.[1];
  const emissaoTexto = texto.match(/(?:emiss[aã]o|data\s+do\s+documento)\s*[:\-]?\s*(\d{1,2}[/-]\d{1,2}[/-]\d{4})/i)?.[1];
  const numeroDocumento = depoisDoRotulo(texto, /(?:n[úu]mero\s+do\s+documento|documento)\s*[:\-]?\s*([^|]{1,80})/i);
  const nossoNumero = depoisDoRotulo(texto, /nosso\s+n[úu]mero\s*[:\-]?\s*([^|]{1,80})/i);
  const valor = moedaBr(valorTexto) ?? linhaDigitavel?.valor ?? null;
  const vencimento = dataBr(vencimentoTexto);

  const camposNaoIdentificados = [
    !fornecedor && 'beneficiário', !documento && 'CNPJ/CPF', !banco && 'banco emissor', !valor && 'valor',
    !vencimento && 'vencimento', !linhaDigitavel && 'linha digitável', !numeroDocumento && 'número do documento',
  ].filter(Boolean) as string[];

  return {
    fornecedor, documento, banco, valor, vencimento, emissao: dataBr(emissaoTexto), linha_digitavel: linhaDigitavel,
    numero_documento: numeroDocumento, nosso_numero: nossoNumero, camposNaoIdentificados,
  };
};
