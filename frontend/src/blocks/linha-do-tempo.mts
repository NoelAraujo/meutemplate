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

/** Um evento já interpretado. */
export interface EventoDaLinha {
  rotulo: string;
  data: string;
  marco: boolean;
  /** Posição normalizada na reta: 0 no início, 1 no fim. */
  posicao: number;
  /** O rótulo sai acima (`true`) ou abaixo da reta. */
  acima: boolean;
}

export type EscalaDaLinha = 'sequencia' | 'proporcional';
export type OrientacaoDaLinha = 'horizontal' | 'vertical';

export interface ModeloLinhaDoTempo {
  eventos: EventoDaLinha[];
  escala: EscalaDaLinha;
  orientacao: OrientacaoDaLinha;
  mostrarDatas: boolean;
  /** Aviso para o autor (não é erro: o desenho sai assim mesmo). */
  aviso: string;
  /** Erro que impede o desenho. */
  erro: string;
}

export const MINIMO_DE_EVENTOS = 2;
export const MAXIMO_DE_EVENTOS = 12;

/** `Rótulo | data | marco` -> partes. O separador é a barra vertical. */
export function partesDaLinha(linha: string): { rotulo: string; data: string; marco: boolean } {
  const [rotuloBruto = '', ...resto] = String(linha ?? '').split('|');
  const campos = resto.map((parte) => parte.trim());
  // O último campo só é "marco" quando ele é exatamente isso (ou "marco:sim").
  const ultimo = campos[campos.length - 1] ?? '';
  const ehMarco = /^(marco|marco:\s*(sim|true|1))$/iu.test(ultimo);
  const data = (ehMarco ? campos.slice(0, -1) : campos).join(' ').trim();
  return { rotulo: rotuloBruto.trim(), data, marco: ehMarco };
}

/** Lê o campo `eventos` (texto com uma linha por evento). */
export function lerEventos(texto: unknown): Array<{ rotulo: string; data: string; marco: boolean }> {
  return String(texto ?? '')
    .split(/\r?\n/u)
    .map((linha) => linha.trim())
    .filter(Boolean)
    .map(partesDaLinha)
    .filter((evento) => evento.rotulo || evento.data);
}

/** O inverso de `lerEventos`: o que a folha e o inspetor editam. */
export function serializarEventos(eventos: ReadonlyArray<{ rotulo: string; data: string; marco: boolean }>): string {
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
  eventos: ReadonlyArray<{ rotulo: string; data: string; marco: boolean }>,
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
  const orientacao: OrientacaoDaLinha = String(dados.orientacao) === 'vertical' ? 'vertical' : 'horizontal';
  const mostrarDatas = dados.mostrarDatas !== false;
  const brutos = lerEventos(dados.eventos);
  const base: ModeloLinhaDoTempo = {
    eventos: [], escala, orientacao, mostrarDatas, aviso: '', erro: '',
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
  return {
    ...base,
    aviso: legiveis.ajustadas || (orientacao === 'horizontal' && brutos.length > 4 && escala === 'proporcional' && !aviso)
      ? 'Espaçamento ilustrativo; sem escala temporal.' : aviso,
    eventos: brutos.map((evento, indice) => ({
      ...evento,
      posicao: legiveis.posicoes[indice] ?? indice / Math.max(1, brutos.length - 1),
      acima: ladoDoRotulo(indice, brutos.length),
    })),
  };
}

/** Acrescenta um evento vazio no fim (o autor escreve na folha). */
export function adicionarEvento(dados: Record<string, unknown>): string | null {
  const eventos = lerEventos(dados.eventos);
  if (eventos.length >= MAXIMO_DE_EVENTOS) return null;
  const ultimoAno = eventos.length ? anoDaData(eventos[eventos.length - 1].data) : null;
  const proximo = ultimoAno === null ? '' : String(ultimoAno + 1);
  return serializarEventos([...eventos, { rotulo: 'Novo evento', data: proximo, marco: false }]);
}

export function removerEvento(dados: Record<string, unknown>, indice: number): string | null {
  const eventos = lerEventos(dados.eventos);
  if (eventos.length <= MINIMO_DE_EVENTOS || indice < 0 || indice >= eventos.length) return null;
  return serializarEventos(eventos.filter((_, posicao) => posicao !== indice));
}

export function moverEvento(dados: Record<string, unknown>, indice: number, direcao: 'subir' | 'descer'): string | null {
  const eventos = lerEventos(dados.eventos);
  const destino = direcao === 'subir' ? indice - 1 : indice + 1;
  if (indice < 0 || indice >= eventos.length || destino < 0 || destino >= eventos.length) return null;
  const copia = eventos.slice();
  [copia[indice], copia[destino]] = [copia[destino], copia[indice]];
  return serializarEventos(copia);
}

/** Renomeia o rótulo de um evento, preservando data e marca de marco. */
export function renomearEvento(dados: Record<string, unknown>, indice: number, rotulo: string): string | null {
  const eventos = lerEventos(dados.eventos);
  if (indice < 0 || indice >= eventos.length) return null;
  const limpo = String(rotulo ?? '').replace(/\s*\n+\s*/gu, ' ').trim();
  if (!limpo) return null;
  const copia = eventos.map((evento, posicao) => (posicao === indice ? { ...evento, rotulo: limpo } : evento));
  return serializarEventos(copia);
}

/** Troca um evento entre ponto e marco (o círculo preenchido das entregas). */
export function alternarMarco(dados: Record<string, unknown>, indice: number): string | null {
  const eventos = lerEventos(dados.eventos);
  if (indice < 0 || indice >= eventos.length) return null;
  const copia = eventos.map((evento, posicao) => (posicao === indice ? { ...evento, marco: !evento.marco } : evento));
  return serializarEventos(copia);
}
