// Siglas: detecção, definição na 1ª ocorrência e Lista de Abreviaturas e Siglas.
import { capitalizarInicio, textoPlano, type BlocoAnalise } from './comum.mts';

export interface Sigla {
  sigla: string;
  /** Expansão encontrada ("Nome Completo (SIGLA)" ou "SIGLA (Nome)"), se houver. */
  definicao: string | null;
  primeiraOcorrencia: { blocoId?: string; indice: number; posicao: number };
  /** 1ª ocorrência sem definição. */
  semDefinicao: boolean;
  ocorrencias: number;
}
export interface OpcoesSiglas { ignorar?: readonly string[]; conhecidas?: Readonly<Record<string, string>> }

const IGNORAR = new Set(['II', 'III', 'IV', 'VI', 'VII', 'VIII', 'IX', 'XI', 'XII']);
/** Blocos cujo texto não é prosa: BibTeX, código, equações, arquivos. */
const BLOCOS_SEM_PROSA = /^(referencia|codigo|equacao|indice|arquivo|pasta|objeto-3d)$/;
/** Palavras comuns escritas em maiúsculas (títulos, avisos, campos BibTeX): nunca são siglas. */
const PALAVRAS_COMUNS = new Set([
  'ALTERAR', 'AINDA', 'ANY', 'AS', 'AUTOR', 'AUTHOR', 'ARTICLE', 'ARQUIVOS', 'BOOK', 'BUILD', 'CAPÍTULO', 'CHAVE',
  'CONFERIR', 'CRUZADAS', 'NOTA', 'TODO', 'OBS', 'FIXME', 'NOTE', 'AND', 'THE', 'FOR', 'NOT', 'COM', 'SEM', 'POR',
  'PARA', 'UMA', 'UNS', 'DOS', 'DAS', 'NAS', 'NOS', 'OU', 'EM', 'DE', 'DA', 'DO', 'NA', 'NO', 'UM', 'AO', 'SE', 'QUE',
  'TEXTO', 'TÍTULO', 'FIGURA', 'TABELA', 'QUADRO', 'SEÇÃO', 'RESUMO', 'ABSTRACT', 'ANEXO', 'APÊNDICE',
  'INTRODUÇÃO', 'CONCLUSÃO', 'CONSIDERAÇÕES', 'FINAIS', 'REFERÊNCIAS', 'METODOLOGIA', 'OBJETIVOS', 'RESULTADOS', 'DISCUSSÃO',
  'FUNDAMENTAÇÃO', 'TEÓRICA', 'DESENVOLVIMENTO', 'REVISÃO', 'LITERATURA', 'SUMÁRIO', 'AGRADECIMENTOS', 'GLOSSÁRIO',
  'APRESENTAÇÃO', 'CAPITULO', 'SECAO', 'SECTION', 'CHAPTER', 'FIGURE', 'TABLE', 'ATENÇÃO', 'ERRO', 'AVISO', 'EXEMPLO',
  'IMPORTANTE', 'SIM', 'NAO', 'NÃO', 'ETC', 'OK', 'MAS', 'COMO', 'QUANDO', 'ONDE', 'ESTE', 'ESTA', 'ESSE', 'ESSA',
]);
/** Siglas muito comuns em trabalhos acadêmicos: dão o significado quando o texto não define. */
export const SIGLAS_COMUNS: Readonly<Record<string, string>> = {
  ABNT: 'Associação Brasileira de Normas Técnicas', ACM: 'Association for Computing Machinery',
  AAAI: 'Association for the Advancement of Artificial Intelligence', API: 'Application Programming Interface',
  AWS: 'Amazon Web Services', CPU: 'Central Processing Unit', GPU: 'Graphics Processing Unit',
  RAM: 'Random Access Memory', PDF: 'Portable Document Format', HTML: 'HyperText Markup Language',
  CSS: 'Cascading Style Sheets', JSON: 'JavaScript Object Notation', XML: 'Extensible Markup Language',
  SQL: 'Structured Query Language', HTTP: 'HyperText Transfer Protocol', HTTPS: 'HyperText Transfer Protocol Secure',
  URL: 'Uniform Resource Locator', USB: 'Universal Serial Bus', IA: 'Inteligência Artificial',
  TCC: 'Trabalho de Conclusão de Curso', IBGE: 'Instituto Brasileiro de Geografia e Estatística',
  ONU: 'Organização das Nações Unidas', USP: 'Universidade de São Paulo', UNIP: 'Universidade Paulista',
  UNIFESP: 'Universidade Federal de São Paulo', ITA: 'Instituto Tecnológico de Aeronáutica',
  UNICAMP: 'Universidade Estadual de Campinas', FAPESP: 'Fundação de Amparo à Pesquisa do Estado de São Paulo',
  CAPES: 'Coordenação de Aperfeiçoamento de Pessoal de Nível Superior',
  CNPQ: 'Conselho Nacional de Desenvolvimento Científico e Tecnológico', DOI: 'Digital Object Identifier',
  IEEE: 'Institute of Electrical and Electronics Engineers', ISO: 'International Organization for Standardization',
  LED: 'Light Emitting Diode', GPS: 'Global Positioning System', CSV: 'Comma-Separated Values',
  UML: 'Unified Modeling Language', IoT: 'Internet of Things', SO: 'Sistema Operacional',
  ADC: 'Analog-to-Digital Converter', DAC: 'Digital-to-Analog Converter', AES: 'Advanced Encryption Standard',
  ASCII: 'American Standard Code for Information Interchange', BIOS: 'Basic Input/Output System',
  CAD: 'Computer-Aided Design', CNC: 'Computer Numerical Control', DNA: 'Deoxyribonucleic Acid',
  RNA: 'Ribonucleic Acid', DSP: 'Digital Signal Processing', EEG: 'Electroencephalography',
  ECG: 'Electrocardiography', FFT: 'Fast Fourier Transform', FIR: 'Finite Impulse Response',
  IIR: 'Infinite Impulse Response', FPGA: 'Field-Programmable Gate Array', GUI: 'Graphical User Interface',
  IDE: 'Integrated Development Environment', LAN: 'Local Area Network', WAN: 'Wide Area Network',
  LIDAR: 'Light Detection and Ranging', RADAR: 'Radio Detection and Ranging', LASER: 'Light Amplification by Stimulated Emission of Radiation',
  MIMO: 'Multiple-Input Multiple-Output', MEMS: 'Micro-Electro-Mechanical Systems', NASA: 'National Aeronautics and Space Administration',
  OFDM: 'Orthogonal Frequency-Division Multiplexing', PID: 'Proporcional-Integral-Derivativo', PLC: 'Programmable Logic Controller',
  PWM: 'Pulse-Width Modulation', RFID: 'Radio-Frequency Identification', ROM: 'Read-Only Memory', SSD: 'Solid-State Drive',
  TCP: 'Transmission Control Protocol', UDP: 'User Datagram Protocol', UHF: 'Ultra High Frequency', VHF: 'Very High Frequency',
  SNR: 'Signal-to-Noise Ratio', SAR: 'Synthetic Aperture Radar', MSE: 'Mean Squared Error', RMSE: 'Root Mean Squared Error',
  MAE: 'Mean Absolute Error', SVM: 'Support Vector Machine', LSTM: 'Long Short-Term Memory', GAN: 'Generative Adversarial Network',
  NLP: 'Natural Language Processing', CFD: 'Computational Fluid Dynamics', FEM: 'Finite Element Method',
  IMU: 'Inertial Measurement Unit', GNSS: 'Global Navigation Satellite System', RTK: 'Real-Time Kinematic',
  UAV: 'Unmanned Aerial Vehicle', VANT: 'Veículo Aéreo Não Tripulado', ASIC: 'Application-Specific Integrated Circuit',
  SSH: 'Secure Shell', FTP: 'File Transfer Protocol', DNS: 'Domain Name System', VPN: 'Virtual Private Network',
  REST: 'Representational State Transfer', CRUD: 'Create, Read, Update, Delete', ORM: 'Object-Relational Mapping',
  MVC: 'Model-View-Controller', TDD: 'Test-Driven Development', CI: 'Continuous Integration',
  OMS: 'Organização Mundial da Saúde', UFRJ: 'Universidade Federal do Rio de Janeiro', UFMG: 'Universidade Federal de Minas Gerais',
  UNESP: 'Universidade Estadual Paulista', PUC: 'Pontifícia Universidade Católica', MEC: 'Ministério da Educação',
  CLT: 'Consolidação das Leis do Trabalho', PIB: 'Produto Interno Bruto', LGPD: 'Lei Geral de Proteção de Dados Pessoais',
  NBR: 'Norma Brasileira', INPE: 'Instituto Nacional de Pesquisas Espaciais', EMBRAPA: 'Empresa Brasileira de Pesquisa Agropecuária',
  UFSC: 'Universidade Federal de Santa Catarina', UFRGS: 'Universidade Federal do Rio Grande do Sul',
};
const CAMPOS = ['texto', 'legenda', 'citacao', 'itens'];
// 2–8 maiúsculas (aceita dígitos/ & internos, ex.: "3D", "P&D" não: exige iniciar em letra)
const RE_SIGLA = /(?<![\p{L}\p{N}_\\])\p{Lu}[\p{Lu}\p{N}&]{1,7}(?![\p{L}\p{N}_])/gu;
const RE_ACENTO_MAIUSC = /[ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ]/u;
const RE_PALAVRA = /\p{L}[\p{L}'’]*(?:-\p{L}[\p{L}'’]*)*/gu;
/** Fim de frase/oração: a expansão não atravessa esses sinais (nem algarismos). */
const RE_QUEBRA = /[.;:!?()[\]{}"“”\n\p{N},]/u;

const norm = (p: string) => p.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Conectivos pt/en que podem ficar de fora das iniciais. */
const CONECTIVOS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'as', 'os', 'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'sem',
  'ao', 'aos', 'ou', 'um', 'uma', 'of', 'the', 'and', 'for', 'in', 'on', 'to', 'at', 'with', 'by', 'an', 'or', 'del', '&',
]);
/** Textos entre parênteses que nunca são expansão ("(ver Figura 2)", "(detalhado na Seção 3)"). */
const RE_REFERENCIA = /^(?:ver|veja|cf|vide|detalhad|descrit|apresentad|discutid|se[cç][aã]o|figura|tabela|quadro|cap[ií]tulo|equa[cç][aã]o|apêndice|anexo|p[aá]g|fig|tab|eq|item|e\.g|i\.e|ex)/iu;

