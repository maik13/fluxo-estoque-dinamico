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
  pagador: string | null;
  descricao: string | null;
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

const cnpjValido = (valor: string) => {
  if (!/^\d{14}$/.test(valor) || /^(\d)\1{13}$/.test(valor)) return false;
  const calcularDigito = (base: string) => {
    const pesos = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = base.split('').reduce((total, digito, indice) => total + Number(digito) * pesos[indice], 0);
    const resto = soma % 11;
    return String(resto < 2 ? 0 : 11 - resto);
  };
  return calcularDigito(valor.slice(0, 12)) === valor[12] && calcularDigito(valor.slice(0, 13)) === valor[13];
};

const extrairCnpj = (linhas: string[]) => {
  for (const linha of linhas) {
    const candidatas = linha.match(/\b(?:\d[.\s/-]?){13}\d\b/g) ?? [];
    for (const candidata of candidatas) {
      const cnpj = candidata.replace(/\D/g, '');
      if (cnpjValido(cnpj)) return cnpj;
    }
  }
  return null;
};

const linhasDoTexto = (texto: string) => texto
  .split(/\r?\n/)
  .map(normalizarEspacos)
  .filter(Boolean);

const procurarDepoisDoRotulo = (linhas: string[], rotulo: RegExp, padrao: RegExp) => {
  for (let indice = 0; indice < linhas.length; indice += 1) {
    const linha = linhas[indice];
    const inicio = linha.match(rotulo);
    if (!inicio) continue;
    const trecho = linha.slice((inicio.index ?? 0) + inicio[0].length);
    const naMesmaLinha = trecho.match(padrao)?.[0];
    if (naMesmaLinha) return naMesmaLinha;
    for (let proxima = indice + 1; proxima < Math.min(linhas.length, indice + 4); proxima += 1) {
      const encontrada = linhas[proxima].match(padrao)?.[0];
      if (encontrada) return encontrada;
    }
  }
  return null;
};

const textoAposRotulo = (linhas: string[], rotulo: RegExp, limite = 3) => {
  for (let indice = 0; indice < linhas.length; indice += 1) {
    const linha = linhas[indice];
    const inicio = linha.match(rotulo);
    if (!inicio) continue;
    const resto = normalizarEspacos(linha.slice((inicio.index ?? 0) + inicio[0].length));
    if (resto) return resto;
    return linhas.slice(indice + 1, indice + 1 + limite).join(' ');
  }
  return null;
};

const eRotuloTecnico = (texto: string) => /^(?:carteira|cpf\/?cnpj|cnpj\/?cpf|pagador|benefici[aá]rio|cedente|ag[eê]ncia|c[oó]digo|esp[eé]cie|quantidade|valor|vencimento|data\s+do\s+documento|n[º°oúu]mero\s+do\s+documento)\b\s*:?$/i.test(texto.trim());

const limparEntidade = (valor: string | null) => {
  if (!valor) return null;
  const limpo = valor
    .replace(/^(?:cpf\/?cnpj|ag[eê]ncia\s*\/?\s*c[oó]digo).*$/i, '')
    .replace(/^(?:nome\s+(?:do|da)\s+)?(?:pagador|sacado)\s*[:\-]?\s*/i, '')
    .replace(/\s+(?:cpf\/?cnpj|data\s+do\s+documento|pagador|vencimento|nosso\s+n[úu]mero)\b.*$/i, '')
    .replace(/\s+\d{2}\.\d{3}\.\d{3}[/-]\d{4}[/-]\d{2}\b.*$/, '')
    .replace(/\bnfse\s*:?\b/gi, '')
    .replace(/\b\d[\d./-]*\b/g, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/[–—-]\s*$/, '')
    .trim();
  const palavras = limpo.match(/[a-zà-ÿ]{2,}/gi) ?? [];
  const letrasIsoladas = limpo.match(/\b[a-zà-ÿ]{1,2}\b/gi) ?? [];
  const sequenciaFragmentada = /(?:\b[a-zà-ÿ]{1,2}\b\s*){4,}/i.test(limpo);
  const repeticao = /([a-zà-ÿ])\1{3,}/i.test(limpo);
  const textoConfiavel = palavras.join('').length >= 5
    && !sequenciaFragmentada
    && !repeticao
    && letrasIsoladas.length <= palavras.length + 2
    && !eRotuloTecnico(limpo);
  return textoConfiavel ? limpo.slice(0, 300) : null;
};

