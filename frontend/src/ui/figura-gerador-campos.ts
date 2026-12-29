// filepath: web/src/ui/figura-gerador-campos.ts
// ============================================================================
// OS CONTROLES do formulário de uma capacidade de nuvem.
//
// Antes disto, o painel pedia o valor de `pares`, `matriz` ou `lista_objetos`
// como JSON digitado à mão — e quem não escreve JSON não usava a capacidade. O
// mockup já tinha a resposta, e é ela que está aqui: cada `widget` do catálogo
// ganha o controle que lhe serve, e o usuário nunca vê uma chave entre aspas.
//
// A conversão texto → valor tipado NÃO mora aqui: está em
// `figura-gerador-campos.mts`, que roda no Node. Este arquivo é só DOM — cria
// `<table>`, ouve `input`, desenha chips.
//
// Regra do arquivo: todo controle devolve `obter()`, e `obter()` nunca lança.
// Um widget que estoura ao ser lido derruba a prévia inteira por causa de uma
// célula; devolver o que dá é sempre melhor.
// ============================================================================

import type { CampoCapacidade } from './figura-gerador.mts';
import {
  celulaVazia,
  colunasDoCampo,
  escreverListaNumerica,
  lerBloco,
  lerListaNumerica,
  lerListaTextos,
  linhasIniciais,
  objetoDaLinha,
  opcoesDoChecklist,
  valorDaCelula,
  type ColunaDaGrade,
  type LinhaDaGrade,
} from './figura-gerador-campos.mts';
import { rotacaoInicial } from './figura-gerador-cena.mts';

export { rotacaoInicial };

/** O que um controle montado oferece ao formulário. */
export interface ControleDeCampo {
  elemento: HTMLElement;
  /** O valor tipado do controle. Nunca lança. */
  obter: () => unknown;
  /**
   * O controle que recebe foco quando o serviço recusa este campo.
   *
   * Pode ser o próprio `elemento` (um `<input>`) ou a primeira entrada de uma
   * grade — o que faz o `focus()` depois de um 422 cair no lugar certo em vez
   * de não fazer nada.
   */
  entrada?: HTMLElement | null;
}

export interface ContextoDosCampos {
  /** Reagenda a prévia. Chamado a cada mudança que altera o valor. */
  aoMudar: () => void;
  /** O controle JÁ montado de outro campo (o dicionário depende de `tipo`). */
  controleDe: (nome: string) => ControleDeCampo | null;
}

/** Um `<input type="text">` simples — a base de quase todo widget de célula. */
function entradaDeTexto(valor: unknown, aoMudar: () => void): HTMLInputElement {
  const entrada = document.createElement('input');
  entrada.type = 'text';
  entrada.value = valor === null || valor === undefined ? '' : String(valor);
  entrada.addEventListener('input', aoMudar);
  return entrada;
}

/** Um `<input type="number">` com passo livre. */
function entradaNumerica(valor: unknown, aoMudar: () => void): HTMLInputElement {
  const entrada = document.createElement('input');
  entrada.type = 'number';
  entrada.step = 'any';
  entrada.value = valor === null || valor === undefined ? '' : String(valor);
  entrada.addEventListener('input', aoMudar);
  return entrada;
}

/**
 * O controle de UMA célula da grade, pelo tipo da coluna.
 *
 * A célula de `lista_numerica` também é texto: uma coluna de números digitada
 * às pressas ("1,5") precisa da mesma tolerância à vírgula do campo solto.
 */
function controleDeCelula(
  tipo: string,
  valor: unknown,
  aoMudar: () => void,
  aoDigitar: (v: unknown) => void,
): HTMLInputElement {
  const entrada = tipo === 'numero' ? entradaNumerica(valor, aoMudar) : entradaDeTexto(valor, aoMudar);
  if (tipo === 'lista_numerica') entrada.value = escreverListaNumerica(valor);
  else if (tipo === 'lista_textos') entrada.value = (Array.isArray(valor) ? valor : []).join('; ');
  entrada.addEventListener('input', () => aoDigitar(entrada.value));
  return entrada;
}

