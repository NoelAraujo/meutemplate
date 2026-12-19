/**
 * Painel de código ao lado da folha. A folha continua editável: digitar nela
 * reescreve o LaTeX, e digitar o LaTeX reescreve os blocos.
 * Com pastas, cada arquivo mostra só o seu trecho; `main.tex` usa `\input`.
 */
import { trechoDoCampo } from './latex-campos.mts';
import { indexar, type Local } from './latex-indice.mts';
import { entradasDoSumarioLatex, marcadoresDosBlocos } from '../latex/sumario.mts';
import { textoSimples } from '../inline.ts';
import * as st from '../state.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { abrirCadeia, fecharCadeia, medir } from '../perf.mts';
import type { BlocoEstado } from '../state.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import { pacoteDoPerfil } from '../perfis/exportacao-latex.mts';
import { alvosDoBloco, destacarNaFolha } from '../app/selecao.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import {
  ARQUIVO_BIB, ARQUIVO_PRINCIPAL, arquivoDoBloco, arquivosDeclarados, nosDoProjeto, pastasDeclaradas,
  texDoArquivo, type NoDoProjeto,
} from '../latex/arquivos.mts';
import { aplicarFonte, partirFonte, type TrechoFonte } from './modo-latex.mts';
import { idNaPosicao, indiceDeMarcadores, type PassoMarcador } from './latex-janela.mts';
import { capituloEmpilhado, definirPilhaCapitulo } from './empilhar-pretextuais.mts';
import { dobrasDaPilha, grupoTextual, type GrupoTextual } from './latex-dobras.mts';
import { criarEditorLatex, type TipoDobra } from './latex-cm.ts';
import { CITACAO_ABERTA, adicionarReferenciasDoBibtex } from './colar-bibtex.mts';

const CHAVE = 'meutemplate-modo-latex';
const CHAVE_PASTAS = 'meutemplate-latex-pastas';
/**
 * Pausas (ms) antes de sincronizar. Cada lado se ajusta ao CUSTO medido da última sincronização:
 * documento pequeno acompanha quase na hora; documento grande espera mais para não engasgar a digitação.
 */
const ESPERA_MIN_CODIGO_MS = 140;
const ESPERA_MAX_CODIGO_MS = 420;
/** A folha inteira não redesenha a cada seta: espera a repetição da tecla parar. */
const ESPERA_SELECAO_MS = 120;
/** A folha pode redesenhar a cada tecla; o código só acompanha quando ela sossega. */
const ESPERA_MIN_FOLHA_MS = 40;
const ESPERA_MAX_FOLHA_MS = 200;
const limitar = (valor: number, min: number, max: number): number => Math.min(max, Math.max(min, valor));

/** Quanto tempo a cor de "acabou de mudar" fica na folha (a mesma do destaque no código). */
const MS_DO_DESTAQUE = 3200;
const ESTILO_DESTAQUE = `
::highlight(recem-editado-codigo) { background-color: color-mix(in srgb, #f2b705 45%, transparent); }
::highlight(selecao-codigo) { background-color: color-mix(in srgb, #5267d8 32%, transparent); }
::highlight(recem-editado-codigo-fraco) { background-color: color-mix(in srgb, #f2b705 20%, transparent); }`;
/** Depois deste tempo a cor enfraquece; aos `MS_DO_DESTAQUE` ela some (o realce de texto não anima). */
const MS_ATE_ENFRAQUECER = 2000;
/** O realce de texto do navegador (CSS Custom Highlight API): pinta um trecho sem mexer no HTML da folha. */
const temRealce = (): boolean => typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';

const LETRA = /[\p{L}\p{N}]/u;
/** `candidatos`: o bloco do trecho e os que mudaram junto (ao reinterpretar o código, um trecho pode virar vários blocos). */
interface Palavra { texto: string; ocorrencia: number; ate: number; candidatos: string[] }