const extrairFornecedor = (linhas: string[]) => {
  for (let indice = 0; indice < linhas.length; indice += 1) {
    const linha = linhas[indice];
    if (!/\bbenefici[aá]rio\b|\bcedente\b/i.test(linha) || /c[oó]digo\s+benefici[aá]rio|responsabilidade\s+do\s+benefici[aá]rio/i.test(linha)) continue;
    const naMesmaLinha = limparEntidade(textoAposRotulo([linha], /(?:benefici[aá]rio|cedente)\s*[:\-]?/i));
    if (naMesmaLinha) return naMesmaLinha;
    for (let proxima = indice + 1; proxima < Math.min(linhas.length, indice + 9); proxima += 1) {
      if (/\bpagador\b|(?:data\s+de\s+)?vencimento/i.test(linhas[proxima])) break;
      const candidato = limparEntidade(linhas[proxima]);
      if (candidato) return candidato;
    }
  }
  return null;
};

const extrairPagador = (linhas: string[]) => {
  for (let indice = 0; indice < linhas.length; indice += 1) {
    const linha = linhas[indice];
    if (!/\bpagador\b/i.test(linha) || /recibo\s+(?:do|de)\s+pagador/i.test(linha)) continue;
    const naMesmaLinha = limparEntidade(textoAposRotulo([linha], /\bpagador\b\s*[:\-]?/i));
    if (naMesmaLinha) return naMesmaLinha;
    for (let proxima = indice + 1; proxima < Math.min(linhas.length, indice + 9); proxima += 1) {
      const valor = limparEntidade(linhas[proxima]);
      if (valor) return valor;
    }
  }
  return null;
};

const entidadeProximaAoDocumento = (linhas: string[], documento: string | null) => {
  if (!documento) return null;
  const indice = linhas.findIndex((linha) => linha.replace(/\D/g, '').includes(documento));
  if (indice < 0) return null;
  for (const linha of [linhas[indice], linhas[indice - 1], linhas[indice + 1]]) {
    const entidade = limparEntidade(linha ?? null);
    if (entidade && !/^(?:data|ag[eê]ncia|c[oó]digo|esp[eé]cie|quantidade|valor)/i.test(entidade)) return entidade;
  }
  return null;
};

const extrairLinhaDigitavel = (texto: string) => {
  const candidatas = [
    ...(texto.match(/\d{5}[.\s]?\d{5}\s+\d{5}[.\s]?\d{6}\s+\d{5}[.\s]?\d{6}\s+\d\s+\d{14}/g) ?? []),
    ...(texto.match(/(?:\d[ .-]?){47,95}/g) ?? []),
  ];

  for (const candidata of candidatas) {
    try {
      return lerLinhaDigitavel(candidata);
    } catch {
      // Uma sequência numérica longa pode ser CNPJ, código interno ou OCR ruim.
    }
  }
  return null;
};

const extrairNumeroDocumento = (linhas: string[]) => {
  const padraoNumero = /\b(?:[a-z]{2,}(?:[\s-]*\d[\da-z/-]*)+|\d{2,}(?:[.-]\d{2,}){2,}(?:-\d)?|\d{3,12})\b(?:\s+NFSe\s*:\s*\d+)?/i;
  for (let indice = 0; indice < linhas.length; indice += 1) {
    if (!/\bn[º°o]\s*do\s+documento\b|\bn[úu]mero\s+do\s+documento\b/i.test(linhas[indice])) continue;
    const naMesmaLinha = textoAposRotulo([linhas[indice]], /(?:n[º°o]\s*do\s+documento|n[úu]mero\s+do\s+documento)\s*[:\-]?/i);
    if (naMesmaLinha && /\d/.test(naMesmaLinha)) {
      const numero = naMesmaLinha.match(padraoNumero)?.[0];
      if (numero) return numero;
    }
    const proxima = linhas[indice + 1] ?? '';
    const semDatas = proxima.replace(/^\d{1,2}[/-]\d{1,2}[/-]\d{4}\s+/, '').replace(/\s+\d{1,2}[/-]\d{1,2}[/-]\d{4}$/, '');
    const numero = semDatas.match(padraoNumero)?.[0];
    if (numero) return numero;
  }
  return null;
};