/**
 * A GRADE editável — a base de `pares`, `matriz`, `tabela` e `lista_objetos`.
 *
 * Ela é o widget que mais paga o próprio custo: sem grade, `matriz` e
 * `lista_objetos` eram JSON; com ela, são uma planilha pequena com colar do
 * Excel.
 */
function criarGrade({ colunas, linhas, rotuloLinha = '', permitirColunas = false }: {
  colunas: ColunaDaGrade[];
  linhas: LinhaDaGrade[];
  rotuloLinha?: string;
  permitirColunas?: boolean;
}): ControleDeCampo & { elemento: HTMLElement } {
  const cols = colunas.map((c) => ({ ...c }));
  const dados: LinhaDaGrade[] = linhas.length ? linhas.map((l) => [...l]) : [cols.map((c) => celulaVazia(c.tipo))];

  const wrapper = document.createElement('div');
  const caixa = document.createElement('div');
  caixa.className = 'grade-editor';
  const acoes = document.createElement('div');
  acoes.className = 'grade-acoes';
  wrapper.append(caixa, acoes);

  const linhaVazia = (): LinhaDaGrade => cols.map((c) => celulaVazia(c.tipo));
  const avisar: () => void = () => {};

  /** Cola uma coluna do Excel a partir da linha `i` da coluna `j`. */
  function colarColuna(texto: string, i: number, j: number): void {
    const bloco = lerBloco(texto);
    if (bloco.length < 2 || bloco.some((l) => l.length > 1)) return;
    bloco.forEach((linha, k) => {
      const alvo = dados[i + k];
      if (!alvo) return;
      alvo[j] = valorDaCelula(cols[j].tipo, linha[0]);
    });
    desenhar();
    avisar();
  }

  function desenhar(): void {
    const tabela = document.createElement('table');
    const cabecalho = document.createElement('tr');
    if (rotuloLinha) {
      const th = document.createElement('th');
      th.textContent = rotuloLinha;
      cabecalho.appendChild(th);
    }
    cols.forEach((coluna, j) => {
      const th = document.createElement('th');
      const cab = document.createElement('span');
      cab.className = 'cab-flex';
      const rotulo = document.createElement('span');
      rotulo.textContent = coluna.rotulo;
      cab.appendChild(rotulo);
      if (permitirColunas && cols.length > 1) {
        const remover = document.createElement('button');
        remover.type = 'button';
        remover.className = 'acao-remover';
        remover.textContent = '×';
        remover.title = 'Remover coluna';
        remover.setAttribute('aria-label', `Remover coluna ${coluna.rotulo}`);
        remover.addEventListener('click', () => {
          cols.splice(j, 1);
          dados.forEach((l) => l.splice(j, 1));
          desenhar();
          avisar();
        });
        cab.appendChild(remover);
      }
      th.appendChild(cab);
      cabecalho.appendChild(th);
    });
    cabecalho.appendChild(document.createElement('th'));
    tabela.appendChild(cabecalho);

    dados.forEach((linha, i) => {
      const tr = document.createElement('tr');
      if (rotuloLinha) {
        const th = document.createElement('th');
        th.textContent = String(i + 1);
        tr.appendChild(th);
      }
      cols.forEach((coluna, j) => {
        const td = document.createElement('td');
        if (coluna.tipo === 'numero') td.className = 'num';
        const entrada = controleDeCelula(coluna.tipo, linha[j], avisar, (v) => {
          linha[j] = valorDaCelula(coluna.tipo, v);
        });
        if (coluna.largura) entrada.style.minWidth = coluna.largura;
        if (coluna.tipo !== 'numero') {
          entrada.addEventListener('paste', (ev) => {
            const texto = ev.clipboardData?.getData('text') || '';
            // Só intercepta quando o que veio é uma COLUNA: um valor solto
            // colado no meio de uma célula continua sendo uma colagem normal.
            const bloco = lerBloco(texto);
            if (bloco.length < 2 || bloco.some((l) => l.length > 1)) return;
            ev.preventDefault();
            colarColuna(texto, i, j);
          });
        }
        td.appendChild(entrada);
        tr.appendChild(td);
      });
      const tdAcao = document.createElement('td');
      tdAcao.className = 'acao-celula';
      const remover = document.createElement('button');
      remover.type = 'button';
      remover.className = 'acao-remover';
      remover.textContent = '×';
      remover.title = 'Remover linha';
      remover.setAttribute('aria-label', `Remover linha ${i + 1}`);
      remover.addEventListener('click', () => {
        dados.splice(i, 1);
        if (!dados.length) dados.push(linhaVazia());
        desenhar();
        avisar();
      });
      tdAcao.appendChild(remover);
      tr.appendChild(tdAcao);
      tabela.appendChild(tr);
    });

    caixa.innerHTML = '';
    caixa.appendChild(tabela);
  }

  function botao(rotulo: string, titulo: string, aoClicar: () => void): void {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = rotulo;
    b.title = titulo;
    b.addEventListener('click', () => { aoClicar(); avisar(); });
    acoes.appendChild(b);
  }

  botao('+ linha', 'Adicionar linha', () => { dados.push(linhaVazia()); desenhar(); });
  if (permitirColunas) {
    botao('+ coluna', 'Adicionar coluna', () => {
      cols.push({ rotulo: `C${cols.length + 1}`, tipo: cols[0]?.tipo === 'texto' ? 'texto' : 'numero' });
      dados.forEach((l) => l.push(celulaVazia(cols[cols.length - 1].tipo)));
      desenhar();
    });
  }
  botao('colar bloco', 'Cole do Excel — ou dê Ctrl+V dentro de uma célula', () => {
    const texto = window.prompt('Cole os dados (colunas separadas por tabulação, vírgula ou ponto e vírgula):');
    if (!texto) return;
    const bloco = lerBloco(texto);
    dados.length = 0;
    bloco.forEach((l) => dados.push(cols.map((c, j) => valorDaCelula(c.tipo, l[j] ?? ''))));
    if (!dados.length) dados.push(linhaVazia());
    desenhar();
  });
  desenhar();

  return {
    elemento: wrapper,
    entrada: caixa.querySelector('input'),
    // Célula numérica em branco vira 0 no `obter`: o serviço recusa `null` num
    // `float`, e uma linha começada e não terminada é o caso comum.
    obter: () => dados.map((l) => l.map((v, j) => (v === null && cols[j]?.tipo === 'numero' ? 0 : v))),
  } as ControleDeCampo & { elemento: HTMLElement };
}

