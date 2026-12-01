export const hojeSP = () => new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
}).format(new Date());

export const diasEntre = (a: string, b: string) =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);

const dataCivilValida = (data: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) return false;
  const instante = Date.parse(`${data}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === data;
};

export function gerarParcelas(total: number, n: number, inicio: string, intervalo: number) {
  if (!Number.isFinite(total) || !Number.isInteger(n) || n < 1 || n > 120 ||
      !Number.isInteger(intervalo) || intervalo < 1 || !dataCivilValida(inicio)) {
    throw new Error('Parcelamento inválido');
  }

  const centavos = Math.round(total * 100);
  if (centavos < n) throw new Error('Valor ou data inválida');

  const inicioMs = Date.parse(`${inicio}T00:00:00Z`);
  const base = Math.floor(centavos / n);
  const resto = centavos % n;
  return Array.from({ length: n }, (_, indice) => ({
    valor: (base + (indice < resto ? 1 : 0)) / 100,
    vencimento: new Date(inicioMs + indice * intervalo * 86400000).toISOString().slice(0, 10),
    parcela: indice + 1,
    parcelas: n,
  }));
}

export const modulo10 = (digitos: string) => {
  let soma = 0;
  for (let indice = digitos.length - 1, peso = 2; indice >= 0; indice -= 1, peso = peso === 2 ? 1 : 2) {
    const produto = Number(digitos[indice]) * peso;
    soma += produto > 9 ? produto - 9 : produto;
  }
  return (10 - (soma % 10)) % 10;
};

const modulo11Banco = (digitos: string) => {
  let soma = 0;
  for (let indice = digitos.length - 1, peso = 2; indice >= 0; indice -= 1, peso = peso === 9 ? 2 : peso + 1) {
    soma += Number(digitos[indice]) * peso;
  }
  const resto = 11 - (soma % 11);
  return resto === 0 || resto === 10 || resto === 11 ? 1 : resto;
};

export const modulo11Arrecadacao = (digitos: string) => {
  let soma = 0;
  for (let indice = digitos.length - 1, peso = 2; indice >= 0; indice -= 1, peso = peso === 9 ? 2 : peso + 1) {
    soma += Number(digitos[indice]) * peso;
  }
  const resto = soma % 11;
  return resto === 0 || resto === 1 ? 0 : resto === 10 ? 1 : 11 - resto;
};

export type LinhaDigitavelLida = {
  linha: string;
  tipo: 'bancario' | 'arrecadacao';
  valor: number | null;
  /** Datas candidatas. Nunca escolha uma sem confirmação humana. */
  datas: string[];
};

const datasDoFator = (fator: number) => {
  if (fator === 0) return [];
  const cicloOriginal = new Date(Date.UTC(1997, 9, 7) + fator * 86400000).toISOString().slice(0, 10);
  // Em 22/02/2025 o fator reiniciou em 1000. Para fatores de quatro dígitos
  // existem dois ciclos possíveis, portanto ambos são apresentados.
  if (fator < 1000) return [cicloOriginal];
  const cicloAtual = new Date(Date.UTC(2025, 1, 22) + (fator - 1000) * 86400000)
    .toISOString().slice(0, 10);
  return [cicloOriginal, cicloAtual];
};

const lerLinhaBancaria = (linha: string): LinhaDigitavelLida => {
  const campos = [linha.slice(0, 10), linha.slice(10, 21), linha.slice(21, 32)];
  if (campos.some((campo) => modulo10(campo.slice(0, -1)) !== Number(campo.slice(-1)))) {
    throw new Error('Dígito verificador inválido');
  }

  const codigoBarras = linha.slice(0, 4) + linha[32] + linha.slice(33) +
    linha.slice(4, 9) + linha.slice(10, 20) + linha.slice(21, 31);
  if (modulo11Banco(codigoBarras.slice(0, 4) + codigoBarras.slice(5)) !== Number(codigoBarras[4])) {
    throw new Error('Dígito verificador geral inválido');
  }

  const valor = Number(linha.slice(37)) / 100;
  return { linha, tipo: 'bancario', valor: valor || null, datas: datasDoFator(Number(linha.slice(33, 37))) };
};

const lerLinhaArrecadacao = (linha: string): LinhaDigitavelLida => {
  if (linha[0] !== '8') throw new Error('Código de arrecadação deve iniciar com 8');
  const referencia = linha[2];
  if (!['6', '7', '8', '9'].includes(referencia)) throw new Error('Identificador de valor do código de arrecadação inválido');
  const validador = referencia === '6' || referencia === '7' ? modulo10 : modulo11Arrecadacao;
  for (let indice = 0; indice < 4; indice += 1) {
    const campo = linha.slice(indice * 12, indice * 12 + 12);
    if (validador(campo.slice(0, 11)) !== Number(campo[11])) throw new Error('Dígito verificador do segmento de arrecadação inválido');
  }

  const codigoBarras = [0, 1, 2, 3].map((indice) => linha.slice(indice * 12, indice * 12 + 11)).join('');
  if (validador(codigoBarras.slice(0, 3) + codigoBarras.slice(4)) !== Number(codigoBarras[3])) {
    throw new Error('Dígito verificador geral de arrecadação inválido');
  }
  return {
    linha, tipo: 'arrecadacao',
    valor: referencia === '6' || referencia === '7' ? Number(codigoBarras.slice(4, 15)) / 100 : null,
    datas: [],
  };
};

export function lerLinhaDigitavel(input: string): LinhaDigitavelLida {
  const linha = input.replace(/\D/g, '');
  if (linha.length === 47) return lerLinhaBancaria(linha);
  if (linha.length === 48) return lerLinhaArrecadacao(linha);
  throw new Error('Informe uma linha digitável de 47 dígitos ou um código de arrecadação de 48 dígitos.');
}

/** @deprecated Use lerLinhaDigitavel; mantido para compatibilidade do MVP. */
export const lerLinha47 = lerLinhaDigitavel;