const extrairEntidadePorRotulo = (linhas: string[], rotulo: RegExp) => {
  for (let indice = 0; indice < linhas.length; indice += 1) {
    if (!rotulo.test(linhas[indice])) continue;
    const naMesmaLinha = limparEntidade(textoAposRotulo([linhas[indice]], rotulo));
    if (naMesmaLinha) return naMesmaLinha;
    for (let proxima = indice + 1; proxima < Math.min(linhas.length, indice + 4); proxima += 1) {
      const entidade = limparEntidade(linhas[proxima]);
      if (entidade) return entidade;
    }
  }
  return null;
};

// Nas guias do FGTS Digital o OCR pode separar "Nome/Razão Social do
// Empregador" em várias linhas ou perder parte desse rótulo. A razão social,
// porém, normalmente preserva o sufixo jurídico; ele é um segundo sinal que
// evita deixar a empresa pagadora vazia sem inventar um nome.
const extrairEmpresaPorSufixoJuridico = (linhas: string[]) => {
  const sufixo = /\b(?:ltda\.?|limitada|s\.?\s*a\.?|s\/a|eireli|mei|me)\b/i;
  for (const linha of linhas) {
    if (!sufixo.test(linha)) continue;
    const semRotulo = linha
      .replace(/.*?(?:nome\s*\/?\s*raz[aã]o\s+social(?:\s+do)?|raz[aã]o\s+social(?:\s+do)?|nome\s+do|dados\s+do)\s*/i, '')
      .replace(/^(?:empregador|empresa)\s*[:\-]?\s*/i, '');
    const entidade = limparEntidade(semRotulo);
    if (entidade && sufixo.test(entidade)) return entidade;
  }
  return null;
};

const extrairCompetencia = (linhas: string[], texto: string) => {
  const rotulo = /(?:compet[eê]ncia|per[ií]odo\s+de\s+apura[cç][aã]o)/i;
  const porLinha = procurarDepoisDoRotulo(linhas, rotulo, /(?:[a-zç]+\/?\d{4}|\d{1,2}\/\d{4})/i);
  return porLinha ?? texto.match(/(?:compet[eê]ncia|per[ií]odo\s+de\s+apura[cç][aã]o)\s*[:\-]?\s*([a-zç]+\/?\d{4}|\d{1,2}\/\d{4})/i)?.[1] ?? null;
};

const escolherVencimento = (vencimentoTexto: string | null, linhaDigitavel: LinhaDigitavelLida | null) => {
  const vencimentoLido = dataBr(vencimentoTexto ?? undefined);
  const dataDoCicloAtual = linhaDigitavel?.datas.find((data) => data >= '2025-02-22') ?? null;
  // Se o OCR reconheceu o mês/ano corretos, mas trocou só o dia, a data
  // verificada pela linha digitável é mais confiável do que um único dígito OCR.
  if (vencimentoLido && dataDoCicloAtual && vencimentoLido.slice(0, 7) === dataDoCicloAtual.slice(0, 7) && vencimentoLido !== dataDoCicloAtual) {
    return dataDoCicloAtual;
  }
  return vencimentoLido;
};

