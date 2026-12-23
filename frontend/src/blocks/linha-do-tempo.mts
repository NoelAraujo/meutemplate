// ============================================================================
// LINHA DO TEMPO — modelo puro.
//
// Os eventos moram em `d.eventos`, uma linha por evento:
//
//     Rótulo do evento | 2024 | marco
//
// O terceiro campo é opcional: "marco" desenha o círculo preenchido (entrega, publicação,
// defesa); sem ele, o evento é um ponto na reta. O texto aceita `$...$`, negrito
// e citações como qualquer campo do editor — quem converte é o renderizador.
//
// Nada aqui toca no DOM: a MESMA posição calculada serve para o SVG da folha e
// para o TikZ do `.tex`, que é o que impede o PDF de divergir da tela.
// ============================================================================

/** Um evento como está escrito no documento. */
export interface EventoSalvo {
  rotulo: string;
  data: string;
  marco: boolean;
}

/** Um evento já interpretado. */
export interface EventoDaLinha extends EventoSalvo {
  /** Lugar na lista do autor (o desenho pode reordenar pela data). */
  indice: number;
  /** Posição normalizada na reta: 0 no início, 1 no fim. */
  posicao: number;
  /** O rótulo sai acima (`true`) ou abaixo da reta. */
  acima: boolean;
}

export type EscalaDaLinha = 'sequencia' | 'proporcional';
export type OrientacaoDaLinha = 'horizontal' | 'vertical' | 'datas-a-esquerda';

export interface ModeloLinhaDoTempo {
  eventos: EventoDaLinha[];
  escala: EscalaDaLinha;
  orientacao: OrientacaoDaLinha;
  mostrarDatas: boolean;
  /** Aviso para o autor (não é erro: o desenho sai assim mesmo). */
  aviso: string;
  /** As distâncias foram ajustadas para leitura: não medem o tempo. */
  ilustrativo: boolean;
  /** O que sai impresso junto da figura: o aviso, menos o que o autor dispensou. */
  avisoNaFigura: string;
  /** Erro que impede o desenho. */
  erro: string;
}

export const MINIMO_DE_EVENTOS = 2;
export const MAXIMO_DE_EVENTOS = 12;

/** `Rótulo | data | marco` -> partes. O separador é a barra vertical. */
export function partesDaLinha(linha: string): EventoSalvo {
  const [rotuloBruto = '', ...resto] = String(linha ?? '').split('|');
  const campos = resto.map((parte) => parte.trim());
  // O último campo só é "marco" quando ele é exatamente isso (ou "marco:sim").
  const ultimo = campos[campos.length - 1] ?? '';
  const ehMarco = /^(marco|marco:\s*(sim|true|1))$/iu.test(ultimo);
  const data = (ehMarco ? campos.slice(0, -1) : campos).join(' ').trim();
  return { rotulo: rotuloBruto.trim(), data, marco: ehMarco };
}

/** Lê o campo `eventos` (texto com uma linha por evento). */
export function lerEventos(texto: unknown): Array<EventoSalvo> {
  return String(texto ?? '')
    .split(/\r?\n/u)
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map(partesDaLinha)
    .filter((evento) => evento.rotulo || evento.data);
}

/** O inverso de `lerEventos`: o que a folha e o inspetor editam. */
export function serializarEventos(eventos: ReadonlyArray<EventoSalvo>): string {
  return eventos
    .map(({ rotulo, data, marco }) => [rotulo, data, marco ? 'marco' : '']
      .filter((parte, indice) => parte || indice === 0)
      .join(' | ')
      .replace(/\s*\|\s*$/u, ''))
    .join('\n');
}

/** Ano de uma data reconhecida ("2024", "mar/2025", "2026-03"). */
export function anoDaData(data: string): number | null {
  const instante = instanteDaData(data);
  return instante === null || instante < 1 ? null : Math.floor(instante);
}

/** Instante em anos: ano sem mês começa em janeiro; ano-mês começa no dia 1.
 * Meses têm intervalos iguais; dias usam a duração real do respectivo mês.
 * Não usa Date.parse, que depende do formato e pode corrigir datas inválidas.
 */