/** Blocos cujo texto entra na análise de siglas (prosa; fora pré-textuais, capa, código, BibTeX…). */
export function blocoComProsa(b: BlocoAnalise): boolean {
  return !(/^(pretextuais|capa)/.test(b.tipo) || BLOCOS_SEM_PROSA.test(b.tipo));
}
/** Campos de prosa do bloco, com o texto BRUTO (com marcação), na ordem em que a análise os lê. */
export function camposDeProsa(b: BlocoAnalise): { campo: string; valor: string }[] {
  if (!b.dados) return [];
  if (b.tipo === 'capitulo' || /^(sub)*secao$/.test(b.tipo)) return [{ campo: 'titulo', valor: String(b.dados.titulo ?? '') }];
  return CAMPOS.map((campo) => {
    const v = b.dados![campo];
    return { campo, valor: Array.isArray(v) ? v.join('\n') : String(v ?? '') };
  }).filter((c) => textoPlano(c.valor));
}

function textosDoBloco(b: BlocoAnalise): string[] {
  if (!b.dados) return [];
  if (b.tipo === 'capitulo' || /^(sub)*secao$/.test(b.tipo)) return [textoPlano(b.dados.titulo)];
  return CAMPOS.map((c) => {
    const v = b.dados![c];
    return textoPlano(Array.isArray(v) ? v.join('\n') : v);
  }).filter(Boolean);
}