/** Extrai somente dados explicitamente presentes no texto já obtido do PDF/OCR. */
export const parseBoletoTexto = (textoOriginal: string): BoletoExtraido => {
  const linhas = linhasDoTexto(textoOriginal);
  const texto = normalizarEspacos(textoOriginal);
  const linha_digitavel = extrairLinhaDigitavel(textoOriginal);
  const guiaFgts = /\bGFD\b|guia\s+do\s+fgts\s+digital|\bfgts\s+digital\b/i.test(texto);
  const darf = /documento\s+de\s+arrecada[cç][aã]o\s+de\s+receitas\s+federais|\bdarf\b|receita\s+federal/i.test(texto);
  const fornecedorEncontrado = extrairFornecedor(linhas);
  const rotuloFornecedorIndice = linhas.findIndex((linha) => /\bbenefici[aá]rio\b|\bcedente\b/i.test(linha) && !/c[oó]digo\s+benefici[aá]rio|responsabilidade\s+do\s+benefici[aá]rio/i.test(linha));
  const fornecedorIndice = fornecedorEncontrado ? linhas.findIndex((linha) => linha.toLocaleLowerCase('pt-BR').includes(fornecedorEncontrado.toLocaleLowerCase('pt-BR'))) : -1;
  const contextoFornecedor = fornecedorIndice >= 0 ? linhas.slice(fornecedorIndice, fornecedorIndice + 3).join(' ') : texto;
  const contextoDoBeneficiario = rotuloFornecedorIndice >= 0 ? linhas.slice(rotuloFornecedorIndice, rotuloFornecedorIndice + 4).join(' ') : contextoFornecedor;
  const documento = contextoDoBeneficiario.match(/\b\d{2}\.\d{3}\.\d{3}[/-]\d{4}[/-]\d{2}\b/)?.[0]?.replace(/\D/g, '')
    || contextoFornecedor.match(/(?:CNPJ|CPF)\s*[:\-]?\s*([\d./-]{11,18})/i)?.[1]?.replace(/\D/g, '')
    || texto.match(/(?:CPF\s*\/?\s*CNPJ|CNPJ)(?:\s+(?:do|da)\s+(?:empregador|empresa))?\s*[:\-]?\s*([\d./-]{11,18})/i)?.[1]?.replace(/\D/g, '')
    || ((guiaFgts || darf) ? extrairCnpj(linhas) : null)
    || null;
  const fornecedor = guiaFgts ? 'FGTS Digital' : darf ? 'Receita Federal do Brasil' : fornecedorEncontrado ?? entidadeProximaAoDocumento(linhas, documento);
  const banco = texto.match(/\b(banco\s+(?:do\s+)?[a-zà-ÿ ]{2,80})\b/i)?.[1]?.trim() || null;
  const valorTexto = procurarDepoisDoRotulo(linhas, /(?:\(=\)\s*)?valor\s+(?:total\s+)?do\s+documento|total\s+a\s+pagar|valor\s+a\s+recolher|total\s+da\s+guia/i, /R?\$?\s*[\d.]+,\d{2}/);
  const vencimentoTexto = procurarDepoisDoRotulo(linhas, /(?:data\s+de\s+)?vencimento|pagar\s+este\s+documento\s+at[eé]|pagar\s+at[eé]/i, /\d{1,2}[/-]\d{1,2}[/-]\d{4}/);
  const emissaoTexto = procurarDepoisDoRotulo(linhas, /(?:emiss[aã]o|data\s+do\s+documento)/i, /\d{1,2}[/-]\d{1,2}[/-]\d{4}/);
  const numero_documento = extrairNumeroDocumento(linhas);
  const nosso_numero = textoAposRotulo(linhas, /nosso\s+n[úu]mero\s*[:\-]?/i)?.slice(0, 80) || null;
  const valor = moedaBr(valorTexto ?? undefined) ?? linha_digitavel?.valor ?? null;
  const vencimento = escolherVencimento(vencimentoTexto, linha_digitavel);
  const pagadorEspecial = extrairEntidadePorRotulo(linhas, /(?:nome\s*\/?\s*raz[aã]o\s+social\s*(?:do\s+)?empregador|raz[aã]o\s+social|nome\s+do\s+pagador)/i);
  const empresaPorSufixo = guiaFgts ? extrairEmpresaPorSufixoJuridico(linhas) : null;
  const pagador = guiaFgts
    ? pagadorEspecial ?? empresaPorSufixo ?? extrairPagador(linhas) ?? entidadeProximaAoDocumento(linhas, documento)
    : extrairPagador(linhas) ?? pagadorEspecial ?? (darf ? entidadeProximaAoDocumento(linhas, documento) : null);
  const competencia = extrairCompetencia(linhas, texto);
  const descricao = guiaFgts ? `Guia do FGTS Digital${competencia ? ` · ${competencia}` : ''}`
    : darf ? `DARF DCTFWeb${competencia ? ` · ${competencia}` : ''}`
      : null;

  const camposNaoIdentificados = [
    !fornecedor && 'beneficiário', !documento && 'CNPJ/CPF', !banco && 'banco emissor', !valor && 'valor',
    !vencimento && 'vencimento', !linha_digitavel && 'linha digitável', !numero_documento && 'número do documento', !pagador && 'pagador',
  ].filter(Boolean) as string[];

  return {
    fornecedor, documento, banco, valor, vencimento, emissao: dataBr(emissaoTexto ?? undefined), linha_digitavel,
    numero_documento, nosso_numero, pagador, descricao, camposNaoIdentificados,
  };
};