/** Lista de números num só campo, com o resumo ao lado (quantos, mín, máx). */
function criarListaNumerica(valor: unknown, formato: string, aoMudar: () => void): ControleDeCampo {
  const wrapper = document.createElement('div');
  wrapper.className = 'lista-numerica';
  const area = document.createElement('textarea');
  area.rows = 2;
  area.value = escreverListaNumerica(valor);
  const resumo = document.createElement('div');
  resumo.className = 'resumo-lista';
  const atualizar = (): void => {
    const v = lerListaNumerica(area.value);
    // O resumo não é enfeite: "1,2" vira UM número 1,2 pela regra da vírgula
    // decimal, e é aqui que o usuário percebe que queria dois.
    resumo.textContent = v.length
      ? `${v.length} valor(es) · mín ${Math.min(...v)} · máx ${Math.max(...v)}`
      : 'nenhum valor reconhecido';
  };
  area.addEventListener('input', () => { atualizar(); aoMudar(); });
  atualizar();
  wrapper.append(area, resumo);
  if (formato) {
    const dica = document.createElement('small');
    dica.textContent = formato;
    wrapper.appendChild(dica);
  }
  return { elemento: wrapper, entrada: area, obter: () => lerListaNumerica(area.value) };
}

/** Chips: cada item entra com Enter (ou vírgula) e sai com o ×. */
function criarChips(valor: unknown, aoMudar: () => void): ControleDeCampo {
  const caixa = document.createElement('div');
  caixa.className = 'chips';
  const entrada = document.createElement('input');
  entrada.type = 'text';
  entrada.placeholder = 'digite e pressione Enter';
  const itens: string[] = Array.isArray(valor) ? valor.map(String) : [];

  function desenhar(): void {
    caixa.querySelectorAll('.chip').forEach((c) => c.remove());
    itens.forEach((texto, i) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.append(document.createTextNode(texto));
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = '×';
      x.title = 'Remover';
      x.addEventListener('click', () => { itens.splice(i, 1); desenhar(); aoMudar(); });
      chip.appendChild(x);
      caixa.insertBefore(chip, entrada);
    });
  }

  entrada.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ',') {
      ev.preventDefault();
      const texto = entrada.value.trim().replace(/,$/, '');
      if (texto) { itens.push(texto); entrada.value = ''; desenhar(); aoMudar(); }
    } else if (ev.key === 'Backspace' && !entrada.value && itens.length) {
      itens.pop();
      desenhar();
      aoMudar();
    }
  });
  // Colar uma lista de uma vez ("a; b; c") é o caso de quem vem de planilha.
  entrada.addEventListener('paste', (ev) => {
    const texto = ev.clipboardData?.getData('text') || '';
    if (!/[;\n]/.test(texto)) return;
    ev.preventDefault();
    itens.push(...lerListaTextos(texto));
    desenhar();
    aoMudar();
  });
  caixa.appendChild(entrada);
  desenhar();
  return { elemento: caixa, entrada, obter: () => [...itens] };
}