/**
 * Alinha as palavras da expansão às letras da sigla (programação dinâmica).
 * Cada palavra de conteúdo precisa explicar ≥ 1 letra: a inicial e, no máximo, letras extras do
 * meio da palavra (custo 1 cada); conectivos podem ser pulados (custo 0) ou explicar uma letra
 * (custo 1). A 1ª palavra tem de ser de conteúdo, com a inicial da sigla. Devolve o menor custo
 * ou null se alguma letra da sigla ficar sem explicação.
 */
export function custoAlinhamento(palavras: readonly string[], sigla: string): number | null {
  const letras = [...norm(sigla.replace(/&/g, ''))].filter((c) => /\p{L}/u.test(c));
  if (letras.length < 2 || /\p{N}/u.test(sigla)) return null;
  const partes = palavras.flatMap((p) => p.split('-')).map(norm).filter(Boolean);
  const n = partes.length, L = letras.length;
  if (!n || CONECTIVOS.has(partes[0]) || partes[0][0] !== letras[0]) return null;
  const memo = new Map<number, number>();
  const f = (i: number, j: number): number => {
    if (j === L) return i === n ? 0 : Infinity;
    if (i === n) return Infinity;
    const chave = i * 64 + j;
    const cache = memo.get(chave);
    if (cache !== undefined) return cache;
    const p = partes[i];
    let melhor = Infinity;
    if (CONECTIVOS.has(p) && i > 0) {
      melhor = f(i + 1, j); // pula o conectivo
      if (p[0] === letras[j]) melhor = Math.min(melhor, 1 + f(i + 1, j + 1));
    } else if (p[0] === letras[j]) {
      // consome a inicial e k-1 letras extras, em ordem, do restante da palavra
      let pos = 1;
      for (let k = 1; k <= 3 && j + k <= L; k++) {
        if (k > 1) {
          const i2 = p.indexOf(letras[j + k - 1], pos);
          if (i2 < 0 || p.length < 4) break;
          pos = i2 + 1;
        }
        melhor = Math.min(melhor, (k - 1) + f(i + 1, j + k));
      }
    }
    memo.set(chave, melhor);
    return melhor;
  };
  const custo = f(0, 0);
  const teto = L <= 2 ? 0 : L <= 4 ? 1 : 2;
  return Number.isFinite(custo) && custo <= teto ? custo : null;
}