export function instanteDaData(data: string): number | null {
  const texto = String(data ?? '').trim().toLocaleLowerCase('pt-BR');
  const soHora = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/u.exec(texto);
  if (soHora) {
    const [,h,m,s = '0'] = soHora;
    return Number(h) < 24 && Number(m) < 60 && Number(s) < 60
      ? (Number(h) * 3600 + Number(m) * 60 + Number(s)) / 86400 : null;
  }
  const comHora = /^(\d{4}-\d{1,2}-\d{1,2})[t ](\d{1,2}):(\d{2})(?::(\d{2}))?(z|[+-]\d{2}:\d{2})?$/u.exec(texto);
  if (comHora) {
    const [,dataCivil,h,m,s = '0',fuso = ''] = comHora;
    if (instanteDaData(dataCivil) === null || Number(h) > 23 || Number(m) > 59 || Number(s) > 59) return null;
    let deslocamento = 0;
    if (fuso && fuso !== 'z') {
      const horas = Number(fuso.slice(1,3));
      const minutos = Number(fuso.slice(4,6));
      if (horas > 14 || minutos > 59 || (horas === 14 && minutos !== 0)) return null;
      deslocamento = (horas * 60 + minutos) * (fuso[0] === '-' ? -1 : 1);
    }
    const [anoCivil,mesCivil,diaCivil] = dataCivil.split('-').map(Number);
    const instante = new Date(0);
    instante.setUTCFullYear(anoCivil,mesCivil - 1,diaCivil);
    instante.setUTCHours(Number(h),Number(m) - deslocamento,Number(s),0);
    const anoUtc = instante.getUTCFullYear();
    const mesUtc = instante.getUTCMonth() + 1;
    const diaUtc = instante.getUTCDate();
    const dias = new Date(Date.UTC(anoUtc,mesUtc,0)).getUTCDate();
    const fracaoDoDia = (instante.getUTCHours() * 3600 + instante.getUTCMinutes() * 60 + instante.getUTCSeconds()) / 86400;
    const base = instanteDaData(`${String(anoUtc).padStart(4,'0')}-${mesUtc}-${diaUtc}`);
    return base === null ? null : base + fracaoDoDia / (dias * 12);
  }
  let ano: number, mes = 1, dia = 1;
  // Semestres são explícitos para não confundir S1/S2 com janeiro/fevereiro.
  const semestre = /^(\d{4})-s([12])$/u.exec(texto);
  if (semestre) {
    const anoSemestre = Number(semestre[1]);
    return anoSemestre >= 1 ? anoSemestre + (Number(semestre[2]) - 1) / 2 : null;
  }
  const iso = /^(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?$/u.exec(texto);
  const brasileiro = /^(?:(\d{1,2})\/)?(\d{1,2})\/(\d{4})$/u.exec(texto);
  const porNome = /^(jan(?:eiro)?|fev(?:ereiro)?|mar(?:ço)?|abr(?:il)?|mai(?:o)?|jun(?:ho)?|jul(?:ho)?|ago(?:sto)?|set(?:embro)?|out(?:ubro)?|nov(?:embro)?|dez(?:embro)?)\/?\s*(?:de\s+)?(\d{4})$/u.exec(texto);
  if (iso) {
    ano = Number(iso[1]); mes = Number(iso[2] ?? 1); dia = Number(iso[3] ?? 1);
  } else if (brasileiro) {
    ano = Number(brasileiro[3]); mes = Number(brasileiro[2]); dia = Number(brasileiro[1] ?? 1);
  } else if (porNome) {
    ano = Number(porNome[2]);
    mes = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'].indexOf(porNome[1].slice(0,3)) + 1;
  } else return null;
  if (ano < 1 || mes < 1 || mes > 12 || dia < 1) return null;
  const bissexto = ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0);
  const diasNoMes = [31,bissexto ? 29 : 28,31,30,31,30,31,31,30,31,30,31][mes - 1];
  if (dia > diasNoMes) return null;
  return ano + ((mes - 1) + (dia - 1) / diasNoMes) / 12;
}

/**
 * As posições na reta.
 *
 * `sequencia` distribui os eventos por igual (a ordem é o que importa — é o
 * padrão do editor). `proporcional` considera ano, mês e dia; se algum evento não
 * tem data legível, a escala proporcional não pode ser honesta e o modelo cai na
 * sequência com um aviso — nunca inventa posição.
 */
