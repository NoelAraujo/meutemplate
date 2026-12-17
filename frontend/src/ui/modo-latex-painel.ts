/**
 * Painel de código ao lado da folha. A folha continua editável: digitar nela
 * reescreve o LaTeX, e digitar o LaTeX reescreve os blocos.
 * Com pastas, cada arquivo mostra só o seu trecho; `main.tex` usa `\input`.
 */
import * as st from '../state.ts';
import { abrirCadeia, fecharCadeia, medir } from '../perf.mts';
import type { BlocoEstado } from '../state.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import { pacoteDoPerfil } from '../perfis/exportacao-latex.mts';
import { alvosDoBloco, destacarNaFolha } from '../app/selecao.ts';
import { analisarBibTeX, dadosDaEntradaBibTeX } from '../bibtex.mts';
import {
  ARQUIVO_PRINCIPAL, arquivoDoBloco, arquivosDeclarados, nosDoProjeto, pastasDeclaradas,
  texDoArquivo, type NoDoProjeto,
} from '../latex/arquivos.mts';
import { aplicarFonte, partirFonte, type TrechoFonte } from './modo-latex.mts';
import { idNaPosicao, indiceDeMarcadores, type PassoMarcador } from './latex-janela.mts';
import { criarEditorLatex } from './latex-cm.ts';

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
      <button type="button" class="painel-latex-pastas" aria-pressed="true">Pastas</button>
    </header>
    <div class="painel-latex-corpo">
      <nav class="painel-latex-arvore" aria-label="Arquivos do projeto"></nav>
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
  const editor = criarEditorLatex(hospedeiro, () => {
    medir('latex.input(total)', () => {
      definirEstado('Editando…');
      agendar();
    });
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
    arvore.innerHTML = html;
  }

  function escreverDaFolha(rolarParaSelecao: boolean): void {
    const assinatura = assinaturaDaFolha();
    const seguir = rolarParaSelecao && !!st.selecao && st.selecao !== selecaoVista && !editor.temFoco();
    if (!seguir && assinatura === assinaturaEscrita && codigo.value === textoEscrito) {
      medir('latex.folha→codigo(pulado)', () => undefined);
      return;
    }
    medir('latex.folha→codigo', () => escreverDaFolhaSemMedida(rolarParaSelecao));
    assinaturaEscrita = assinatura;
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
    const vista = vistaDo(caminhoAtual, tex);
    const partida = medir('latex.partirFonte', () => partirFonte(caminhoAtual === ARQUIVO_PRINCIPAL ? vista : tex));
    trechosDaFolha = caminhoAtual.endsWith('.bib') ? [] : medir('latex.partirFonte', () => partirFonte(vista).trechos);
    preambuloDaFolha = caminhoAtual === ARQUIVO_PRINCIPAL ? partida.preambulo : '';
    if (codigo.value !== vista) medir('latex.escreverCodigo', () => editor.definirTexto(vista));
    medir('latex.arvore', desenharArvore);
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
      st.aplicarBlocos(proximos, { selecao: st.selecao });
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
      medir('latex.aplicarBlocos', () => st.aplicarBlocos(carimbarNovos(resultado.blocks), { selecao: st.selecao }));
      const mudaram = st.doc.blocks.filter((bloco) => blocosAntes.get(bloco.id) !== `${bloco.tipo}|${JSON.stringify(bloco.dados)}`).map((bloco) => bloco.id);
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

  editor.aoAndarCursor((mouse) => selecionarDoCursor(mouse));
  editor.aoPerderFoco(() => {
    const pendente = timer;
    setTimeout(() => {
      if (painel.contains(document.activeElement)) return;
      if (pendente) {
        clearTimeout(timer);
        timer = undefined;
        aplicarPainel();
      }
      if (!estado.textContent) escreverDaFolha(false);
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
    if (timer) {
      clearTimeout(timer);
      timer = undefined;
      aplicarPainel();
    }
    caminhoAtual = arquivo.dataset.caminho;
    escreverDaFolha(false);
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

  function agendarDaFolha(): void {
    // Digitar na folha redesenha a cada tecla; o código espera a pausa.
    if (timerFolha) clearTimeout(timerFolha);
    timerFolha = setTimeout(() => {
      timerFolha = undefined;
      if (!ligado() || aplicando || editor.temFoco()) return;
      const inicio = performance.now();
      try { escreverDaFolha(true); }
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