/** `expansaoCombina`: a expansão explica TODAS as letras da sigla (compat. com o nome antigo). */
export function expansaoCombina(expansao: string, sigla: string): boolean {
  return custoAlinhamento(expansao.split(/\s+/).filter(Boolean), sigla) !== null;
}

/**
 * Siglas inglesas usadas com a expansão em português ("Análise de Componentes Principais (PCA)"):
 * as iniciais não batem, então só aceitamos estas traduções conhecidas.
 */
const TRADUCOES: Readonly<Record<string, readonly string[]>> = {
  PCA: ['Análise de Componentes Principais'], SVM: ['Máquina de Vetores de Suporte', 'Máquinas de Vetores de Suporte'],
  CNN: ['Rede Neural Convolucional', 'Redes Neurais Convolucionais'], RNN: ['Rede Neural Recorrente', 'Redes Neurais Recorrentes'],
  MLP: ['Perceptron de Múltiplas Camadas'], LSTM: ['Memória de Longo e Curto Prazo', 'Memória de Longo Prazo e Curto Prazo'],
  NLP: ['Processamento de Linguagem Natural'], FFT: ['Transformada Rápida de Fourier'],
  MSE: ['Erro Quadrático Médio'], RMSE: ['Raiz do Erro Quadrático Médio'], MAE: ['Erro Absoluto Médio'],
  SNR: ['Relação Sinal-Ruído', 'Relação Sinal-Ruído'], GAN: ['Rede Generativa Adversária', 'Redes Generativas Adversárias'],
  FEM: ['Método dos Elementos Finitos'], CFD: ['Dinâmica de Fluidos Computacional'], DSP: ['Processamento Digital de Sinais'],
  PWM: ['Modulação por Largura de Pulso'], IMU: ['Unidade de Medição Inercial'], GPS: ['Sistema de Posicionamento Global'],
  LED: ['Diodo Emissor de Luz'], CPU: ['Unidade Central de Processamento'], GPU: ['Unidade de Processamento Gráfico'],
  RAM: ['Memória de Acesso Aleatório'], API: ['Interface de Programação de Aplicações'], SAR: ['Radar de Abertura Sintética'],
  ADC: ['Conversor Analógico-Digital'], DAC: ['Conversor Digital-Analógico'], UAV: ['Veículo Aéreo Não Tripulado'],
  EEG: ['Eletroencefalografia'], ECG: ['Eletrocardiografia'], RADAR: ['Detecção e Telemetria por Rádio'],
};
const chaveTraducao = (palavras: readonly string[]) => palavras.map(norm).join(' ').replace(/-/g, ' ');
function custoOuTraducao(palavras: readonly string[], sigla: string): number | null {
  const c = custoAlinhamento(palavras, sigla);
  if (c !== null) return c;
  const alvo = chaveTraducao(palavras);
  return TRADUCOES[sigla]?.some((t) => chaveTraducao(t.split(/\s+/)) === alvo) ? 1 : null;
}

interface Candidata { expansao: string; custo: number }

/** Palavras (com hífen) de um trecho, ou null se há algo além de palavras e espaços. */
function palavrasDe(trecho: string): string[] | null {
  const resto = trecho.replace(RE_PALAVRA, '').trim();
  if (resto) return null;
  return trecho.match(RE_PALAVRA) ?? [];
}