export function posicoesDosEventos(
  eventos: ReadonlyArray<EventoSalvo>,
  escala: EscalaDaLinha,
): { posicoes: number[]; aviso: string } {
  const total = eventos.length;
  if (total === 0) return { posicoes: [], aviso: '' };
  if (total === 1) return { posicoes: [0.5], aviso: '' };
  if (escala === 'proporcional') {
    const apenasHoras = eventos.map(evento => /^\d{1,2}:\d{2}(?::\d{2})?$/u.test(evento.data.trim()));
    if (apenasHoras.some(Boolean) && !apenasHoras.every(Boolean)) {
      return { posicoes: eventos.map((_, indice) => indice / (total - 1)),
        aviso: 'Há horários sem data misturados com datas completas. Informe a data de todos os eventos; a reta saiu em sequência.' };
    }
    const anos = eventos.map((evento) => instanteDaData(evento.data));
    const semAno = anos.filter((ano) => ano === null).length;
    if (!semAno) {
      const numeros = anos as number[];
      const inicio = Math.min(...numeros);
      const fim = Math.max(...numeros);
      if (fim > inicio) {
        return { posicoes: numeros.map((ano) => (ano - inicio) / (fim - inicio)), aviso: '' };
      }
      return {
        posicoes: numeros.map((_, indice) => indice / (total - 1)),
        aviso: 'Todos os eventos têm a mesma data: a escala proporcional não tem o que medir. '
          + 'A reta saiu em sequência.',
      };
    }
    return {
      posicoes: eventos.map((_, indice) => indice / (total - 1)),
      aviso: `${semAno === 1 ? 'Um evento não tem' : `${semAno} eventos não têm`} data reconhecível `
        + '(use 2024, 2025-1 ou 2025-02-15). A reta saiu em sequência; confira as datas para usar a escala proporcional.',
    };
  }
  return { posicoes: eventos.map((_, indice) => indice / (total - 1)), aviso: '' };
}

/**
 * O lado do rótulo: alternado para dois eventos vizinhos não se sobreporem.
 * Com muitos eventos na coluna, alternar é o que mantém a leitura possível.
 */
export function ladoDoRotulo(indice: number, total: number): boolean {
  if (total <= 3) return indice % 2 === 1;
  return indice % 2 === 1;
}

/** Abre espaço entre eventos próximos, preservando a ordem cronológica.
 * Combina posições temporais com posições igualmente espaçadas apenas o
 * necessário para reservar 60% de um intervalo regular entre vizinhos.
 */
export function posicoesLegiveis(posicoes: readonly number[]): { posicoes: number[]; ajustadas: boolean } {
  if (posicoes.length < 2) return { posicoes: [...posicoes], ajustadas: false };
  const ordem = posicoes.map((posicao, indice) => ({ posicao, indice }))
    .sort((a,b) => a.posicao - b.posicao || a.indice - b.indice);
  const intervalo = 1 / (ordem.length - 1);
  const minimo = intervalo * 0.6;
  let mistura = 0;
  for (let i = 1; i < ordem.length; i += 1) {
    const distancia = ordem[i].posicao - ordem[i - 1].posicao;
    if (distancia < minimo) mistura = Math.max(mistura, (minimo - distancia) / (intervalo - distancia));
  }
  if (!mistura) return { posicoes: [...posicoes], ajustadas: false };
  const resultado = new Array<number>(posicoes.length);
  ordem.forEach((evento, ordem) => {
    resultado[evento.indice] = evento.posicao * (1 - mistura) + ordem * intervalo * mistura;
  });
  return { posicoes: resultado, ajustadas: true };
}