/** A palavra que mudou entre dois textos (o fonte do bloco, antes e depois), e a ordem dela entre as iguais. */
function palavraMudada(antes: string, depois: string): { texto: string; ocorrencia: number } | null {
  if (antes === depois || !antes) return null;
  let p = 0;
  const max = Math.min(antes.length, depois.length);
  while (p < max && antes.charCodeAt(p) === depois.charCodeAt(p)) p += 1;
  let f = 0;
  while (f < max - p && antes.charCodeAt(antes.length - 1 - f) === depois.charCodeAt(depois.length - 1 - f)) f += 1;
  let de = p;
  let ate = depois.length - f;
  if (ate <= de) return null; // só apagou: não há palavra nova para mostrar
  while (de > 0 && LETRA.test(depois[de - 1])) de -= 1;
  while (ate < depois.length && LETRA.test(depois[ate])) ate += 1;
  const bruto = depois.slice(de, ate);
  // Dentro de um comando (`\emph{...}`) fica só a parte que aparece na folha: a maior sequência de letras.
  const texto = (bruto.match(/[\p{L}\p{N}]+/gu) ?? []).sort((x, y) => y.length - x.length)[0];
  if (!texto) return null;
  const igual = new RegExp(`(?<![\\p{L}\\p{N}])${texto.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
  let ocorrencia = 0;
  for (const m of depois.matchAll(igual)) {
    if (m.index >= de) break;
    ocorrencia += 1;
  }
  return { texto, ocorrencia };
}

/** O Range da n-ésima ocorrência da palavra no texto visível do elemento. */
function rangeDaPalavra(el: Element, palavra: string, ocorrencia: number): Range | null {
  const nos: Text[] = [];
  const inicios: number[] = [];
  let tudo = '';
  const percorre = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let no = percorre.nextNode(); no; no = percorre.nextNode()) {
    nos.push(no as Text);
    inicios.push(tudo.length);
    tudo += no.nodeValue ?? '';
  }
  const igual = new RegExp(`(?<![\\p{L}\\p{N}])${palavra.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu');
  const achados = [...tudo.matchAll(igual)];
  const alvo = achados[Math.min(ocorrencia, achados.length - 1)];
  if (!alvo) return null;
  const ponto = (pos: number): [Text, number] | null => {
    for (let i = nos.length - 1; i >= 0; i -= 1) if (pos >= inicios[i]) return [nos[i], pos - inicios[i]];
    return null;
  };
  const a = ponto(alvo.index);
  const z = ponto(alvo.index + palavra.length);
  if (!a || !z) return null;
  const faixa = document.createRange();
  faixa.setStart(a[0], a[1]);
  faixa.setEnd(z[0], z[1]);
  return faixa;
}

/** O Range do trecho (espaços livres) no texto visível do elemento, na n-ésima ocorrência. */
function rangeDoTrecho(el: Element, trecho: string, ocorrencia: number): Range | null {
  const nos: Text[] = [];
  const inicios: number[] = [];
  let tudo = '';
  const percorre = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let no = percorre.nextNode(); no; no = percorre.nextNode()) {
    nos.push(no as Text);
    inicios.push(tudo.length);
    tudo += no.nodeValue ?? '';
  }
  const molde = new RegExp(trecho.split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\s+'), 'gu');
  const achados = [...tudo.matchAll(molde)];
  const alvo = achados[Math.min(ocorrencia, achados.length - 1)];
  if (!alvo) return null;
  const ponto = (pos: number, fim: boolean): [Text, number] | null => {
    for (let i = nos.length - 1; i >= 0; i -= 1) if (fim ? pos > inicios[i] : pos >= inicios[i]) return [nos[i], pos - inicios[i]];
    return null;
  };
  const a = ponto(alvo.index, false);
  const z = ponto(alvo.index + alvo[0].length, true);
  if (!a || !z) return null;
  const faixa = document.createRange();
  faixa.setStart(a[0], a[1]);
  faixa.setEnd(z[0], z[1]);
  return faixa;
}

/** Tira o que não aparece na folha (comandos, chaves, comentário) para comparar o código com o texto visível. */
const textoVisivel = (tex: string): string => tex
  .replace(/%[^\n]*/gu, ' ').replace(/\\[A-Za-z]+\*?(\[[^\]]*\])?/gu, ' ').replace(/[{}$]/gu, ' ').replace(/\s+/gu, ' ').trim();

interface Dependencias {
  renderizar: (opcoes?: { inspetor?: boolean }) => boolean | undefined;
  numeros: () => Map<string, unknown>;
  /** Repinta só a seleção (lista, inspetor, realce na folha), sem recompor as páginas. */
  mostrarSelecao: () => void;
}

export function iniciarModoLatex(deps: Dependencias): void {
  const area = document.querySelector('.app > .area');
  if (!area) return;
  if (!document.getElementById('estilo-recem-editado-codigo')) {
    const estilo = document.createElement('style');
    estilo.id = 'estilo-recem-editado-codigo';
    estilo.textContent = ESTILO_DESTAQUE;
    document.head.append(estilo);
  }

  const painel = document.createElement('aside');
  painel.className = 'painel-latex';
  painel.hidden = true;
  painel.dataset.pastas = 'sim';
  painel.innerHTML = `
    <header class="painel-latex-topo">
      <strong>LaTeX</strong>
      <span class="painel-latex-estado" role="status"></span>
      <select class="painel-latex-quebrar" aria-label="Recolher ou expandir código">
        <option value="" disabled selected>Recolher</option>
        <option value="capitulos">Recolher capítulos</option>
        <option value="secoes">Recolher seções</option>
        <option value="ambientes">Recolher ambientes</option>
        <option value="tudo">Recolher tudo</option>
        <option value="expandir">Expandir tudo</option>
      </select>
      <button type="button" class="painel-latex-pastas" aria-pressed="true">Pastas</button>
    </header>
    <div class="painel-latex-corpo">
      <nav class="painel-latex-arvore" aria-label="Projeto LaTeX">
        <div class="latex-arquivos"></div>
        <details open class="latex-lista"><summary>Problemas <span role="status"></span></summary><div></div></details>
        <details open class="latex-lista"><summary>Contorno</summary><div></div></details>
      </nav>
      <div class="painel-latex-editor"></div>
    </div>
    <div class="painel-latex-divisor" role="separator" aria-orientation="vertical" tabindex="0"
      aria-label="Ajustar a largura do código" title="Arraste para ajustar a largura do código"></div>`;
  area.before(painel);

  const estado = painel.querySelector('.painel-latex-estado')!;
  const divisor = painel.querySelector('.painel-latex-divisor')!;
  const arvore = painel.querySelector('.painel-latex-arvore')!;
  const hospedeiro = painel.querySelector<HTMLElement>('.painel-latex-editor')!;
  const botaoPastas = painel.querySelector('.painel-latex-pastas')!;
  let trechosDaFolha: TrechoFonte[] = [];
  let preambuloDaFolha = '';
  let caminhoAtual = ARQUIVO_PRINCIPAL;
  let aplicando = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timerSelecao: ReturnType<typeof setTimeout> | undefined;
  let selecaoVista: string | null = null;
  let textoMarcadores = '';
  let passos: PassoMarcador[] = [];
  let timerFolha: ReturnType<typeof setTimeout> | undefined;
  let assinaturaEscrita = '';
  let textoEscrito = '';
  let htmlArvore = '';
  /** Quanto custou a última sincronização de cada lado (ms): define a pausa seguinte. */
  /** Palavra que o código acabou de mudar em cada bloco. O redesenho troca os nós, então o realce é refeito. */
  const destacados = new Map<string, Palavra>();
  let timerDestaque: ReturnType<typeof setTimeout> | undefined;
  let custoCodigo = 0;
  let custoFolha = 0;
  let edicao: st.EdicaoFonte | undefined;
  const editor = criarEditorLatex(hospedeiro, (antes, depois) => {
    const fim = { arquivo: caminhoAtual, texto: depois.doc.toString(), cursor: depois.selection.main.head };
    if (!edicao) {
      edicao = {
        antes: { arquivo: caminhoAtual, texto: antes.doc.toString(), cursor: antes.selection.main.head },
        depois: fim,
      };
      if (!noModoColaborativo()) st.checkpoint(edicao);
    } else edicao.depois = fim;
    medir('latex.input(total)', () => {
      definirEstado('Editando…');
      agendar();
      clearTimeout(timerIndice);
      timerIndice = setTimeout(atualizarIndice, 150);
    });
  });
  // BibTeX colado entre as chaves de um \cite{}: a obra entra na bibliografia e as chaves ficam no código.
  editor.aoColarBibtex((texto, antes) => {
    const aberta = CITACAO_ABERTA.exec(antes);
    if (!aberta) return null;
    const chaves = adicionarReferenciasDoBibtex(texto);
    if (!chaves) return null;
    return (aberta[2].trim() && !/[,\s]$/u.test(aberta[2]) ? ',' : '') + chaves.join(',');
  });
  /** Leitura do texto do editor, com o mesmo nome de antes. */
  const codigo = { get value(): string { return editor.texto(); } };

  const botao = (): HTMLButtonElement | null => document.querySelector('#modo-latex');

  function definirEstado(texto: string): void {
    estado.textContent = texto;
  }

  function texCompleto(): string {
    const perfil = document.documentElement.dataset.perfilDocumento || st.doc.estilo?.id;
    return medir('latex.gerarTeX', () => gerarTeX(st.doc, deps.numeros(), pacoteDoPerfil(perfil), { marcarBlocos: true }));
  }

  function vistaDo(caminho: string, tex: string): string {
    return medir('latex.vistaDoArquivo', () => texDoArquivo(caminho, tex, st.doc.blocks, gerarBib(st.doc)));
  }

  function garantirMarcadores(): void {
    const texto = editor.texto();
    if (texto === textoMarcadores) return;
    textoMarcadores = texto;
    passos = indiceDeMarcadores(texto);
  }

  function escapar(texto: string): string {
    return texto.replace(/[&"<>]/g, (caractere) => (
      { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' }[caractere] ?? caractere
    ));
  }

  function htmlDoNo(no: NoDoProjeto): string {
    if (no.tipo === 'arquivo') {
      const atual = no.caminho === caminhoAtual ? ' aria-current="page"' : '';
      return `<button type="button" data-caminho="${escapar(no.caminho)}"${atual}>${escapar(no.nome)}</button>`;
    }
    const aberto = ' open';
    const novo = `<button type="button" class="latex-novo-arquivo" data-pasta="${escapar(no.caminho)}">novo arquivo</button>`;
    return `<details${aberto}><summary>${escapar(no.nome)}</summary>${no.filhos.map(htmlDoNo).join('')}${novo}</details>`;
  }

  function desenharArvore(): void {
    const nos = nosDoProjeto(st.doc.blocks, st.doc.extrasCabecalho);
    const html = `<div class="painel-latex-arvore-topo"><span>Projeto</span>`
      + `<button type="button" data-acao="nova-pasta">Nova pasta</button></div>${nos.map(htmlDoNo).join('')}`;
    if (html === htmlArvore) return;
    htmlArvore = html;
    arvore.querySelector('.latex-arquivos')!.innerHTML = html;
  }

  function escreverDaFolha(rolarParaSelecao: boolean): void {
    const arquivoAntes = caminhoAtual;
    const assinatura = assinaturaDaFolha();
    const seguir = rolarParaSelecao && !!st.selecao && st.selecao !== selecaoVista && !editor.temFoco();
    if (!seguir && assinatura === assinaturaEscrita && codigo.value === textoEscrito) {
      medir('latex.folha→codigo(pulado)', () => undefined);
      return;
    }
    medir('latex.folha→codigo', () => escreverDaFolhaSemMedida(rolarParaSelecao));
    assinaturaEscrita = arquivoAntes === caminhoAtual ? assinatura : assinaturaDaFolha();
    textoEscrito = codigo.value;
  }

  /** Tudo de que o `.tex` depende. Barato de montar: evita gerar o LaTeX à toa. */
  function assinaturaDaFolha(): string {
    const perfil = document.documentElement.dataset.perfilDocumento || st.doc.estilo?.id || '';
    return `${perfil}|${caminhoAtual}|${JSON.stringify([
      st.doc.blocks, st.doc.estilo, st.doc.extrasCabecalho, st.doc.nocite, st.doc.literal, st.doc.metadadosAcademicos,
    ])}`;
  }

  function escreverDaFolhaSemMedida(rolarParaSelecao: boolean): void {
    let tex = '';
    try { tex = texCompleto(); }
    catch (erro) {
      definirEstado(erro instanceof Error ? erro.message : 'Não consegui gerar o LaTeX.');
      return;
    }
    const seguirSelecao = rolarParaSelecao && !!st.selecao && st.selecao !== selecaoVista
      && !editor.temFoco();
    if (seguirSelecao) {
      const bloco = st.doc.blocks.find((item) => item.id === st.selecao);
      const destino = bloco ? arquivoDoBloco(bloco) : caminhoAtual;
      if (destino.endsWith('.tex')) caminhoAtual = destino;
      selecaoVista = st.selecao;
    }
    const troca = arquivoDobras !== caminhoAtual;
    if (troca && arquivoDobras) {
      salvas.set(arquivoDobras, editor.linhasDobradas());
      editor.dobrar('limpar');
    }
    arquivoDobras = caminhoAtual;
    const vista = vistaDo(caminhoAtual, tex);
    const partida = medir('latex.partirFonte', () => partirFonte(caminhoAtual === ARQUIVO_PRINCIPAL ? vista : tex));
    trechosDaFolha = caminhoAtual.endsWith('.bib') ? [] : medir('latex.partirFonte', () => partirFonte(vista).trechos);
    preambuloDaFolha = caminhoAtual === ARQUIVO_PRINCIPAL ? partida.preambulo : '';
    if (codigo.value !== vista) medir('latex.escreverCodigo', () => editor.definirTexto(vista));
    medir('latex.arvore', desenharArvore);
    fontes.clear();
    const caminhos = new Set([ARQUIVO_PRINCIPAL, ...st.doc.blocks.map(b => arquivoDoBloco(b))]);
    const bib = gerarBib(st.doc);
    for (const caminho of caminhos) {
      if (caminho.endsWith('.tex')) fontes.set(caminho, caminho === caminhoAtual ? vista : texDoArquivo(caminho, tex, st.doc.blocks, bib));
    }
    if (!caminhoAtual.endsWith('.bib')) fontes.set(ARQUIVO_BIB, bib);
    atualizarIndice();
    if (troca) {
      const linhas = salvas.get(caminhoAtual);
      if (linhas) editor.dobrar(new Map(linhas.map(n => [n, true])));
      else if (modoDobras) editor.dobrar(modoDobras);
    }
    aplicarPilhas();
    if (seguirSelecao && caminhoAtual.endsWith('.tex')) {
      const marca = `% meutemplate:bloco id=${st.selecao}`;
      const posicao = codigo.value.indexOf(marca);
      if (posicao >= 0) {
        editor.rolarParaPosicao(posicao);
      }
    }
    if (!estado.textContent?.startsWith('Não')) definirEstado('');
  }

  function ligado(): boolean {
    return document.documentElement.dataset.modoLatex === 'sim';
  }

  function carimbarNovos(blocks: BlocoEstado[]): BlocoEstado[] {
    if (caminhoAtual === ARQUIVO_PRINCIPAL || !caminhoAtual.endsWith('.tex')) return blocks;
    const conhecidos = new Set(st.doc.blocks.map((bloco) => bloco.id));
    return blocks.map((bloco) => (conhecidos.has(bloco.id) || bloco.arquivo ? bloco : { ...bloco, arquivo: caminhoAtual }));
  }

  function aplicarBibliografia(): void {
    const pedacos = codigo.value.split(/\n(?=@)/u).map((pedaco) => pedaco.trim()).filter((pedaco) => pedaco.startsWith('@'));
    if (!pedacos.length) {
      definirEstado(codigo.value.trim() ? 'Não reconheci entradas BibTeX. A folha não foi alterada.' : '');
      return;
    }
    const porChave = new Map<string, number>();
    st.doc.blocks.forEach((bloco, indice) => {
      if (bloco.tipo !== 'referencia') return;
      const chave = String(bloco.dados.chave || '');
      if (chave) porChave.set(chave, indice);
    });
    const proximos = st.doc.blocks.map((bloco) => ({
      ...bloco,
      dados: { ...bloco.dados },
    }));
    const avisos: string[] = [];
    let mudou = false;
    for (const pedaco of pedacos) {
      const entrada = analisarBibTeX(pedaco);
      if (!entrada) {
        avisos.push('Uma entrada BibTeX ficou incompleta.');
        continue;
      }
      const indice = porChave.get(entrada.chave);
      if (indice === undefined) {
        avisos.push(`A chave ${entrada.chave} não está na folha.`);
        continue;
      }
      const lidos = dadosDaEntradaBibTeX(entrada);
      if (!lidos) continue;
      const dados = { ...proximos[indice].dados, ...lidos, bibtex: pedaco.trim() };
      if (JSON.stringify(dados) === JSON.stringify(proximos[indice].dados)) continue;
      proximos[indice] = { ...proximos[indice], dados };
      mudou = true;
    }
    definirEstado(avisos.join(' '));
    if (!mudou) return;
    aplicando = true;
    try {
      st.aplicarBlocos(proximos, { selecao: st.selecao, semHistorico: true });
      deps.renderizar({ inspetor: true });
    } finally {
      aplicando = false;
    }
  }

  /** Refaz o realce das palavras que o código mudou (forte, depois fraco, depois nada). */
  function pintarDestaques(): void {
    if (!temRealce()) return;
    const agora = Date.now();
    const fortes: Range[] = [];
    const fracos: Range[] = [];
    for (const [id, palavra] of destacados) {
      if (palavra.ate <= agora) { destacados.delete(id); continue; }
      const faixa = palavra.candidatos.flatMap((candidato) => alvosDoBloco(candidato))
        .map((el) => rangeDaPalavra(el, palavra.texto, palavra.ocorrencia)).find((r) => r !== null);
      if (faixa) (palavra.ate - agora > MS_DO_DESTAQUE - MS_ATE_ENFRAQUECER ? fortes : fracos).push(faixa);
    }
    CSS.highlights.set('recem-editado-codigo', new Highlight(...fortes));
    CSS.highlights.set('recem-editado-codigo-fraco', new Highlight(...fracos));
    if (destacados.size) {
      if (timerDestaque) clearTimeout(timerDestaque);
      timerDestaque = setTimeout(pintarDestaques, 400);
    }
  }

  function aplicarPainel(): void {
    edicao = undefined;
    abrirCadeia();
    const inicio = performance.now();
    try { medir('latex.codigo→folha', aplicarPainelSemMedida); }
    finally { fecharCadeia('codigo→folha'); custoCodigo = performance.now() - inicio; }
  }

  function aplicarPainelSemMedida(): void {
    if (caminhoAtual.endsWith('.bib')) {
      aplicarBibliografia();
      return;
    }
    const partida = medir('latex.partirFonte', () => partirFonte(codigo.value));
    const avisos: string[] = [];
    if (preambuloDaFolha && partida.preambulo.trim() !== preambuloDaFolha.trim()) {
      avisos.push('O preâmbulo não muda o modelo da folha.');
    }
    const resultado = medir('latex.aplicarFonte', () => aplicarFonte(st.doc.blocks, trechosDaFolha, partida.trechos, st.novoIdBloco));
    avisos.push(...resultado.avisos);
    definirEstado(avisos.join(' '));
    if (!resultado.mudou) return;
    // Só destaca o que o usuário MUDOU no código: o texto do trecho de cada bloco, antes e depois.
    const textoAntes = new Map(trechosDaFolha.filter((t) => t.tipo === 'bloco' && t.id).map((t) => [t.id!, t.texto.trim()]));
    const palavrasEditadas = new Map<string, { texto: string; ocorrencia: number }>();
    for (const t of partida.trechos) {
      if (t.tipo !== 'bloco' || !t.id) continue;
      const mudada = palavraMudada(textoAntes.get(t.id) ?? '', t.texto.trim());
      if (mudada) palavrasEditadas.set(t.id, mudada);
    }
    const blocosAntes = new Map(st.doc.blocks.map((bloco) => [bloco.id, `${bloco.tipo}|${JSON.stringify(bloco.dados)}`]));
    aplicando = true;
    try {
      medir('latex.aplicarBlocos', () => st.aplicarBlocos(carimbarNovos(resultado.blocks), { selecao: st.selecao, semHistorico: true }));
      // Compare a próxima edição com o último texto aplicado. Apagar uma
      // inserção pode devolver exatamente o texto original do arquivo.
      const mudaram = st.doc.blocks.filter((bloco) => blocosAntes.get(bloco.id) !== `${bloco.tipo}|${JSON.stringify(bloco.dados)}`).map((bloco) => bloco.id);
      const alterados = new Set(mudaram);
      const aplicados = new Map(partida.trechos.filter(t => t.id && alterados.has(t.id)).map(t => [t.id, t]));
      trechosDaFolha = trechosDaFolha.map(t => aplicados.get(t.id) ?? t);
      for (const [id, palavra] of palavrasEditadas) destacados.set(id, { ...palavra, ate: Date.now() + MS_DO_DESTAQUE, candidatos: [id, ...mudaram] });
      medir('app.renderizar(total)', () => deps.renderizar({ inspetor: true }));
    } finally {
      aplicando = false;
    }
    pintarDestaques();
  }

  function agendar(): void {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      aplicarPainel();
    }, limitar(custoCodigo * 1.2, ESPERA_MIN_CODIGO_MS, ESPERA_MAX_CODIGO_MS));
  }

  function idNoCursor(): string | null {
    garantirMarcadores();
    return idNaPosicao(passos, editor.cursor());
  }

  function mostrarSelecaoNaFolha(): void {
    const id = st.selecao;
    if (!id || !ligado()) return;
    // Selecionar não muda a composição: repintar o realce basta (e não recompõe as folhas).
    medir('latex.mostrarSelecao', () => deps.mostrarSelecao());
    if (alvosDoBloco(id)[0]) destacarNaFolha(id);
  }

  function selecionarDoCursor(imediato: boolean): void {
    const id = idNoCursor();
    if (!id || id === st.selecao || !st.doc.blocks.some((bloco) => bloco.id === id)) return;
    selecaoVista = id;
    st.selecionar(id);
    if (timerSelecao) {
      clearTimeout(timerSelecao);
      timerSelecao = undefined;
    }
    if (imediato) {
      mostrarSelecaoNaFolha();
      return;
    }
    timerSelecao = setTimeout(() => {
      timerSelecao = undefined;
      mostrarSelecaoNaFolha();
    }, ESPERA_SELECAO_MS);
  }

  function guardarPastas(pastas: string[], arquivos: string[]): void {
    st.checkpoint();
    st.doc.extrasCabecalho = { ...st.doc.extrasCabecalho, latexPastas: pastas, latexArquivos: arquivos };
    st.agendarSalvar();
    desenharArvore();
  }

  function nomeValido(nome: string): boolean {
    return /^[A-Za-z0-9][A-Za-z0-9_-]*$/u.test(nome);
  }

  function criarPasta(): void {
    const nome = window.prompt('Nome da pasta', 'notas')?.trim() ?? '';
    if (!nome) return;
    if (!nomeValido(nome)) {
      definirEstado('Use letras, números, hífen ou sublinhado no nome da pasta.');
      return;
    }
    const pastas = pastasDeclaradas(st.doc.extrasCabecalho);
    if (pastas.includes(nome)) {
      definirEstado('Essa pasta já existe.');
      return;
    }
    guardarPastas([...pastas, nome], arquivosDeclarados(st.doc.extrasCabecalho));
    definirEstado('');
  }

  function criarArquivo(pasta: string): void {
    const nome = window.prompt(`Nome do arquivo em ${pasta}`, 'notas.tex')?.trim() ?? '';
    if (!nome) return;
    const base = nome.endsWith('.tex') || nome.endsWith('.bib') ? nome : `${nome}.tex`;
    const caminho = `${pasta}/${base}`;
    if (arquivoDoBloco({ arquivo: caminho }) !== caminho) {
      definirEstado('O arquivo precisa de um nome simples e terminar em .tex ou .bib.');
      return;
    }
    if (st.doc.blocks.some((bloco) => arquivoDoBloco(bloco) === caminho) || arquivosDeclarados(st.doc.extrasCabecalho).includes(caminho)) {
      caminhoAtual = caminho;
      escreverDaFolha(false);
      editor.focar();
      return;
    }
    guardarPastas(pastasDeclaradas(st.doc.extrasCabecalho), [...arquivosDeclarados(st.doc.extrasCabecalho), caminho]);
    caminhoAtual = caminho;
    escreverDaFolha(false);
    editor.focar();
  }

  function alternarPastas(proximo = painel.dataset.pastas !== 'sim'): void {
    painel.dataset.pastas = proximo ? 'sim' : 'nao';
    botaoPastas.setAttribute('aria-pressed', String(proximo));
    try { localStorage.setItem(CHAVE_PASTAS, proximo ? 'sim' : 'nao'); } catch { /* armazenamento fechado */ }
  }

  function alternar(proximo = !ligado(), focar = true): void {
    document.documentElement.dataset.modoLatex = proximo ? 'sim' : 'nao';
    painel.hidden = !proximo;
    const controle = botao();
    controle?.setAttribute('aria-checked', String(proximo));
    controle?.setAttribute('aria-pressed', String(proximo));
    const valor = document.getElementById('valor-modo-latex');
    if (valor) valor.textContent = proximo ? 'Ligado' : 'Desligado';
    try { localStorage.setItem(CHAVE, proximo ? 'sim' : 'nao'); } catch { /* navegador fechou o armazenamento */ }
    if (proximo) {
      escreverDaFolha(true);
      if (focar) editor.focar();
    }
    document.dispatchEvent(new Event('artbook:historico'));
  }

  const fontes = new Map<string, string>();
  let indice = indexar(fontes);
  let timerIndice: ReturnType<typeof setTimeout> | undefined;
  const listas = arvore.querySelectorAll('.latex-lista');

  const gruposFechados = new Set<string>();
  const salvas = new Map<string, number[]>();
  let arquivoDobras = '';
  let modoDobras: TipoDobra | undefined;
  const menuDobras = painel.querySelector<HTMLSelectElement>('.painel-latex-quebrar')!;
  const sincronizar = document.getElementById('sincronizar-empilhamento');
  const chaveSync = 'meutemplate-sincronizar-empilhamento';
  let sync = localStorage.getItem(chaveSync) !== 'nao';
  function mostrarSync(): void {
    sincronizar?.setAttribute('aria-checked', String(sync));
    sincronizar?.setAttribute('aria-pressed', String(sync));
    const valor = document.getElementById('valor-sincronizar-empilhamento');
    if (valor) valor.textContent = sync ? 'Ligado' : 'Desligado';
  }
  const botoesTextuais = {
    pretextuais: document.getElementById('empilhar-pretextuais'),
    postextuais: document.getElementById('empilhar-pos-textuais'),
  };
  function alternarGrupo(grupo: GrupoTextual, fechar: boolean): void {
    const botao = botoesTextuais[grupo];
    if (botao && !botao.hidden && (botao.getAttribute('aria-checked') === 'true') !== fechar) botao.click();
  }
  function aplicarPilhas(): void {
    if (!sync || !ligado() || caminhoAtual.endsWith('.bib')) return;
    // Uma figura pode flutuar para a folha seguinte e uma lista pode
    // ocupar as duas. A ordem dos blocos sozinha não define a quebra.
    const ocultos = new Map<string, string>();
    const paginas = document.getElementById('paginas');
    for (const primeira of paginas?.querySelectorAll('.papel[data-pilha-quantidade]') ?? []) {
      const capitulo = primeira.querySelector<HTMLElement>('.capitulo[data-id]')?.dataset.id;
      if (!capitulo || !primeira.querySelector('.capitulos-leque')) continue;
      const visiveis = new Set([...primeira.querySelectorAll<HTMLElement>('[data-id]')].map(el => el.dataset.id));
      let outra = primeira.nextElementSibling;
      while (outra?.classList.contains('capitulo-empilhada-oculta')) {
        for (const el of outra.querySelectorAll<HTMLElement>('[data-id]')) {
          const id = el.dataset.id;
          if (id && !visiveis.has(id)) ocultos.set(id, capitulo);
        }
        outra = outra.nextElementSibling;
      }
    }
    // Substitui as dobras de título pelas faixas das páginas recolhidas.
    const linhas = new Map<number, boolean>();
    for (const item of indice.contorno) {
      if (item.arquivo === caminhoAtual && item.nivel === 0) linhas.set(item.linha, false);
    }
    codigo.value.split('\n').forEach((texto, i) => {
      if (grupoTextual(texto)) linhas.set(i + 1, false);
    });
    editor.dobrar(linhas);
    const raiz = document.documentElement;
    editor.sincronizarDobras(dobrasDaPilha(codigo.value, ocultos,
      raiz.hasAttribute('data-pretextuais-empilhados'), raiz.hasAttribute('data-postextuais-empilhados'),
      !!paginas?.querySelector('.papel[data-pilha-quantidade] .capitulo-referencias')));
  }
  mostrarSync();
  sincronizar?.addEventListener('click', () => {
    sync = !sync;
    try { localStorage.setItem(chaveSync, sync ? 'sim' : 'nao'); } catch { /* preferência da sessão */ }
    mostrarSync();
    if (!sync) editor.sincronizarDobras([]);
    aplicarPilhas();
  });
  document.addEventListener('artbook:pilhas-capitulos', aplicarPilhas);
  // A pilha pode mudar durante uma transação do CodeMirror.
  document.addEventListener('artbook:pilhas-textuais', () => {
    if (sync && ligado()) queueMicrotask(aplicarPilhas);
  });
  editor.aoDobrar((pos, fechada, grupo, capitulo) => {
    if (!sync) return;
    if (capitulo) {
      definirPilhaCapitulo(false, capitulo);
      return;
    }
    if (grupo) {
      const empilhado = botoesTextuais[grupo]?.getAttribute('aria-checked') === 'true';
      alternarGrupo(grupo, fechada && !empilhado);
      queueMicrotask(aplicarPilhas);
      return;
    }
    garantirMarcadores();
    const id = idNaPosicao(passos, pos);
    if (id) definirPilhaCapitulo(fechada && !capituloEmpilhado(id), id);
    queueMicrotask(aplicarPilhas);
  });
  menuDobras.addEventListener('change', () => {
    modoDobras = menuDobras.value as TipoDobra;
    menuDobras.value = '';
    salvas.clear();
    if (sync) definirPilhaCapitulo(modoDobras === 'capitulos' || modoDobras === 'tudo');
    if (sync && (modoDobras === 'tudo' || modoDobras === 'expandir')) {
      alternarGrupo('pretextuais', modoDobras === 'tudo');
      alternarGrupo('postextuais', modoDobras === 'tudo');
    }
    editor.dobrar(modoDobras);
    aplicarPilhas();
  });

  function abrirArquivo(caminho: string): void {
    if (caminho === caminhoAtual) return;
    concluirEdicao();
    caminhoAtual = caminho;
    escreverDaFolha(false);
  }

  function ir(local: Local): void {
    ignorarFolha = ignorarCodigo = performance.now() + 700;
    abrirArquivo(local.arquivo);
    editor.ir(local.pos);
    selecionarDoCursor(true);
  }

  /** Contorno do documento posicional: os títulos vieram do parser e apontam para o bloco no .tex gerado. */
  type ItemContorno = Local & { texto: string; nivel: number };
  function contornoDoDocumento(): ItemContorno[] {
    const originais: ItemContorno[] = indice.contorno;
    if (!st.doc.metadadosAcademicos?.folhasLatex) return originais;
    const entradas = entradasDoSumarioLatex(st.doc.metadadosAcademicos, st.doc.blocks);
    if (!entradas.length) return originais;
    const marcadores = marcadoresDosBlocos(fontes);
    const ordemDosArquivos = new Map([...fontes.keys()].map((arquivo, i) => [arquivo, i]));
    const extras: ItemContorno[] = [];
    for (const entrada of entradas) {
      if (!entrada.blocoId) continue;
      const local = marcadores.get(entrada.blocoId);
      if (!local) continue;
      extras.push({
        ...local,
        texto: textoSimples(entrada.titulo) || '(sem título)',
        nivel: Math.max(0, entrada.nivel - 1),
      });
    }
    if (!extras.length) return originais;
    return [...originais, ...extras].sort((a, b) =>
      (ordemDosArquivos.get(a.arquivo) ?? Number.MAX_SAFE_INTEGER)
      - (ordemDosArquivos.get(b.arquivo) ?? Number.MAX_SAFE_INTEGER)
      || a.pos - b.pos);
  }

  function atualizarIndice(): void {
    clearTimeout(timerIndice);
    fontes.set(caminhoAtual, codigo.value);
    indice = indexar(fontes);
    const contorno = contornoDoDocumento();
    listas[0].querySelector('span')!.textContent = String(indice.problemas.length);
    [indice.problemas, contorno].forEach((itens, i) => {
      const caixa = listas[i].querySelector('div')!;
      const pais: { nivel: number; fechado: boolean }[] = [];
      const botoes = itens.map((item, indiceItem) => {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = item.texto;
        botao.title = item.arquivo + ' · linha ' + item.linha;
        botao.style.paddingLeft = (6 + item.nivel * 9) + 'px';
        if (!i) {
          const origem = document.createElement('small');
          origem.textContent = botao.title;
          botao.append(origem);
        }
        botao.onclick = () => ir(item);
        if (!i) return botao;
        while (pais.length && pais[pais.length - 1].nivel >= item.nivel) pais.pop();
        const linha = document.createElement('div');
        linha.className = 'latex-contorno-linha';
        linha.hidden = pais.some(p => p.fechado);
        linha.style.paddingLeft = (pais.length * 10) + 'px';
        botao.style.paddingLeft = '2px';
        if (itens[indiceItem + 1]?.nivel > item.nivel) {
          const chave = item.arquivo + '/' + item.nivel + '/' + item.texto;
          const fechado = gruposFechados.has(chave);
          pais.push({ nivel: item.nivel, fechado });
          const seta = document.createElement('button');
          seta.type = 'button';
          seta.textContent = fechado ? '▸' : '▾';
          seta.setAttribute('aria-expanded', String(!fechado));
          seta.setAttribute('aria-label', (fechado ? 'Expandir ' : 'Recolher ') + item.texto);
          seta.onclick = () => {
            if (fechado) gruposFechados.delete(chave);
            else gruposFechados.add(chave);
            atualizarIndice();
            caixa.children[indiceItem]?.querySelector('button')?.focus({ preventScroll: true });
          };
          linha.append(seta);
        } else botao.style.marginLeft = '18px';
        linha.append(botao);
        return linha;
      });
      caixa.replaceChildren(...botoes);
      if (!itens.length) caixa.textContent = i ? 'Sem seções' : 'Nenhum aviso';
    });
  }

  editor.aoSeguir(pos => {
    if (fontes.get(caminhoAtual) !== codigo.value) atualizarIndice();
    const local = indice.resolver(caminhoAtual, pos);
    if (local) ir(local);
  });

  // Ignora o evento de retorno da rolagem programática.
  let ignorarFolha = 0;
  let ignorarCodigo = 0;
  editor.aoRolar(pos => {
    if (!ligado() || performance.now() < ignorarCodigo || caminhoAtual.endsWith('.bib')) return;
    garantirMarcadores();
    const id = idNaPosicao(passos, pos);
    ultimoBloco = id || '';
    const alvo = id && alvosDoBloco(id)[0];
    if (!alvo) return;
    const delta = alvo.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientHeight / 3;
    if (Math.abs(delta) < 2) return;
    ignorarFolha = performance.now() + 120;
    area.scrollTop += delta;
  });
  let quadro = 0;
  let ultimoBloco = '';
  let gestoFolha = 0;
  const iniciarRolagemFolha = () => {
    ignorarFolha = 0;
    gestoFolha = performance.now() + 600;
  };
  area.addEventListener('wheel', iniciarRolagemFolha, { passive: true });
  area.addEventListener('touchmove', iniciarRolagemFolha, { passive: true });
  area.addEventListener('pointerdown', e => {
    // Ao mudar a altura da pilha a folha pode rolar sem intenção de trocar de arquivo.
    if (e.target instanceof Element && e.target.closest('.pilha-capitulo-controle')) {
      ignorarFolha = ignorarCodigo = performance.now() + 900;
      gestoFolha = 0;
    } else iniciarRolagemFolha();
  });
  hospedeiro.addEventListener('wheel', () => {
    gestoFolha = ignorarCodigo = 0;
    ultimoBloco = '';
  }, { passive: true });
  area.addEventListener('scroll', () => {
    if (!ligado() || quadro || performance.now() < ignorarFolha || caminhoAtual.endsWith('.bib')) return;
    quadro = requestAnimationFrame(() => {
      quadro = 0;
      if (!ligado() || performance.now() < ignorarFolha) return;
      const y = area.getBoundingClientRect().top + area.clientHeight / 3;
      let menor = Infinity;
      let id = '';
      // Busca a página antes de medir blocos para limitar o custo por quadro.
      const paginas = area.querySelectorAll('.papel:not(.pretextual-empilhada-oculta, .capitulo-empilhada-oculta, .postextual-empilhada-oculta)');
      let inicio = 0;
      let fim = paginas.length - 1;
      while (inicio < fim) {
        const meio = (inicio + fim) >> 1;
        if (paginas[meio].getBoundingClientRect().bottom < y) inicio = meio + 1;
        else fim = meio;
      }
      const pagina = paginas[inicio] ?? area;
      for (const bloco of pagina.querySelectorAll<HTMLElement>('[data-id][data-nome]')) {
        const r = bloco.getBoundingClientRect();
        if (!r.height) continue;
        const distancia = Math.max(r.top - y, y - r.bottom, 0);
        if (distancia < menor) {
          menor = distancia;
          id = bloco.dataset.id || '';
          if (!menor) break;
        }
      }
      if (!id || id === ultimoBloco) return;
      garantirMarcadores();
      let passo = passos.find(p => p.id === id);
      if (!passo && !timer && !estado.textContent && (performance.now() < gestoFolha || !editor.temFoco())) {
        const bloco = st.doc.blocks.find(b => b.id === id);
        const caminho = bloco && arquivoDoBloco(bloco);
        if (caminho && caminho !== caminhoAtual && caminho.endsWith('.tex')) {
          ignorarCodigo = performance.now() + 160;
          abrirArquivo(caminho);
          garantirMarcadores();
          passo = passos.find(p => p.id === id);
        }
      }
      if (!passo) return;
      ultimoBloco = id;
      ignorarCodigo = performance.now() + 160;
      editor.rolarParaPosicao(passo.fim + 1);
    });
  });

  editor.aoAndarCursor((mouse) => selecionarDoCursor(mouse));
  function concluirEdicao(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
    aplicarPainel();
  }

  document.addEventListener('artbook:antes-historico', concluirEdicao);
  document.addEventListener('artbook:restaurar-fonte', evento => {
    clearTimeout(timerFolha);
    clearTimeout(timerSelecao);
    if (!ligado()) return;
    const fonte = (evento as CustomEvent<st.FonteHistorico | undefined>).detail;
    if (fonte) caminhoAtual = fonte.arquivo;
    definirEstado('');
    assinaturaEscrita = '';
    escreverDaFolha(false);
    if (fonte) {
      editor.definirTexto(fonte.texto);
      textoEscrito = fonte.texto;
      atualizarIndice();
      if (editor.temFoco()) editor.ir(fonte.cursor);
    }
  });
  editor.aoPerderFoco(() => {
    concluirEdicao();
    setTimeout(() => {
      if (!painel.contains(document.activeElement) && !estado.textContent && !timer) escreverDaFolha(false);
    }, 0);
  });

  arvore.addEventListener('click', (evento) => {
    const alvo = evento.target instanceof Element ? evento.target : null;
    if (!alvo) return;
    if (alvo.closest('[data-acao="nova-pasta"]')) {
      criarPasta();
      return;
    }
    const novo = alvo.closest('[data-pasta]');
    if (novo instanceof HTMLElement && novo.dataset.pasta) {
      criarArquivo(novo.dataset.pasta);
      return;
    }
    const arquivo = alvo.closest('[data-caminho]');
    if (!(arquivo instanceof HTMLElement) || !arquivo.dataset.caminho || arquivo.dataset.caminho === caminhoAtual) return;
    abrirArquivo(arquivo.dataset.caminho);
    editor.focar();
  });
  botaoPastas.addEventListener('click', () => alternarPastas());

  divisor.addEventListener('pointerdown', (evento) => {
    if (!(evento instanceof PointerEvent) || evento.button !== 0) return;
    evento.preventDefault();
    const app = painel.parentElement;
    if (!app) return;
    divisor.setPointerCapture(evento.pointerId);
    const mover = (atual: Event): void => {
      if (!(atual instanceof PointerEvent)) return;
      const rect = app.getBoundingClientRect();
      const trilho = app.querySelector('.trilho-foco')?.getBoundingClientRect().width ?? 0;
      const esquerdo = document.documentElement.dataset.painelEsq === 'recolhido'
        ? 0 : (app.querySelector('.painel-esq')?.getBoundingClientRect().width ?? 0);
      const disponivel = rect.width - trilho - esquerdo;
      const largura = Math.min(Math.max(atual.clientX - rect.left - trilho - esquerdo, 280), disponivel * 0.72);
      app.style.setProperty('--latex-col', `${Math.round(largura)}px`);
    };
    const soltar = (): void => {
      divisor.removeEventListener('pointermove', mover);
      divisor.removeEventListener('pointerup', soltar);
    };
    divisor.addEventListener('pointermove', mover);
    divisor.addEventListener('pointerup', soltar);
  });

  document.addEventListener('click', (evento) => {
    const alvo = evento.target instanceof Element ? evento.target.closest('#modo-latex') : null;
    if (!alvo) return;
    evento.preventDefault();
    alternar();
  });

  /**
   * Texto selecionado na folha → trecho equivalente no código. Procura o texto (espaços livres) dentro
   * do bloco, na mesma ordem de ocorrência que tem na folha. Se a seleção atravessa formatação
   * (`\\emph{…}`) e o texto não aparece contínuo no código, não marca nada.
   */
  let timerSelecaoFolha: ReturnType<typeof setTimeout> | undefined;
  function destacarCampoInicial(campo: HTMLElement, faixa: Range): void {
    const bloco = st.doc.blocks.find(b => b.id === campo.dataset.id);
    if (!bloco || !campo.contains(faixa.endContainer)) {
      editor.destacarSelecao(null);
      return;
    }
    const antes = document.createRange();
    antes.selectNodeContents(campo);
    antes.setEnd(faixa.startContainer, faixa.startOffset);
    const inicio = antes.toString().length;
    const fim = inicio + faixa.toString().length;
    const valor = campo.textContent ?? '';
    ignorarCodigo = performance.now() + 250;
    abrirArquivo(arquivoDoBloco(bloco));
    const fonte = codigo.value;
    const marca = '% meutemplate:bloco id=' + bloco.id + '\n';
    const pos = fonte.indexOf(marca);
    const de = pos + marca.length;
    const ate = fonte.indexOf('% meutemplate:fim id=' + bloco.id, de);
    const alvo = pos >= 0 && ate >= de ? trechoDoCampo(fonte.slice(de, ate), valor, inicio, fim) : null;
    editor.destacarSelecao(alvo && { de: de + alvo.de, ate: de + alvo.ate });
  }

  function espelharSelecaoDaFolha(): void {
    timerSelecaoFolha = undefined;
    if (!ligado() || editor.temFoco()) return;
    const sel = document.getSelection();
    const noArea = !!area && !!sel && sel.rangeCount > 0 && area.contains(sel.anchorNode) && area.contains(sel.focusNode);
    const faixa = noArea ? sel!.getRangeAt(0) : null;
    const alvo = faixa?.startContainer instanceof Element ? faixa.startContainer : faixa?.startContainer.parentElement;
    const campo = alvo?.closest<HTMLElement>('.papel-pretextual [data-pretextual-direct]');
    if (campo && faixa && (!faixa.collapsed || campo.contains(document.activeElement))) {
      destacarCampoInicial(campo, faixa);
      return;
    }
    const el = alvo?.closest('[data-id][data-nome]');
    const id = el?.getAttribute('data-id');
    const texto = faixa ? faixa.toString().replace(/\s+/gu, ' ').trim() : '';
    if (!faixa || !el || !id || !texto) { editor.destacarSelecao(null); return; }
    const codigoTodo = codigo.value;
    const ini = codigoTodo.indexOf(`% meutemplate:bloco id=${id}`);
    if (ini < 0) { editor.destacarSelecao(null); return; }
    const fimMarca = codigoTodo.indexOf(`% meutemplate:fim id=${id}`, ini);
    const regiao = codigoTodo.slice(ini, fimMarca < 0 ? undefined : fimMarca);
    const molde = new RegExp(texto.split(' ').map((p) => p.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')).join('\\s+'), 'gu');
    const antes = document.createRange();
    antes.setStart(el, 0);
    antes.setEnd(faixa.startContainer, faixa.startOffset);
    const anteriores = [...antes.toString().replace(/\s+/gu, ' ').matchAll(new RegExp(texto.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'gu'))].length;
    const achados = [...regiao.matchAll(molde)];
    const achado = achados[Math.min(anteriores, achados.length - 1)];
    if (!achado) { editor.destacarSelecao(null); return; }
    editor.destacarSelecao({ de: ini + achado.index, ate: ini + achado.index + achado[0].length });
  }
  /** Seleção no código → mesmo trecho pintado na folha. */
  function espelharSelecaoDoCodigo(de: number, ate: number): void {
    if (!temRealce()) return;
    const limpar = (): void => { CSS.highlights.delete('selecao-codigo'); };
    if (!ligado() || de === ate) { limpar(); return; }
    garantirMarcadores();
    const id = idNaPosicao(passos, de);
    const bruto = codigo.value.slice(de, ate);
    const trecho = textoVisivel(bruto);
    const el = id ? alvosDoBloco(id)[0] : undefined;
    if (!id || !el || !trecho) { limpar(); return; }
    const marca = codigo.value.indexOf(`% meutemplate:bloco id=${id}`);
    if (el.closest('.papel-pretextual')) {
      const fonte = codigo.value;
      const correspondentes: Range[] = [];
      for (const pagina of alvosDoBloco(id)) {
        for (const campo of pagina.querySelectorAll('[data-pretextual-direct]')) {
          const valor = campo.textContent ?? '';
          if (!valor.trim() || !valor.replace(/\s+/gu, ' ').includes(trecho)) continue;
          const local = trechoDoCampo(fonte, valor, 0, valor.length);
          if (!local || de < local.de || ate > local.ate) continue;
          const ordem = textoVisivel(fonte.slice(local.de, de)).split(trecho).length - 1;
          const faixa = rangeDoTrecho(campo, trecho, ordem);
          if (faixa) correspondentes.push(faixa);
        }
      }
      if (correspondentes.length) {
        CSS.highlights.set('selecao-codigo', new Highlight(...correspondentes));
        const visivel = correspondentes.find(r => r.getBoundingClientRect().height);
        if (visivel && area) {
          const r = visivel.getBoundingClientRect();
          const caixa = area.getBoundingClientRect();
          if (r.top < caixa.top || r.bottom > caixa.bottom) {
            ignorarFolha = performance.now() + 250;
            area.scrollTop += r.top - caixa.top - caixa.height / 3;
          }
        }
        return;
      }
    }
    const antes = textoVisivel(codigo.value.slice(Math.max(0, marca), de));
    const anteriores = antes ? antes.split(trecho).length - 1 : 0;
    const faixas = alvosDoBloco(id).map((alvo) => rangeDoTrecho(alvo, trecho, anteriores)).filter((r): r is Range => r !== null);
    if (!faixas.length) { limpar(); return; }
    CSS.highlights.set('selecao-codigo', new Highlight(...faixas));
  }
  editor.aoSelecionar(espelharSelecaoDoCodigo);

  document.addEventListener('selectionchange', () => {
    if (!ligado()) return;
    if (timerSelecaoFolha) clearTimeout(timerSelecaoFolha);
    timerSelecaoFolha = setTimeout(espelharSelecaoDaFolha, 160);
  });

  function agendarDaFolha(): void {
    // Digitar na folha redesenha a cada tecla; o código espera a pausa.
    if (timerFolha) clearTimeout(timerFolha);
    timerFolha = setTimeout(() => {
      timerFolha = undefined;
      if (!ligado() || aplicando || editor.temFoco()) return;
      const inicio = performance.now();
      try {
        escreverDaFolha(true);
        if (document.activeElement?.closest('.papel-pretextual [data-pretextual-direct]')) espelharSelecaoDaFolha();
      }
      catch { /* o estado do painel já explica a falha */ }
      finally { custoFolha = performance.now() - inicio; }
    }, limitar(custoFolha, ESPERA_MIN_FOLHA_MS, ESPERA_MAX_FOLHA_MS));
  }

  document.addEventListener('artbook:documento-renderizado', () => {
    if (destacados.size) pintarDestaques();
    if (!ligado() || aplicando || editor.temFoco()) return;
    agendarDaFolha();
  });

  // O estado já mudou na hora em que a tecla entra na folha; o redesenho das páginas (centenas de
  // ms num documento grande) vem depois. Escutar a digitação encurta o caminho folha → código.
  area.addEventListener('input', (evento) => {
    if (!ligado() || aplicando || editor.temFoco()) return;
    if (!(evento.target instanceof Element) || !evento.target.closest('[data-campo]')) return;
    agendarDaFolha();
  });

  if (localStorage.getItem(CHAVE_PASTAS) === 'nao') alternarPastas(false);
  if (localStorage.getItem(CHAVE) === 'sim') alternar(true, false);
}