/** Melhor sufixo de `palavras` (expansão à esquerda da sigla): menor custo, depois o mais curto. */
function melhorSufixo(palavras: string[], sigla: string): Candidata | null {
  const max = Math.min(palavras.length, sigla.length + 4);
  let m: Candidata | null = null;
  for (let t = 1; t <= max; t++) {
    const cand = palavras.slice(palavras.length - t);
    const c = custoOuTraducao(cand, sigla);
    if (c !== null && (!m || c < m.custo)) m = { expansao: cand.join(' '), custo: c };
  }
  return m;
}

/** Melhor prefixo de `palavras` (expansão à direita da sigla): menor custo, depois o mais curto. */
function melhorPrefixo(palavras: string[], sigla: string): Candidata | null {
  const max = Math.min(palavras.length, sigla.length + 4);
  let m: Candidata | null = null;
  for (let t = 1; t <= max; t++) {
    const cand = palavras.slice(0, t);
    const c = custoOuTraducao(cand, sigla);
    if (c !== null && (!m || c < m.custo)) m = { expansao: cand.join(' '), custo: c };
  }
  return m;
}

/** Trecho imediatamente antes de `pos`, cortado na última quebra de frase/oração. */
function trechoAntes(texto: string, pos: number): string {
  const ate = texto.slice(Math.max(0, pos - 200), pos);
  let corte = -1;
  for (let i = ate.length - 1; i >= 0; i--) if (RE_QUEBRA.test(ate[i])) { corte = i; break; }
  return ate.slice(corte + 1);
}
function trechoDepois(texto: string, pos: number): string {
  const de = texto.slice(pos, pos + 200);
  const i = [...de].findIndex((c) => RE_QUEBRA.test(c));
  return i < 0 ? de : de.slice(0, i);
}

const RE_MARCADOR_DEPOIS = new RegExp(
  '^(?:\\s*:\\s+|\\s+[-–—]\\s+|\\s*[–—]\\s*|\\s+(?:significa|quer\\s+dizer|é\\s+a\\s+sigla\\s+(?:de|para)|é\\s+a\\s+abreviação\\s+de|é\\s+uma\\s+sigla\\s+para|' +
  'stands\\s+for|means|corresponde\\s+a|refere-se\\s+a|designa)\\s+)', 'iu');
const RE_MARCADOR_ANTES = /(?:[–—-]|,)\s*(?:(?:ou|ou\s+seja|conhecid[oa]\s+como|chamad[oa]\s+de|abreviad[oa]\s+(?:como|por)|denominad[oa]|doravante|a\s+seguir)\s+)?$/iu;

/** Candidatas de definição para a sigla que ocupa [ini, fim) em `texto`, em todas as direções. */
function candidatasEm(texto: string, sigla: string, ini: number, fim: number): Candidata[] {
  const out: Candidata[] = [];
  const add = (c: Candidata | null) => { if (c) out.push(c); };
  const antes = texto.slice(0, ini), depois = texto.slice(fim);
  // "Expansão (SIGLA)"
  const paren = /\(\s*$/u.exec(antes);
  if (paren && /^\s*\)/u.test(depois)) {
    const p = palavrasDe(trechoAntes(texto, paren.index));
    if (p) add(melhorSufixo(p, sigla));
  } else if (!paren) {
    // "Expansão, SIGLA," / "Expansão — SIGLA"
    const mk = RE_MARCADOR_ANTES.exec(antes);
    if (mk && /^\s*(?:[,.;)—–]|$)/u.test(depois)) {
      const p = palavrasDe(trechoAntes(texto, mk.index));
      if (p) add(melhorSufixo(p, sigla));
    }
  }
  // "SIGLA (Expansão)"
  const pa = /^\s*\(([^()]{3,90})\)/u.exec(depois);
  if (pa && !/\p{N}/u.test(pa[1]) && !RE_REFERENCIA.test(pa[1].trim())) {
    for (const seg of new Set([pa[1], pa[1].split(/[,;:]/)[0]])) {
      const p = palavrasDe(seg);
      const c = p && p.length ? custoOuTraducao(p, sigla) : null;
      if (p && c !== null) add({ expansao: p.join(' '), custo: c });
    }
  }
  // "SIGLA: Expansão" / "SIGLA — Expansão" / "SIGLA significa Expansão"
  const mk = RE_MARCADOR_DEPOIS.exec(depois);
  if (mk) {
    const p = palavrasDe(trechoDepois(texto, fim + mk[0].length));
    const pal = p ?? (trechoDepois(texto, fim + mk[0].length).match(RE_PALAVRA) ?? []);
    if (pal.length) add(melhorPrefixo(pal, sigla));
  }
  return out;
}