/**
 * Os três ângulos da peça, em graus, mais um par de botões de quarto de volta.
 *
 * `definir` existe para o arrasto no visualizador 3D escrever de volta aqui: se
 * o controle e o desenho discordassem, o ângulo enviado ao serviço seria o do
 * controle, não o que o usuário acabou de posicionar.
 */
function criarRotacao(valor: unknown, aoMudar: () => void): ControleDeCampo & {
  definir: (rotacao: readonly number[]) => void;
} {
  const wrapper = document.createElement('div');
  wrapper.className = 'rotacao';
  const atual = rotacaoInicial(valor);
  const eixos = ['X (inclinar)', 'Y (girar)', 'Z (rolar)'];
  const ranges: HTMLInputElement[] = [];
  const saidas: HTMLOutputElement[] = [];
  // Evita o laço: o arrasto no 3D chama `definir`, que mexe no `<input>`, que
  // dispara `input`, que reagenda a prévia — e a prévia redesenha o 3D.
  let silencioso = false;

  eixos.forEach((rotulo, i) => {
    const div = document.createElement('div');
    div.className = 'eixo';
    const label = document.createElement('label');
    label.textContent = rotulo;
    const range = document.createElement('input');
    range.type = 'range';
    range.min = '0';
    range.max = '360';
    range.step = '5';
    range.value = String(atual[i]);
    const saida = document.createElement('output');
    saida.textContent = `${atual[i]}°`;
    range.addEventListener('input', () => {
      atual[i] = Number(range.value);
      saida.textContent = `${atual[i]}°`;
      if (!silencioso) aoMudar();
    });
    div.append(label, range, saida);
    wrapper.appendChild(div);
    ranges.push(range);
    saidas.push(saida);
  });

  const definir = (rotacao: readonly number[]): void => {
    silencioso = true;
    [0, 1, 2].forEach((i) => {
      const n = Math.round(Number(rotacao?.[i]) || 0);
      atual[i] = n;
      ranges[i].value = String(n);
      saidas[i].textContent = `${n}°`;
    });
    silencioso = false;
  };

  return { elemento: wrapper, entrada: ranges[0], obter: () => [...atual], definir };
}

/** Dois números: mínimo e máximo. */
function criarIntervalo(valor: unknown, formato: string, aoMudar: () => void): ControleDeCampo {
  const wrapper = document.createElement('div');
  wrapper.className = 'intervalo';
  const lista = Array.isArray(valor) ? valor : [0, 1];
  const valores = [Number(lista[0]) || 0, Number(lista[1]) || 1];
  const entradas: HTMLInputElement[] = [];
  ['mínimo', 'máximo'].forEach((rotulo, i) => {
    const div = document.createElement('div');
    const label = document.createElement('label');
    label.textContent = rotulo;
    const entrada = entradaNumerica(valores[i], aoMudar);
    entrada.addEventListener('input', () => { valores[i] = Number(entrada.value); });
    div.append(label, entrada);
    wrapper.appendChild(div);
    entradas.push(entrada);
  });
  if (formato) {
    const dica = document.createElement('small');
    dica.textContent = formato;
    wrapper.appendChild(dica);
  }
  return { elemento: wrapper, entrada: entradas[0], obter: () => [...valores] };
}