export function modeloLinhaDoTempo(dados: Record<string, unknown> = {}): ModeloLinhaDoTempo {
  const escala: EscalaDaLinha = String(dados.escala) === 'proporcional' ? 'proporcional' : 'sequencia';
  const orientacao: OrientacaoDaLinha = dados.orientacao === 'vertical' || dados.orientacao === 'datas-a-esquerda'
    ? dados.orientacao : 'horizontal';
  const mostrarDatas = dados.mostrarDatas !== false;
  const brutos = lerEventos(dados.eventos);
  const base: ModeloLinhaDoTempo = {
    eventos: [], escala, orientacao, mostrarDatas, aviso: '', ilustrativo: false, avisoNaFigura: '', erro: '',
  };
  if (brutos.length < MINIMO_DE_EVENTOS) {
    return { ...base, erro: `A linha do tempo precisa de pelo menos ${MINIMO_DE_EVENTOS} eventos (um por linha: Rótulo | data).` };
  }
  if (brutos.length > MAXIMO_DE_EVENTOS) {
    return { ...base, erro: `A linha do tempo cabe até ${MAXIMO_DE_EVENTOS} eventos; separe em duas figuras.` };
  }
  const { posicoes, aviso } = posicoesDosEventos(brutos, escala);
  const legiveis = escala === 'proporcional' && !aviso
    ? posicoesLegiveis(posicoes) : { posicoes, ajustadas: false };
  const ilustrativo = legiveis.ajustadas
    || (orientacao === 'horizontal' && brutos.length > 4 && escala === 'proporcional' && !aviso);
  const avisoFinal = ilustrativo ? 'Espaçamento ilustrativo; sem escala temporal.' : aviso;
  return {
    ...base,
    aviso: avisoFinal,
    ilustrativo,
    avisoNaFigura: ilustrativo && dados.ocultarAviso === true ? '' : avisoFinal,
    eventos: brutos.map((evento, indice) => ({
      ...evento,
      indice,
      posicao: legiveis.posicoes[indice] ?? indice / Math.max(1, brutos.length - 1),
      acima: ladoDoRotulo(indice, brutos.length),
    })),
  };
}

/** Uma data no começo ou no fim de uma linha colada, sem a barra vertical. */
const DATA_SOLTA = String.raw`(?:\d{4}-\d{1,2}-\d{1,2}[T ]\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}\/\d{1,2}\/\d{4}|\d{1,2}\/\d{4}|\d{4}-[Ss][12]|\d{4}-\d{1,2}(?:-\d{1,2})?|\d{1,2}:\d{2}(?::\d{2})?|[A-Za-zç]{3,9}\/\d{4}|\d{4})`;
const DATA_NO_COMECO = new RegExp(String.raw`^(${DATA_SOLTA})(?:\s*[:;,–—-]\s*|\s+)(\S.*)$`, 'u');
const DATA_NO_FIM = new RegExp(String.raw`^(.*?\S)(?:\s*[:;,–—-]\s*|\s+)(${DATA_SOLTA})$`, 'u');

/** Uma linha digitada ou colada: aceita o formato do documento, colunas de
 * planilha (separadas por tabulação) e `25/02/1991 Falha`, em qualquer ordem. */
function eventoDaLinhaLivre(linha: string): EventoSalvo {
  if (linha.includes('|')) return partesDaLinha(linha);
  const celulas = linha.split('\t').map((celula) => celula.trim()).filter(Boolean);
  if (celulas.length > 1) {
    const marco = /^marco$/iu.test(celulas[celulas.length - 1]);
    if (marco) celulas.pop();
    const daData = celulas.findIndex((celula) => instanteDaData(celula) !== null);
    const data = daData < 0 ? '' : celulas.splice(daData, 1)[0];
    return { rotulo: celulas.join(' '), data, marco };
  }
  const texto = linha.trim();
  const antes = DATA_NO_COMECO.exec(texto);
  if (antes && instanteDaData(antes[1]) !== null) return { rotulo: antes[2], data: antes[1], marco: false };
  const depois = DATA_NO_FIM.exec(texto);
  if (depois && instanteDaData(depois[2]) !== null) return { rotulo: depois[1], data: depois[2], marco: false };
  return { rotulo: texto, data: '', marco: false };
}

export function lerEventosLivres(texto: string): EventoSalvo[] {
  return texto.split(/\r?\n/u).filter((linha) => linha.trim())
    .map(eventoDaLinhaLivre).filter((evento) => evento.rotulo || evento.data);
}

/** O texto do modo "Editar como texto". Sem data, a barra fica no fim da linha:
 * é ela que impede "Copa 2014" de ser relido como um evento de 2014. */
export function textoDosEventos(eventos: readonly EventoSalvo[]): string {
  return eventos.map((evento) => {
    const linha = serializarEventos([evento]);
    return linha.includes('|') ? linha : `${linha} |`;
  }).join('\n');
}

/** Os eventos em ordem de data; `null` se já estão em ordem ou se falta data. */
export function emOrdemDeData<T extends { data: string }>(eventos: readonly T[]): T[] | null {
  const comData = eventos.map((evento) => ({ evento, instante: instanteDaData(evento.data) }));
  if (comData.some(({ instante }) => instante === null)) return null;
  const ordenados = [...comData].sort((a, b) => a.instante! - b.instante!);
  return ordenados.every((item, indice) => item === comData[indice]) ? null : ordenados.map(({ evento }) => evento);
}