export function analisarSiglas(blocos: readonly BlocoAnalise[], opcoes: OpcoesSiglas = {}): Sigla[] {
  const ignorar = new Set([...IGNORAR, ...(opcoes.ignorar ?? [])]);
  const mapa = new Map<string, Sigla & { _prim: string; _melhor?: Candidata & { chave: string } }>();
  blocos.forEach((bloco, indice) => {
    if (/^(pretextuais|capa)/.test(bloco.tipo) || BLOCOS_SEM_PROSA.test(bloco.tipo)) return;
    textosDoBloco(bloco).forEach((texto, ti) => {
      const achados = [...texto.matchAll(RE_SIGLA)].filter((m) => {
        const s = m[0];
        return !(ignorar.has(s) || PALAVRAS_COMUNS.has(s) || /^\d/.test(s) || RE_ACENTO_MAIUSC.test(s));
      });
      // Corrida de 3+ palavras em caixa alta seguidas (conectivos incluídos) é título/aviso, não sigla.
      const emTitulo = new Set<number>();
      let corrida: number[] = [];
      const fecha = () => { if (corrida.length >= 3) corrida.forEach((k) => emTitulo.add(k)); corrida = []; };
      const todos = [...texto.matchAll(/(?<![\p{L}\p{N}_\\])\p{Lu}[\p{Lu}\p{N}&]*(?![\p{L}\p{N}_])/gu)];
      todos.forEach((m, k) => {
        const ant = todos[k - 1];
        if (ant && /^\s+$/.test(texto.slice(ant.index! + ant[0].length, m.index))) corrida.push(m.index!);
        else { fecha(); corrida = [m.index!]; }
      });
      fecha();
      for (const m of achados) {
        if (emTitulo.has(m.index!)) continue;
        const s = m[0];
        const chave = `${indice}:${ti}:${m.index}`;
        let reg = mapa.get(s);
        if (!reg) {
          reg = {
            sigla: s, definicao: null, ocorrencias: 0, semDefinicao: true, _prim: chave,
            primeiraOcorrencia: { blocoId: bloco.id, indice, posicao: m.index ?? 0 },
          };
          mapa.set(s, reg);
        }
        reg.ocorrencias++;
        for (const c of candidatasEm(texto, s, m.index!, m.index! + s.length)) {
          const melhor = reg._melhor;
          if (!melhor || c.custo < melhor.custo) reg._melhor = { ...c, chave };
        }
      }
    });
  });
  return [...mapa.values()].map(({ _prim, _melhor, ...s }) => {
    const definicao = _melhor?.expansao ?? opcoes.conhecidas?.[s.sigla] ?? SIGLAS_COMUNS[s.sigla] ?? null;
    // Definida no lugar certo só se a expansão veio do texto, junto da 1ª ocorrência.
    return { ...s, definicao, semDefinicao: !(_melhor && _melhor.chave === _prim) };
  });
}

/** Siglas cuja 1ª ocorrência não vem definida. */
export function siglasSemDefinicao(blocos: readonly BlocoAnalise[], opcoes?: OpcoesSiglas): Sigla[] {
  return analisarSiglas(blocos, opcoes).filter((s) => s.semDefinicao);
}

/**
 * Texto do campo `siglas` do bloco pré-textual: uma linha "SIGLA — Descrição", em ordem alfabética.
 * Siglas sem significado conhecido ficam de fora.
 */
export function gerarListaSiglas(siglas: readonly Sigla[], descricoes: Readonly<Record<string, string>> = {}): string {
  // Só entram as siglas com significado (do texto, do dicionário ou digitado à mão): uma linha
  // "SIGLA — " vazia não serve de lista. As demais aparecem no aviso de siglas sem definição.
  return [...siglas].filter((s) => (descricoes[s.sigla] ?? s.definicao ?? '').trim())
    .sort((a, b) => a.sigla.localeCompare(b.sigla, 'pt-BR'))
    .map((s) => `${s.sigla} — ${descricoes[s.sigla] ?? capitalizarInicio(s.definicao ?? '')}`.trimEnd())
    .join('\n');
}