/** Cor: seletor nativo e campo hexadecimal, cada um espelhando o outro. */
function criarCor(valor: unknown, aoMudar: () => void): ControleDeCampo {
  const wrapper = document.createElement('div');
  wrapper.className = 'cor-campo';
  const inicial = String(valor ?? '');
  const seletor = document.createElement('input');
  seletor.type = 'color';
  seletor.value = /^#[0-9a-f]{6}$/i.test(inicial) ? inicial : '#1f2937';
  const texto = entradaDeTexto(inicial || seletor.value, aoMudar);
  seletor.addEventListener('input', () => { texto.value = seletor.value; aoMudar(); });
  texto.addEventListener('input', () => {
    if (/^#[0-9a-f]{6}$/i.test(texto.value)) seletor.value = texto.value;
  });
  wrapper.append(seletor, texto);
  return { elemento: wrapper, entrada: texto, obter: () => texto.value.trim() };
}

/** Checklist de opções conhecidas (os elementos da NBR 14724, por exemplo). */
function criarChecklist(opcoes: string[], valor: unknown, aoMudar: () => void): ControleDeCampo {
  const wrapper = document.createElement('div');
  wrapper.className = 'checklist';
  const marcados = new Set(Array.isArray(valor) ? valor.map(String) : []);
  let primeira: HTMLInputElement | null = null;
  opcoes.forEach((opcao) => {
    const label = document.createElement('label');
    const caixa = document.createElement('input');
    caixa.type = 'checkbox';
    caixa.checked = marcados.has(opcao);
    caixa.addEventListener('change', () => {
      if (caixa.checked) marcados.add(opcao);
      else marcados.delete(opcao);
      aoMudar();
    });
    const nome = opcao.replace(/_/g, ' ').toLowerCase();
    const texto = document.createElement('span');
    texto.textContent = nome.charAt(0).toUpperCase() + nome.slice(1);
    label.append(caixa, texto);
    wrapper.appendChild(label);
    if (!primeira) primeira = caixa;
  });
  return { elemento: wrapper, entrada: primeira, obter: () => [...marcados] };
}

/**
 * O formulário guiado de um dicionário (os dados de uma citação, por tipo).
 *
 * `subcampos_por_tipo` faz este widget depender de OUTRO campo (`tipo`): trocar
 * o tipo de citação troca os campos, porque livro e jurisprudência não têm os
 * mesmos dados. A dependência é lida do formulário já montado — por isso o
 * contexto entrega `controleDe`.
 */
function criarDicionario(
  campo: CampoCapacidade,
  valor: unknown,
  contexto: ContextoDosCampos,
): ControleDeCampo {
  const wrapper = document.createElement('div');
  const porTipo = campo.subcampos_por_tipo;
  const subcamposDe = (): Array<{ nome: string; tipo: string; rotulo?: string }> => {
    if (!porTipo) return Array.isArray(campo.subcampos) ? campo.subcampos : [];
    const seletor = contexto.controleDe('tipo')?.elemento as HTMLSelectElement | undefined;
    const escolhido = seletor?.value || 'livro';
    return porTipo[escolhido] || porTipo.livro || Object.values(porTipo)[0] || [];
  };

  const montarInterno = (): { elemento: HTMLElement; obter: () => unknown } => {
    wrapper.innerHTML = '';
    const leitores: Array<[string, () => unknown]> = [];
    for (const sub of subcamposDe()) {
      const div = document.createElement('div');
      div.className = 'campo';
      const label = document.createElement('label');
      label.textContent = String(sub.rotulo || sub.nome.replace(/_/g, ' '));
      div.appendChild(label);
      const atual = (valor as Record<string, unknown> | null)?.[sub.nome];
      if (sub.tipo === 'lista_textos') {
        const chips = criarChips(atual, contexto.aoMudar);
        div.appendChild(chips.elemento);
        leitores.push([sub.nome, chips.obter]);
      } else {
        const entrada = entradaDeTexto(atual, contexto.aoMudar);
        div.appendChild(entrada);
        leitores.push([sub.nome, () => entrada.value.trim()]);
      }
      wrapper.appendChild(div);
    }
    return {
      elemento: wrapper,
      obter: () => {
        const objeto: Record<string, unknown> = {};
        for (const [nome, obter] of leitores) {
          const v = obter();
          if (v === '' || v === null || v === undefined) continue;
          if (Array.isArray(v) && !v.length) continue;
          objeto[nome] = v;
        }
        return objeto;
      },
    };
  };

  let interno = montarInterno();
  const seletorTipo = (): HTMLSelectElement | null =>
    (contexto.controleDe('tipo')?.elemento as HTMLSelectElement | undefined) ?? null;
  // O `change` do campo `tipo` precisa remontar os subcampos. Ele é registrado
  // quando o `tipo` já existe — e a montagem acontece na ordem do catálogo, com
  // `tipo` antes de `dicionario` (é o que o catálogo do serviço faz).
  seletorTipo()?.addEventListener('change', () => { interno = montarInterno(); });

  return {
    elemento: wrapper,
    entrada: wrapper.querySelector('input'),
    obter: () => interno.obter(),
  };
}

/** Um `<select>` a partir de `valores`, com a opção vazia quando não é obrigatório. */
function criarSelecao(valor: unknown, opcoes: string[], obrigatorio: boolean, aoMudar: () => void): ControleDeCampo {
  const select = document.createElement('select');
  if (!obrigatorio) {
    const vazio = document.createElement('option');
    vazio.value = '';
    select.appendChild(vazio);
  }
  for (const opcao of opcoes) {
    const o = document.createElement('option');
    o.value = opcao;
    o.textContent = opcao.replace(/_/g, ' ');
    select.appendChild(o);
  }
  if (valor !== undefined && valor !== null) select.value = String(valor);
  select.addEventListener('change', aoMudar);
  return { elemento: select, entrada: select, obter: () => (select.value === '' ? undefined : select.value) };
}

/** Um interruptor sim/não: o texto à esquerda e o toggle na borda direita, como a checklist. */
function criarBooleano(valor: unknown, aoMudar: () => void): ControleDeCampo {
  const wrapper = document.createElement('div');
  wrapper.className = 'checklist checklist-unica';
  const label = document.createElement('label');
  const caixa = document.createElement('input');
  caixa.type = 'checkbox';
  caixa.checked = valor === true || valor === 'true';
  const texto = document.createElement('span');
  const atualizar = (): void => { texto.textContent = caixa.checked ? 'Sim' : 'Não'; };
  atualizar();
  caixa.addEventListener('change', () => { atualizar(); aoMudar(); });
  label.append(caixa, texto);
  wrapper.appendChild(label);
  return { elemento: wrapper, entrada: caixa, obter: () => caixa.checked };
}

/** Campo numérico solto, com o mínimo/máximo do catálogo no próprio controle. */
function criarNumero(campo: CampoCapacidade, valor: unknown, aoMudar: () => void): ControleDeCampo {
  const entrada = entradaNumerica(valor, aoMudar);
  if (campo.minimo !== null && campo.minimo !== undefined) entrada.min = String(campo.minimo);
  if (campo.maximo !== null && campo.maximo !== undefined) entrada.max = String(campo.maximo);
  if (campo.formato) entrada.placeholder = campo.formato;
  return {
    elemento: entrada,
    entrada,
    // Texto vazio é "não preenchi" (`undefined`), e não zero: o serviço aplica o
    // padrão do modelo em vez de receber um 0 que o usuário não digitou.
    obter: () => (entrada.value.trim() === ''
      ? undefined
      : (campo.tipo === 'integer' ? parseInt(entrada.value, 10) : Number(entrada.value.replace(',', '.')))),
  };
}

/**
 * Monta o controle de um campo do catálogo.
 *
 * A escolha é pelo `widget` e, na falta dele, pelo `tipo` — um catálogo antigo
 * que não declara widget nenhum ainda funciona.
 */
export function montarControle(
  campo: CampoCapacidade,
  valor: unknown,
  contexto: ContextoDosCampos,
): ControleDeCampo {
  const widget = String(campo.widget || (campo.tipo === 'number' ? 'numero' : 'texto'));
  const aoMudar = contexto.aoMudar;
  const obrigatorio = !!campo.obrigatorio;

  switch (widget) {
    case 'pares': {
      const colunas: ColunaDaGrade[] = [{ rotulo: 'x', tipo: 'numero' }, { rotulo: 'y', tipo: 'numero' }];
      return criarGrade({
        colunas,
        linhas: linhasIniciais(Array.isArray(valor) && valor.length ? valor : campo.padrao, colunas),
        rotuloLinha: '#',
      });
    }

    case 'matriz':
    case 'tabela':
    case 'lista_objetos': {
      const colunas = colunasDoCampo(campo);
      // O valor que o usuário já mexeu vence o padrão do catálogo; sem ele, a
      // grade nasce com o exemplo, que é o que ensina o formato.
      const base = Array.isArray(valor) && valor.length ? valor : campo.padrao;
      return criarGrade({
        colunas,
        linhas: linhasIniciais(base, colunas),
        rotuloLinha: '#',
        permitirColunas: widget !== 'lista_objetos',
      });
    }

    case 'lista_numerica':
      return criarListaNumerica(valor, String(campo.formato || ''), aoMudar);

    case 'lista_textos':
    case 'lista_datas':
      return criarChips(valor, aoMudar);

    case 'rotacao':
      return criarRotacao(valor, aoMudar);

    case 'intervalo':
      return criarIntervalo(valor, String(campo.formato || ''), aoMudar);

    case 'cor':
      return criarCor(valor, aoMudar);

    case 'checklist':
      return criarChecklist(opcoesDoChecklist(campo), valor, aoMudar);

    case 'dicionario':
      return criarDicionario(campo, valor, contexto);

    case 'selecao':
      return criarSelecao(valor, (campo.valores ?? []).map(String), obrigatorio, aoMudar);

    case 'booleano':
      return criarBooleano(valor, aoMudar);

    case 'numero':
      return criarNumero(campo, valor, aoMudar);

    default:
      break;
  }

  if (campo.tipo === 'boolean') return criarBooleano(valor, aoMudar);
  if (campo.tipo === 'number' || campo.tipo === 'integer') return criarNumero(campo, valor, aoMudar);
  if (Array.isArray(campo.valores) && campo.valores.length) {
    return criarSelecao(valor, campo.valores.map(String), obrigatorio, aoMudar);
  }

  const entrada = entradaDeTexto(valor, aoMudar);
  if (campo.formato) entrada.placeholder = campo.formato;
  return { elemento: entrada, entrada, obter: () => entrada.value.trim() };
}

/**
 * As colunas de uma grade de `lista_objetos`, para o `obter` virar objetos.
 *
 * Fica aqui e não em `montarControle` porque o painel precisa da MESMA lista na
 * hora de converter as linhas em `{peso, nota}` — duas listas divergiriam.
 */
export function subcamposDoCampo(campo: CampoCapacidade): Array<{ nome: string; tipo: string }> {
  const lista = Array.isArray(campo.subcampos) ? campo.subcampos : [];
  return lista.map((s) => ({ nome: String(s.nome), tipo: String(s.tipo || 'texto') }));
}

/**
 * Converte as linhas de uma grade de `lista_objetos` em objetos.
 *
 * O `obter` da grade devolve listas de listas (é o formato de `matriz`); um
 * `lista_objetos` precisa de `[{peso: 1, nota: 7}]`. A conversão é esta, e ela
 * existe para que o widget seja um só.
 */
export function objetosDaLinha(linhas: unknown, campo: CampoCapacidade): Array<Record<string, unknown>> {
  const lista = Array.isArray(linhas) ? linhas : [];
  const subcampos = Array.isArray(campo.subcampos) ? campo.subcampos : [];
  return lista
    .map((linha) => objetoDaLinha(Array.isArray(linha) ? linha : [linha], subcampos))
    .filter((o) => Object.keys(o).length > 0);
}
