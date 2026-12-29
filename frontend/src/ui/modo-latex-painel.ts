import { chaveUnica, entradasBibtex, serializar } from './foco-inserir-referencias.ts';
import { consultarPagina, encontrarReferenciaExistente, entradaDosMetadados, linkPublico } from './referencia-web.mts';
/**
 * Painel de código ao lado da folha, com a árvore de arquivos do projeto.
 *
 * Projeto importado: os arquivos originais são a fonte, e a folha é lida deles (`projeto-vivo.ts`).
 * Projeto escrito aqui: o `.tex` é gerado dos blocos. Nos dois casos o editor mostra LaTeX comum;
 * onde cada bloco começa e termina fica em `Faixa`, fora do texto.
 */
import { mount } from 'svelte';
import AbasArquivos from '../../svelte/src/componentes/AbasArquivos.svelte';
import ArvoreArquivos from '../../svelte/src/componentes/ArvoreArquivos.svelte';
import { abrirAba, guardarAbas, lerAbas, lerLugares, reordenarAba, rotulosDasAbas, vizinha, type Lugares } from '../latex/abas.mts';
import { trechoDoCampo } from './latex-campos.mts';
import { indexar, type Local } from './latex-indice.mts';
import { itensDosBlocos, itensNoTexto, unirCatalogo } from './latex-completar.mts';
import { entradasDoSumarioLatex, temFolhasPosicionaisLatex } from '../latex/sumario.mts';
import { textoSimples } from '../inline.ts';
import { TIPO_BLOCO } from '../constants.ts';
import * as st from '../state.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { abrirCadeia, fecharCadeia, medir } from '../perf.mts';
import type { BlocoEstado } from '../state.ts';
import type { FonteDeFormulas } from '../matematica.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import { pacoteDoPerfil } from '../perfis/exportacao-latex.mts';
import { alvosDoBloco, destacarNaFolha } from '../app/selecao.ts';
import { dadosDaEntradaBibTeX } from '../bibtex.mts';
import {
  coletarCitacoesDasFontes,
  diagnosticarBibliografia,
  ordenarEFormatarBib,
  removerReferenciasNaoCitadas,
  type ProblemaBib,
} from './latex-bib-ferramentas.mts';
import { encontrarArquivosOrfaos } from './latex-orfaos.mts';
import {
  ARQUIVO_BIB, ARQUIVO_PRINCIPAL, arquivoDoBloco, arquivosDeclarados, imagensDoProjeto, montarArvore, nosDoProjeto, pastasDeclaradas,
  texDoArquivo, type NoDoProjeto,
} from '../latex/arquivos.mts';
import {
  arquivosDoProjeto, blocosDosArquivos, bytesDoTexto, caminhoValido, ehArquivoDeTexto, excluirCaminho, moverCaminho, nomeBase, pastasDoProjeto,
} from '../latex/arquivos-projeto.mts';
import { faixaAte, faixaEm, linhasEntreBlocos, refazerFaixas, separarMarcadores, trechosDasFaixas, type Faixa } from '../latex/faixas.mts';
import { aplicarFonte, type TrechoFonte } from './modo-latex.mts';
import { capituloEmpilhado, definirPilhaCapitulo } from './empilhar-pretextuais.mts';
import { folhaUnicaLigada, trazerFolhaDe, trechoAMostra } from './folha-unica.mts';
import { dobrasDaPilha, grupoTextual, type GrupoTextual } from './latex-dobras.mts';
import { diagnosticar } from './latex-diagnosticos.mts';
import { faixasProtegidasDoModelo } from './latex-protecao.mts';
import { criarEditorLatex } from './latex-cm.ts';
import { criarProjetoVivo, type Resultado } from './projeto-vivo.ts';
import { criarVisualizador } from './latex-visualizador.ts';
import {
  avisoRapido, baixarBytes, baixarProjetoLatex, confirmar, gravarImagemNaPastaDoProjeto, lerArquivoGuardado,
} from './persistencia.mts';
import { CITACAO_ABERTA, adicionarReferenciasDaFonte, adicionarReferenciasDoBibtex, pareceFonteRemota } from './colar-bibtex.mts';

const CHAVE_ARVORE = 'meutemplate-latex-largura-arvore';
const CHAVE_PAINEL_RECOLHIDO = 'meutemplate-latex-recolheu-painel';
const CHAVE = 'meutemplate-modo-latex';
const CHAVE_PASTAS = 'meutemplate-latex-pastas';
const CHAVE_ABAS = 'meutemplate-latex-abas';
/**
 * Pausas (ms) antes de sincronizar. Cada lado se ajusta ao CUSTO medido da última sincronização:
 * documento pequeno acompanha quase na hora; documento grande espera mais para não engasgar a digitação.
 */
const ESPERA_MIN_CODIGO_MS = 80;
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
  /** Liga o editor de equações às fórmulas das páginas compiladas. */
  ligarFormulas: (fonte: FonteDeFormulas) => void;
}

const ler = (chave: string): string | null => { try { return localStorage.getItem(chave); } catch { return null; } };
const lembrar = (chave: string, valor: string): void => { try { localStorage.setItem(chave, valor); } catch { /* armazenamento fechado */ } };

export function iniciarModoLatex(deps: Dependencias): void {
  const achada = document.querySelector<HTMLElement>('.app > .area');
  if (!achada) return;
  const area: HTMLElement = achada;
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
  painel.setAttribute('aria-label', 'Código LaTeX');
  painel.innerHTML = `
    <div class="painel-latex-corpo">
      <nav class="painel-latex-arvore" aria-label="Projeto LaTeX">
        <div class="latex-arquivos"></div>
        <details class="latex-estrutura"><summary><span title="Estrutura do arquivo">Estrutura do arquivo</span></summary><div></div></details>
      </nav>
      <div class="latex-divisor-arvore" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Ajustar a largura dos arquivos"></div>
      <div class="painel-latex-centro">
        <header class="painel-latex-topo">
          <button type="button" class="painel-latex-pastas" hidden aria-label="Mostrar arquivos" title="Mostrar arquivos">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 2.5h12v11H2zM6 2.5v11"/></svg></button>
          <div class="painel-latex-abas"></div>
          <div class="latex-ferramentas">
            <button type="button" class="latex-acao-rapida" data-acao="comentar" aria-label="Comentar ou descomentar seleção" title="Comentar / descomentar seleção (Ctrl+/)">%</button>
            <button type="button" class="latex-ferramentas-btn" aria-haspopup="menu" aria-expanded="false" title="Ferramentas de bibliografia e projeto">Ferramentas ▾</button>
            <div class="latex-ferramentas-menu" role="menu" hidden>
              <div class="latex-ferramentas-grupo">Bibliografia (.bib)</div>
              <button type="button" role="menuitem" data-bib-acao="limpar">Remover referências não citadas</button>
              <button type="button" role="menuitem" data-bib-acao="ordenar">Ordenar e formatar .bib</button>
              <button type="button" role="menuitem" data-bib-acao="verificar">Verificar citações e duplicadas</button>
              <div class="latex-ferramentas-sep" role="separator"></div>
              <div class="latex-ferramentas-grupo">Projeto</div>
              <button type="button" role="menuitem" data-bib-acao="orfaos">Limpar imagens e .tex órfãos</button>
            </div>
          </div>
        </header>
        <div class="painel-latex-editor"></div>
        <div class="latex-visualizador" hidden></div>
        <div class="painel-latex-aviso"><span class="painel-latex-estado" role="status"></span></div>
        <details class="latex-problemas" hidden><summary>Problemas <span></span></summary><div></div></details>
      </div>
    </div>
    <div class="painel-latex-divisor" role="separator" aria-orientation="vertical" tabindex="0"
      aria-label="Ajustar a largura do código" title="Arraste para ajustar a largura do código"></div>`;
  area.before(painel);

  const estado = painel.querySelector<HTMLElement>('.painel-latex-estado')!;
  const divisor = painel.querySelector<HTMLElement>('.painel-latex-divisor')!;
  const hospedeiro = painel.querySelector<HTMLElement>('.painel-latex-editor')!;
  const botaoPastas = painel.querySelector<HTMLButtonElement>('.painel-latex-pastas')!;
  // O navegador de páginas ocupa a barra enquanto o modo LaTeX estiver aberto.
  const barra = document.createElement('div');
  barra.className = 'barra-folha-latex';
  barra.hidden = true;
  const vagaNavegador = document.createElement('div');
  vagaNavegador.className = 'barra-folha-latex-nav';
  barra.append(vagaNavegador);
  area.before(barra);
  function acomodarNavegador(): void {
    const nav = document.querySelector<HTMLElement>(`${ligado() ? 'body > ' : '.barra-folha-latex-nav > '}.nav-paginas`);
    if (nav) (ligado() ? vagaNavegador : document.body).append(nav);
  }
  // O navegador de páginas nasce depois do boot: se o modo já abriu ligado, ele é trazido ao aparecer.
  new MutationObserver(() => { if (ligado()) acomodarNavegador(); }).observe(document.body, { childList: true });
  const estrutura = painel.querySelector<HTMLDetailsElement>('.latex-estrutura')!;
  const problemas = painel.querySelector<HTMLDetailsElement>('.latex-problemas')!;
  const ferramentasBtn = painel.querySelector<HTMLButtonElement>('.latex-ferramentas-btn')!;
  const ferramentasMenu = painel.querySelector<HTMLElement>('.latex-ferramentas-menu')!;
  const comentarBtn = painel.querySelector<HTMLButtonElement>('.latex-acao-rapida[data-acao="comentar"]')!;
  let problemasBib: ProblemaBib[] = [];

  let caminhoAtual = ARQUIVO_PRINCIPAL;
  /** O arquivo cujo texto está no CodeMirror: difere do atual enquanto uma imagem está à mostra. */
  let noEditor = '';
  /** Arquivos abertos, na ordem das abas. `null` até o primeiro desenho, que recupera os deste projeto. */
  let abas: string[] | null = null;
  let documento: unknown = null;
  let aplicando = false;
  let custoCodigo = 0;
  let custoFolha = 0;
  let edicao: st.EdicaoFonte | undefined;
  /** O código de cada bloco na última sincronização. */
  let base = new Map<string, TrechoFonte>();
  let entreBlocos = new Set<string>();
  let preambulo = '';
  /** Blocos a mais que um mesmo trecho gerou: saem quando o trecho é lido de novo. */
  const derivados = new Map<string, string[]>();
  let assinaturaEscrita = '';
  let textoEscrito = '';
  let fonteDoModelo: string | undefined;
  let selecaoVista: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let timerSelecao: ReturnType<typeof setTimeout> | undefined;
  let timerFolha: ReturnType<typeof setTimeout> | undefined;
  let timerIndice: ReturnType<typeof setTimeout> | undefined;
  /** Palavra que o código acabou de mudar em cada bloco. O redesenho troca os nós, então o realce é refeito. */
  const destacados = new Map<string, Palavra>();
  let timerDestaque: ReturnType<typeof setTimeout> | undefined;
  const fontes = new Map<string, string>();
  let indice = indexar(fontes);

  const vivo = criarProjetoVivo(() => { renderizarFolha(); });
  const visualizador = criarVisualizador(painel.querySelector<HTMLElement>('.latex-visualizador')!, {
    ler: lerArquivoGuardado, baixar: (caminho) => { void baixarArquivo(caminho); },
  });
  const arvore = mount(ArvoreArquivos, {
    target: painel.querySelector('.latex-arquivos')!,
    props: {
      aoAbrir: (caminho: string) => { abrirArquivo(caminho); if (!assetDe(caminho)) editor.focar(); },
      aoFechar: () => { alternarPastas(false); botaoPastas.focus(); },
      aoCriar: criar, aoMover: mover, aoExcluir: (no: NoDoProjeto) => { void excluir(no); },
      aoBaixar: (caminho: string) => { void baixarArquivo(caminho); },
      aoBaixarTudo: () => { concluirEdicao(); void baixarProjetoLatex(); },
      aoEnviar: (pasta: string, arquivos: File[]) => { void enviar(pasta, arquivos); },
      aoDefinirPrincipal: (caminho: string) => { concluirEdicao(); refletir(vivo.trocarArquivos(st.doc.blocks, caminho)); },
    },
  }) as { definir(nos: NoDoProjeto[], aberto: string, envio: boolean): void; fechar(): void };

  const barraDeAbas = mount(AbasArquivos, {
    target: painel.querySelector('.painel-latex-abas')!,
    props: {
      aoAbrir: (caminho: string) => { abrirArquivo(caminho); if (!assetDe(caminho)) editor.focar(); },
      aoFechar: fecharAba,
      aoReordenar: (de: string, para: string) => { abas = reordenarAba(abas ?? [], de, para); desenharAbas(); },
    },
  }) as { definir(abas: Array<{ caminho: string; nome: string; pasta: string; classe: string }>, atual: string): void };

  const editor = criarEditorLatex(hospedeiro, (antes, depois) => {
    const fim = { arquivo: caminhoAtual, texto: depois.doc.toString(), cursor: depois.selection.main.head };
    if (!edicao) {
      edicao = {
        antes: { arquivo: caminhoAtual, texto: antes.doc.toString(), cursor: antes.selection.main.head },
        depois: fim,
      };
      if (!noModoColaborativo()) st.checkpoint(edicao);
    } else edicao.depois = fim;
    definirEstado('');
    agendar();
    clearTimeout(timerIndice);
    timerIndice = setTimeout(atualizarIndice, 150);
  });
  /** Leitura do texto do editor. */
  const codigo = { get value(): string { return editor.texto(); } };
  // BibTeX colado entre as chaves de um \cite{}: a obra entra na bibliografia e as chaves ficam no código.
  editor.aoColarBibtex((texto, antes) => {
    const aberta = CITACAO_ABERTA.exec(antes);
    if (!aberta || vivo.ativo()) return null;
    const finalizar = (chaves: string[]): string => {
      const bib = gerarBib({ ...st.doc, nocite: true });
      if (bib) fontes.set(ARQUIVO_BIB, bib);
      desenharArvore();
      const ja = aberta[2].split(',').map((k) => k.trim()).filter(Boolean);
      const novas = chaves.filter((k, i) => !ja.includes(k) && chaves.indexOf(k) === i);
      if (!novas.length) return '';
      return (aberta[2].trim() && !/[,\s]$/u.test(aberta[2]) ? ',' : '') + novas.join(',');
    };
    if (!/^\s*@/u.test(texto)) {
      if (!pareceFonteRemota(texto)) return null;
      definirEstado('Buscando referência…');
      return adicionarReferenciasDaFonte(texto).then(chaves => {
        definirEstado(chaves ? '' : 'Não consegui buscar essa referência.');
        return chaves ? finalizar(chaves) : null;
      }, () => { definirEstado('Não consegui buscar essa referência.'); return null; });
    }
    const chaves = adicionarReferenciasDoBibtex(texto);
    return chaves ? finalizar(chaves) : null;
  });
  // URL colada ou fechada com `}` entre as chaves de um `\cite{}`: consulta metadados (ou reaproveita obra já cadastrada).
  editor.aoCitarUrl((urlBruta, de, ate, antes) => {
    if (!/\.(?:tex|ltx)$/iu.test(caminhoAtual)) return false;
    const aberta = CITACAO_ABERTA.exec(antes);
    if (!aberta) return false;
    let url: string;
    try { url = linkPublico(urlBruta); } catch { return false; }
    const sep = aberta[2].trim() && !/[,\s]$/u.test(aberta[2]) ? ',' : '';

    const jaCitadas = aberta[2].split(',').map((k) => k.trim()).filter(Boolean);
    const existenteAgora = encontrarReferenciaExistente(st.doc.blocks, { url });
    if (existenteAgora) {
      editor.substituirTrecho(de, ate, jaCitadas.includes(existenteAgora) ? '' : sep + existenteAgora);
      definirEstado(`Referência “${existenteAgora}” reaproveitada.`);
      return true;
    }

    const arquivoAlvo = caminhoAtual;
    const textoAtual = codigo.value;
    const jaPresente = textoAtual.slice(de, ate) === urlBruta;
    if (!jaPresente) editor.substituirTrecho(de, ate, sep + urlBruta);
    const posEsperada = de + (jaPresente ? 0 : sep.length);
    definirEstado('Consultando metadados da página…');

    void consultarPagina(url).then((metadados) => {
      const entrada = entradaDosMetadados(metadados);
      if (!entrada.campos.title) throw new Error('A página não informou o título.');
      let chave = encontrarReferenciaExistente(st.doc.blocks, {
        url: entrada.campos.url ?? url,
        doi: entrada.campos.doi,
        titulo: entrada.campos.title,
        ano: entrada.campos.year ?? entrada.campos.date,
      });
      const reaproveitada = !!chave;
      if (!chave) {
        const usadas = new Set(st.doc.blocks.filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA).map((b) => String(b.dados.chave ?? '')));
        entrada.chave = chaveUnica(entrada.chave, usadas);
        chave = entrada.chave;
        const bibtex = serializar(entrada);
        if (vivo.ativo()) {
          const arquivoBib = encontrarArquivoBib();
          const bibAtual = fontes.get(arquivoBib) ?? '';
          const novoBib = bibAtual.trim() ? `${bibAtual.trimEnd()}\n\n${bibtex}\n` : `${bibtex}\n`;
          fontes.set(arquivoBib, novoBib);
          refletir(vivo.escrever(arquivoBib, novoBib));
        } else {
          const selecionado = st.selecao;
          const dados = dadosDaEntradaBibTeX(entrada);
          if (dados) {
            st.insertBlockAt({
              indice: st.doc.blocks.length,
              tipo: TIPO_BLOCO.REFERENCIA,
              dados: { ...dados, bibtex, modoReferencia: 'site' },
              semHistorico: true,
            });
            st.selecionar(selecionado);
            st.salvar();
            const bib = gerarBib({ ...st.doc, nocite: true });
            if (bib) fontes.set(ARQUIVO_BIB, bib);
            desenharArvore();
          }
        }
      }
      if (caminhoAtual === arquivoAlvo && noEditor === arquivoAlvo) {
        const docAtual = codigo.value;
        const idx = docAtual.slice(posEsperada, posEsperada + urlBruta.length) === urlBruta
          ? posEsperada
          : docAtual.indexOf(urlBruta);
        if (idx >= 0) editor.substituirTrecho(idx, idx + urlBruta.length, chave);
      }
      atualizarIndice();
      definirEstado(reaproveitada ? `Referência “${chave}” reaproveitada.` : `Referência “${chave}” adicionada e citada.`);
    }).catch((erro: unknown) => {
      definirEstado(erro instanceof Error ? erro.message : 'Não foi possível consultar a página.');
    });
    return true;
  });
  editor.catalogo(() => [...fontes].reduce((soma, [arquivo, texto]) => {
    const itens = itensNoTexto(arquivo === caminhoAtual ? codigo.value : texto);
    const daqui = (item: { chave: string; detalhe: string }) => ({ ...item, detalhe: arquivo === caminhoAtual ? 'neste arquivo' : nomeBase(arquivo) });
    return unirCatalogo(soma, { citacoes: itens.citacoes.map(daqui), etiquetas: itens.etiquetas.map(daqui) });
  }, itensDosBlocos(st.doc.blocks)));

  const ligado = (): boolean => document.documentElement.dataset.modoLatex === 'sim';
  const definirEstado = (texto: string): void => { estado.textContent = texto; estado.title = texto; };

  let timerAtualizado: ReturnType<typeof setTimeout> | undefined;
  function avisarAtualizado(): void {
    const aviso = `${nomeBase(caminhoAtual)} atualizado`;
    if (estado.textContent && estado.textContent !== aviso) return;
    definirEstado(aviso);
    clearTimeout(timerAtualizado);
    timerAtualizado = setTimeout(() => { if (estado.textContent === aviso) definirEstado(''); }, 2500);
  }

  function renderizarFolha(): void {
    aplicando = true;
    try { medir('app.renderizar(total)', () => deps.renderizar({ inspetor: true })); } finally { aplicando = false; }
  }

  // -------------------------------------------------------------------------
  // De onde vem o texto de cada arquivo
  // -------------------------------------------------------------------------

  /** Imagem → nome dado a ela nesta sessão. */
  const nomesDasImagens = new Map<string, string>();
  const imagensGeradas = (): Map<string, string> => imagensDoProjeto(st.doc.blocks, nomesDasImagens);
  /** O código mostra `imagens/arranjo.png`; os blocos guardam o resumo do conteúdo ou a imagem embutida. */
  const comNomes = (tex: string): string => {
    for (const [caminho, imagem] of imagensGeradas()) tex = tex.replaceAll(`{${imagem}}`, `{${caminho}}`);
    return tex;
  };
  const semNomes = (trechos: Iterable<TrechoFonte>): TrechoFonte[] => {
    const imagens = [...nomesDasImagens];
    return [...trechos].map((trecho) => (trecho.texto.includes('{imagens/')
      ? { ...trecho, texto: imagens.reduce((tex, [imagem, caminho]) => tex.replaceAll(`{${caminho}}`, `{${imagem}}`), trecho.texto) } : trecho));
  };

  const principal = (): string => (vivo.ativo() ? vivo.principal() : ARQUIVO_PRINCIPAL);
  const nosAtuais = (): NoDoProjeto[] => (vivo.ativo()
    ? montarArvore(arquivosDoProjeto(st.doc.blocks).keys(), pastasDoProjeto(st.doc.blocks), vivo.principal())
    : nosDoProjeto(st.doc.blocks, st.doc.extrasCabecalho, imagensGeradas()));
  const caminhos = (nos: readonly NoDoProjeto[]): string[] =>
    nos.flatMap((no) => (no.tipo === 'arquivo' ? [no.caminho] : [no.caminho, ...caminhos(no.filhos)]));
  const existe = (caminho: string): boolean => caminhos(nosAtuais()).includes(caminho);
  const assetDe = (caminho: string): string | undefined => (vivo.ativo()
    ? arquivosDoProjeto(st.doc.blocks).get(caminho)?.asset : caminho.startsWith('imagens/') ? imagensGeradas().get(caminho) : undefined);

  function texCompleto(): string {
    const perfil = document.documentElement.dataset.perfilDocumento || st.doc.estilo?.id;
    return medir('latex.gerarTeX', () => gerarTeX(st.doc, deps.numeros(), pacoteDoPerfil(perfil), { marcarBlocos: true }));
  }

  /** Tudo de que o `.tex` gerado depende. Barato de montar: evita gerar o LaTeX à toa. */
  function assinaturaDaFolha(): string {
    const perfil = document.documentElement.dataset.perfilDocumento || st.doc.estilo?.id || '';
    return `${perfil}|${caminhoAtual}|${JSON.stringify([
      st.doc.blocks, st.doc.estilo, st.doc.extrasCabecalho, st.doc.nocite, st.doc.literal, st.doc.metadadosAcademicos,
    ])}`;
  }

  /** Texto e fronteiras do arquivo aberto; de passagem, guarda os demais para as referências cruzadas. */
  function conteudoAtual(): { texto: string; faixas: Faixa[] } {
    fontes.clear();
    if (vivo.ativo()) {
      for (const [caminho, texto] of vivo.textos()) if (texto !== undefined && /\.(?:tex|ltx|bib)$/iu.test(caminho)) fontes.set(caminho, texto);
      const texto = vivo.textos().get(caminhoAtual) ?? '';
      return { texto, faixas: vivo.faixas(caminhoAtual, texto) };
    }
    const tex = comNomes(texCompleto());
    const bib = gerarBib({ ...st.doc, nocite: true });
    let atual = { texto: '', faixas: [] as Faixa[] };
    for (const caminho of caminhos(nosAtuais()).filter((c) => /\.(?:tex|bib)$/u.test(c))) {
      const limpo = separarMarcadores(texDoArquivo(caminho, tex, st.doc.blocks, bib));
      fontes.set(caminho, limpo.texto);
      if (caminho === caminhoAtual) atual = limpo;
    }
    return atual;
  }

  const preambuloDe = (texto: string): string => /^[\s\S]*?\\begin\s*\{document\}/u.exec(texto)?.[0].trim() ?? '';
  function guardarBase(texto: string, faixas: readonly Faixa[]): void {
    // Bloco sem código (parágrafo vazio) fica fora da base: senão, faltar no texto pareceria exclusão.
    base = new Map(trechosDasFaixas(texto, faixas).filter((t) => t.texto).map((t) => [t.id!, t]));
    entreBlocos = linhasEntreBlocos(texto, faixas);
    preambulo = preambuloDe(texto);
    derivados.clear();
  }

  // -------------------------------------------------------------------------
  // Folha → painel
  // -------------------------------------------------------------------------

  const importadoEm = (): string => (st.doc.metadadosAcademicos?.importacaoLatex as { importadoEm?: string } | undefined)?.importadoEm ?? '';
  /** A quem pertencem as abas lembradas: a importação ou, no projeto escrito aqui, o projeto salvo. */
  function donoDasAbas(): string {
    if (importadoEm()) return importadoEm();
    try { return String((JSON.parse(ler('artbook-projeto-atual') ?? '{}') as { id?: string } | null)?.id ?? ''); } catch { return ''; }
  }
  /** Outro projeto na tela: voltam as abas dele e o arquivo em que a pessoa estava. */
  function recuperarAbas(): void {
    const guardadas = lerAbas(ler(CHAVE_ABAS), donoDasAbas());
    abas = guardadas?.abas.filter(existe) ?? [];
    caminhoAtual = guardadas && existe(guardadas.atual) ? guardadas.atual : principal();
    lugares = lerLugares(guardadas);
    editor.definirLugares(lugares);
    noEditor = '';
    restaurando = !!lugares[caminhoAtual];
  }
  let lugares: Lugares = {};
  /** O código voltou ao lugar guardado e a pessoa ainda não mexeu: a folha, que também se restaura, não o arrasta. */
  let restaurando = false;
  for (const gesto of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
    document.addEventListener(gesto, () => { restaurando = false; }, { capture: true, passive: true });
  }
  function guardarLugares(): void {
    if (!ligado() || !abas || restaurando) return;
    lugares = Object.fromEntries(Object.entries(editor.lugares(noEditor)).filter(([caminho]) => existe(caminho)));
    const antes = ler(CHAVE_ABAS);
    const depois = guardarAbas(antes, { de: donoDasAbas(), abas, atual: caminhoAtual, lugares });
    if (depois !== antes) lembrar(CHAVE_ABAS, depois);
  }
  let donoAnterior = '';
  let abaAnterior = '';
  function desenharAbas(nos: readonly NoDoProjeto[] = nosAtuais()): void {
    const classes = new Map<string, string>();
    const andar = (itens: readonly NoDoProjeto[]): void => { for (const no of itens) { if (no.tipo === 'arquivo') classes.set(no.caminho, no.classe ?? ''); else andar(no.filhos); } };
    andar(nos);
    abas = abrirAba((abas ?? []).filter((aba) => classes.has(aba)), caminhoAtual, abaAnterior);
    abaAnterior = caminhoAtual;
    barraDeAbas.definir(rotulosDasAbas(abas).map((aba) => ({ ...aba, classe: classes.get(aba.caminho) ?? '' })), caminhoAtual);
    const antes = ler(CHAVE_ABAS);
    const depois = guardarAbas(antes, { de: donoDasAbas(), abas, atual: caminhoAtual, lugares });
    if (depois !== antes) lembrar(CHAVE_ABAS, depois);
  }
  function fecharAba(caminho: string): void {
    const proxima = caminho === caminhoAtual ? vizinha(abas ?? [], caminho) : caminhoAtual;
    if (!proxima) return;
    if (proxima !== caminhoAtual) abrirArquivo(proxima);
    abas = (abas ?? []).filter((aba) => aba !== caminho);
    desenharAbas();
  }

  function desenharArvore(): void {
    const nos = nosAtuais();
    arvore.definir(nos, caminhoAtual, vivo.ativo());
    desenharAbas(nos);
  }

  /** Põe o arquivo atual na tela. Devolve o trecho que mudou desde a última vez, se foi uma edição pontual. */
  function mostrar(): { de: number; ate: number } | null {
    let mudou: { de: number; ate: number } | null = null;
    const asset = assetDe(caminhoAtual);
    hospedeiro.hidden = !!asset;
    comentarBtn.disabled = !!asset;
    if (asset) visualizador.mostrar(caminhoAtual, asset);
    else {
      visualizador.esconder();
      const { texto, faixas } = medir('latex.conteudo', conteudoAtual);
      const protegidas = !vivo.ativo() && /\.tex$/u.test(caminhoAtual)
        ? faixasProtegidasDoModelo(texto, faixas, st.doc.blocks)
        : [];
      if (noEditor !== caminhoAtual) {
        if (noEditor) { salvas.set(noEditor, editor.linhasDobradas()); editor.dobrar('limpar'); }
        noEditor = caminhoAtual;
        const modelo = !vivo.ativo() && caminhoAtual === principal();
        editor.abrir(caminhoAtual, texto, faixas, modelo, protegidas);
        editor.dobrar(new Map((salvas.get(caminhoAtual) ?? (modelo ? [1] : [])).map((n) => [n, true])));
      } else mudou = editor.definirTexto(texto, faixas, protegidas);
      fonteDoModelo = vivo.ativo() ? undefined : texto;
      guardarBase(texto, faixas);
      atualizarIndice();
      aplicarPilhas();
    }
    desenharArvore();
    return mudou;
  }

  /** Encontra o intervalo `{ de, ate }` de `@tipo{chave,` (ou da entrada inteira) no texto `.bib`. */
  function trechoDaReferenciaNoBib(chave: string, textoBib: string): { de: number; ate: number } | null {
    const limpa = chave.trim();
    if (!limpa) return null;
    const escapada = limpa.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const m = new RegExp(`@[a-zA-Z]+\\s*[{(]\\s*${escapada}(?=[,\\s})])`, 'u').exec(textoBib);
    if (!m) return null;
    const de = m.index;
    const fimLinha = textoBib.indexOf('\n', de);
    return { de, ate: fimLinha >= 0 ? fimLinha : textoBib.length };
  }

  /** Leva ao painel o que mudou na folha. `seguir` acompanha a seleção até o arquivo dela. */
  function escreverDaFolha(seguir: boolean, gravado?: Resultado['onde']): void {
    const importado = importadoEm();
    const dono = donoDasAbas();
    const chaveDoc = `${importado}|${dono}`;
    const trocou = documento !== null && documento !== chaveDoc;
    documento = chaveDoc;
    if (trocou) {
      vivo.esquecer();
      problemasBib = [];
      definirEstado('');
    }
    let onde = gravado;
    if (vivo.ativo()) {
      const r = vivo.sincronizarFolha();
      if (r.avisos.length) {
        const unicos = [...new Set(r.avisos)];
        const mensagem = unicos.length > 1
          ? `${unicos[0]} (+${unicos.length - 1} outro${unicos.length === 2 ? '' : 's'} trecho${unicos.length === 2 ? '' : 's'}).`
          : unicos[0];
        if (!ligado()) avisoRapido(mensagem);
        else {
          definirEstado(mensagem);
          const origem = r.origemRecusada;
          if (origem && existe(origem.arquivo)) {
            const abrir = document.createElement('button');
            abrir.type = 'button';
            abrir.textContent = 'Ir ao código';
            abrir.onclick = () => {
              abrirArquivo(origem.arquivo);
              definirEstado('');
              const linhas = codigo.value.split('\n');
              const n = Math.min(Math.max(1, origem.linha), linhas.length);
              editor.ir(linhas.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0));
            };
            estado.append(abrir);
          }
        }
      }
      else if (r.codigoMudou) definirEstado('');
      onde = r.onde ?? onde;
      if (r.folhaMudou) renderizarFolha();
    }
    if (!ligado()) return;
    if (trocou) { nomesDasImagens.clear(); arvore.fechar(); salvas.clear(); noEditor = ''; }
    if (trocou || !abas || (dono !== donoAnterior && lerAbas(ler(CHAVE_ABAS), dono))) recuperarAbas();
    else if (!existe(caminhoAtual)) {
      const aoLado = vizinha(abas, caminhoAtual);
      caminhoAtual = aoLado && existe(aoLado) ? aoLado : principal();
    }
    donoAnterior = dono;
    const blocoSelecionado = st.selecao ? st.doc.blocks.find((item) => item.id === st.selecao) : undefined;
    const ehRefSelecionada = sync && blocoSelecionado?.tipo === TIPO_BLOCO.REFERENCIA;
    const alvo = sync && seguir && st.selecao && (st.selecao !== selecaoVista || ehRefSelecionada) && !editor.temFoco() ? st.selecao : null;
    if (alvo) {
      selecaoVista = alvo;
      const bloco = blocoSelecionado;
      const destino = bloco?.tipo === TIPO_BLOCO.REFERENCIA ? arquivoBibDaReferencia(bloco)
        : vivo.ativo() ? vivo.arquivoDoBloco(alvo) : bloco && arquivoDoBloco(bloco);
      if (destino && destino !== caminhoAtual && (vivo.ativo() || destino.endsWith('.tex') || (sync && destino.endsWith('.bib'))) && existe(destino)) {
        caminhoAtual = destino;
      }
    }
    // A fonte continua atualizada mesmo quando a navegação é independente.
    if (!sync) onde = undefined;
    if (onde) caminhoAtual = onde.arquivo;
    const assinatura = vivo.ativo() ? '' : assinaturaDaFolha();
    if (!alvo && !onde && assinatura && assinatura === assinaturaEscrita && noEditor === caminhoAtual && codigo.value === textoEscrito) return;
    let mudou: { de: number; ate: number } | null;
    try { mudou = medir('latex.folha→codigo', mostrar); } catch (erro) {
      definirEstado(erro instanceof Error ? erro.message : 'Não consegui gerar o LaTeX.');
      return;
    }
    assinaturaEscrita = assinatura;
    textoEscrito = codigo.value;
    if (onde) editor.destacarEdicao(onde);
    const edicaoDaFolha = onde ?? (sync && seguir && !trocou ? mudou : null);
    if (edicaoDaFolha) {
      // A pessoa vê a mudança chegar ao arquivo: o código rola até ela, destaca e diz qual arquivo mudou.
      ignorarCodigo = ignorarFolha = performance.now() + 350;
      editor.rolarParaPosicao(edicaoDaFolha.de);
      avisarAtualizado();
      return;
    }
    if (sync && alvo && blocoSelecionado?.tipo === TIPO_BLOCO.REFERENCIA && /\.bib$/iu.test(caminhoAtual)) {
      const chave = String(blocoSelecionado.dados?.chave ?? '');
      const trechoBib = trechoDaReferenciaNoBib(chave, codigo.value);
      if (trechoBib) {
        ignorarCodigo = ignorarFolha = performance.now() + 350;
        editor.rolarParaPosicao(trechoBib.de);
        editor.destacarEdicao(trechoBib);
        return;
      }
    }
    const faixa = alvo && (vivo.trechoDaLinha(alvo) ?? editor.faixas().find((f) => f.id === alvo));
    if (faixa) {
      ignorarCodigo = ignorarFolha = performance.now() + 350;
      editor.rolarParaPosicao(faixa.de);
    }
  }

  function abrirArquivo(caminho: string): void {
    if (caminho === caminhoAtual && (assetDe(caminho) || noEditor === caminho)) return;
    concluirEdicao();
    definirEstado('');
    caminhoAtual = caminho;
    escreverDaFolha(false);
  }

  // -------------------------------------------------------------------------
  // Painel → folha
  // -------------------------------------------------------------------------

  /** Bloco novo herda o arquivo aberto. */
  function carimbarNovos(blocks: BlocoEstado[], arquivo: string): BlocoEstado[] {
    if (arquivo === ARQUIVO_PRINCIPAL) return blocks;
    const conhecidos = new Set(st.doc.blocks.map((bloco) => bloco.id));
    return blocks.map((bloco) => (conhecidos.has(bloco.id) || bloco.arquivo ? bloco : { ...bloco, arquivo }));
  }

  /** O `.bib` gerado: entradas casam pela chave; a que mudou de chave casa pela ordem. */
  function aplicarBibliografia(): void {
    const texto = codigo.value;
    const temEntradas = texto.split('\n').some(linha => linha.trim() && !linha.trimStart().startsWith('%'));
    const entradas: Array<{ chave: string; dados: Record<string, unknown> }> = [];
    try {
      if (temEntradas) entradasBibtex(texto, (entrada, bibtex) => {
        entradas.push({ chave: entrada.chave, dados: { ...dadosDaEntradaBibTeX(entrada), bibtex } });
      });
    } catch {
      definirEstado('Há uma entrada BibTeX incompleta. A folha espera o resto.');
      return;
    }
    const chavesDaBase = new Set<string>();
    try {
      for (const entrada of entradasBibtex(fonteDoModelo ?? '')) chavesDaBase.add(entrada.chave);
    } catch { /* um arquivo inicial sem entradas tem apenas comentários */ }
    const fichas = st.doc.blocks.filter((bloco) => bloco.tipo === TIPO_BLOCO.REFERENCIA);
    const daChave = new Map(fichas.map((bloco) => [String(bloco.dados.chave ?? ''), bloco]));
    const chaves = new Set(entradas.map((entrada) => entrada.chave));
    const sobras = fichas.filter((bloco) => {
      const chave = String(bloco.dados.chave ?? '');
      return chavesDaBase.has(chave) && !chaves.has(chave);
    });
    const novas = entradas.filter((entrada) => !daChave.has(entrada.chave));
    const trocas = new Map<string, Record<string, unknown>>();
    const criados: BlocoEstado[] = [];
    for (const { chave, dados } of entradas) {
      const ficha = daChave.get(chave) ?? (novas.length === sobras.length ? sobras[novas.findIndex((n) => n.chave === chave)] : undefined);
      if (!ficha) criados.push({ id: st.novoIdBloco(), tipo: TIPO_BLOCO.REFERENCIA, dados, arquivo: ARQUIVO_BIB });
      else {
        const bibMudou = String(ficha.dados.bibtex ?? '') !== String(dados.bibtex ?? '');
        const unidos = { ...ficha.dados, ...dados, ...(bibMudou ? { textoManual: '' } : {}) };
        if (JSON.stringify(unidos) !== JSON.stringify(ficha.dados)) trocas.set(ficha.id, unidos);
      }
    }
    const apagar = new Set(novas.length === sobras.length ? [] : sobras.map((bloco) => bloco.id));
    if (!trocas.size && !criados.length && !apagar.size) return;
    st.aplicarBlocos([
      ...st.doc.blocks.filter((bloco) => !apagar.has(bloco.id)).map((bloco) => (trocas.has(bloco.id) ? { ...bloco, dados: trocas.get(bloco.id)! } : bloco)),
      ...criados,
    ], { selecao: st.selecao, semHistorico: true });
    fonteDoModelo = texto;
    renderizarFolha();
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

  /** Marca na folha as palavras que o código mudou desde a última sincronização. */
  function destacarMudancas(agora: readonly TrechoFonte[], mudaram: readonly string[]): void {
    for (const trecho of agora) {
      const palavra = palavraMudada(base.get(trecho.id!)?.texto ?? '', trecho.texto);
      if (palavra) destacados.set(trecho.id!, { ...palavra, ate: Date.now() + MS_DO_DESTAQUE, candidatos: [trecho.id!, ...mudaram] });
    }
  }

  /** Projeto escrito no editor: cada trecho do código atualiza o bloco dele. */
  function aplicarGerado(): void {
    const texto = codigo.value;
    const faixas = refazerFaixas(texto, editor.faixas(), new Map([...base].map(([id, t]) => [id, t.texto])), entreBlocos, st.novoIdBloco);
    editor.definirFaixas(faixas);
    const agora = trechosDasFaixas(texto, faixas);
    const mudados = new Set(agora.filter((t) => base.get(t.id!)?.texto !== t.texto).map((t) => t.id!));
    const refeitos = new Set([...derivados].filter(([id]) => mudados.has(id)).flatMap(([, ids]) => ids));
    const antes = st.doc.blocks;
    const resultado = medir('latex.aplicarFonte', () => aplicarFonte(antes.filter((b) => !refeitos.has(b.id)), semNomes(base.values()), semNomes(agora), st.novoIdBloco));
    const avisos = [...resultado.avisos];
    if (preambulo && preambuloDe(texto) !== preambulo) avisos.push('O preâmbulo vem do modelo: mudar aqui não altera a folha.');
    definirEstado(avisos.join(' '));
    if (!resultado.mudou && !refeitos.size) return;
    let blocks = carimbarNovos(resultado.blocks, caminhoAtual);
    const conhecidos = new Map(antes.map((bloco) => [bloco.id, JSON.stringify(bloco)]));
    const novos = blocks.filter((bloco) => !conhecidos.has(bloco.id));
    if (!base.size && novos.length) {
      // Arquivo que estava vazio: o conteúdo entra no fim do texto, antes das referências.
      const resto = blocks.filter((bloco) => conhecidos.has(bloco.id));
      const fim = resto.findLastIndex((bloco) => bloco.tipo !== TIPO_BLOCO.REFERENCIA && !bloco.dados._posTextual) + 1;
      blocks = [...resto.slice(0, fim), ...novos, ...resto.slice(fim)];
    }
    const comFaixa = new Set(agora.map((t) => t.id!));
    for (const id of mudados) derivados.delete(id);
    let dono = '';
    for (const bloco of blocks) {
      if (comFaixa.has(bloco.id)) dono = bloco.id;
      else if (!conhecidos.has(bloco.id) && dono) derivados.set(dono, [...(derivados.get(dono) ?? []), bloco.id]);
    }
    const mudaram = blocks.filter((bloco) => conhecidos.get(bloco.id) !== JSON.stringify(bloco)).map((bloco) => bloco.id);
    destacarMudancas(agora.filter((t) => base.has(t.id!)), mudaram);
    st.aplicarBlocos(blocks, { selecao: st.selecao, semHistorico: true });
    // Trecho que a folha não leu continua com a base antiga: a próxima tecla tenta de novo.
    const vivos = new Set(blocks.map((bloco) => bloco.id));
    const alterados = new Set(mudaram);
    base = new Map(agora.flatMap((t): Array<[string, TrechoFonte]> => {
      if (!vivos.has(t.id!) || !t.texto) return [];
      const velho = base.get(t.id!);
      return [[t.id!, alterados.has(t.id!) || !velho ? t : velho]];
    }));
    renderizarFolha();
  }

  function aplicarImportado(): void {
    const texto = codigo.value;
    const r = vivo.escrever(caminhoAtual, texto);
    definirEstado(r.avisos.join(' '));
    const faixas = vivo.faixas(caminhoAtual, texto);
    if (!r.avisos.length) editor.definirFaixas(faixas);
    if (r.folhaMudou) {
      destacarMudancas(trechosDasFaixas(texto, faixas).filter((t) => base.has(t.id!)), []);
      renderizarFolha();
    }
    if (!r.avisos.length) guardarBase(texto, faixas);
  }

  function aplicarPainel(): void {
    edicao = undefined;
    abrirCadeia();
    const inicio = performance.now();
    try {
      medir('latex.codigo→folha', () => {
        if (vivo.ativo()) aplicarImportado();
        else if (caminhoAtual.endsWith('.bib')) aplicarBibliografia();
        else aplicarGerado();
      });
      pintarDestaques();
    } finally { fecharCadeia('codigo→folha'); custoCodigo = performance.now() - inicio; }
  }

  function agendar(): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      aplicarPainel();
    }, limitar(custoCodigo * 1.2, ESPERA_MIN_CODIGO_MS, ESPERA_MAX_CODIGO_MS));
  }

  function concluirEdicao(): void {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
    aplicarPainel();
  }

  // -------------------------------------------------------------------------
  // Arquivos e pastas
  // -------------------------------------------------------------------------

  function refletir(r: Resultado): void {
    definirEstado(r.avisos.join(' '));
    if (r.folhaMudou) renderizarFolha();
    escreverDaFolha(false);
  }

  function guardarGerado(blocos: BlocoEstado[], pastas: string[], arquivos: string[]): void {
    st.checkpoint();
    st.doc.extrasCabecalho = { ...st.doc.extrasCabecalho, latexPastas: pastas, latexArquivos: arquivos };
    if (blocos !== st.doc.blocks) st.aplicarBlocos(blocos, { selecao: st.selecao, semHistorico: true });
    st.agendarSalvar();
    renderizarFolha();
    escreverDaFolha(false);
  }

  const NOME_GERADO = /^(?:[A-Za-z0-9][A-Za-z0-9_-]*\/)*[A-Za-z0-9][A-Za-z0-9_-]*$/u;
  /** Mensagem de erro, ou vazio quando o caminho serve. */
  function problemaDoCaminho(tipo: 'arquivo' | 'pasta', caminho: string): string {
    if (!caminhoValido(caminho)) return 'Este nome não pode ser usado.';
    if (existe(caminho)) return 'Já existe um item com este nome.';
    if (vivo.ativo()) return '';
    if (tipo === 'arquivo' && !caminho.endsWith('.tex')) return 'Aqui só entram arquivos .tex. A bibliografia fica em referencias.bib.';
    return NOME_GERADO.test(tipo === 'arquivo' ? caminho.slice(0, -4) : caminho) ? '' : 'Use letras sem acento, números, hífen ou sublinhado.';
  }

  function criar(tipo: 'arquivo' | 'pasta', caminho: string): string {
    const problema = problemaDoCaminho(tipo, caminho);
    if (problema) return problema;
    if (tipo === 'arquivo' && !ehArquivoDeTexto(caminho)) return 'Para imagens e outros binários, use Enviar arquivos.';
    concluirEdicao();
    if (tipo === 'arquivo') caminhoAtual = caminho;
    if (vivo.ativo()) {
      refletir(vivo.trocarArquivos([...st.doc.blocks, { id: st.novoIdBloco(), tipo, dados: tipo === 'arquivo' ? { caminho, texto: '' } : { caminho } }]));
    } else {
      const pastas = pastasDeclaradas(st.doc.extrasCabecalho);
      const arquivos = arquivosDeclarados(st.doc.extrasCabecalho);
      guardarGerado(st.doc.blocks, tipo === 'pasta' ? [...pastas, caminho] : pastas, tipo === 'arquivo' ? [...arquivos, caminho] : arquivos);
    }
    // O dialog ainda bloqueia o foco fora dele até o fim da confirmação.
    if (tipo === 'arquivo') queueMicrotask(() => editor.focar());
    return '';
  }

  const contido = (caminho: string, alvo: string): boolean => caminho === alvo || caminho.startsWith(`${alvo}/`);
  /** A pasta que ficou vazia continua na árvore, como no disco. */
  function conservarPasta(blocos: BlocoEstado[], caminho: string): BlocoEstado[] {
    const pasta = caminho.includes('/') ? caminho.slice(0, caminho.lastIndexOf('/')) : '';
    const temAlgo = [...arquivosDoProjeto(blocos).keys(), ...pastasDoProjeto(blocos)].some((c) => contido(c, pasta));
    return !pasta || temAlgo ? blocos : [...blocos, { id: st.novoIdBloco(), tipo: TIPO_BLOCO.PASTA, dados: { caminho: pasta } }];
  }

  function mover(de: string, pedido: string): string {
    const para = pedido.trim();
    const ehArquivo = /\.[^/]+$/u.test(de) || arquivosDoProjeto(st.doc.blocks).has(de);
    const problema = problemaDoCaminho(ehArquivo ? 'arquivo' : 'pasta', para);
    if (problema) return problema;
    if (ehArquivo && vivo.ativo() && !assetDe(de) && !ehArquivoDeTexto(para)) return 'Mantenha uma extensão de texto, como .tex.';
    concluirEdicao();
    const novo = (caminho: string): string => (contido(caminho, de) ? para + caminho.slice(de.length) : caminho);
    const raiz = principal();
    caminhoAtual = novo(caminhoAtual);
    abaAnterior = novo(abaAnterior);
    abas = abas?.map(novo) ?? null;
    noEditor = novo(noEditor);
    if (vivo.ativo()) refletir(vivo.trocarArquivos(conservarPasta(moverCaminho(st.doc.blocks, de, para), de), novo(raiz)));
    else {
      guardarGerado(st.doc.blocks.map((b) => (b.arquivo && contido(b.arquivo, de) ? { ...b, arquivo: novo(b.arquivo) } : b)),
        pastasDeclaradas(st.doc.extrasCabecalho).map(novo), arquivosDeclarados(st.doc.extrasCabecalho).map(novo));
    }
    return '';
  }

  async function excluir(no: NoDoProjeto): Promise<void> {
    if (contido(principal(), no.caminho)) { definirEstado('O documento principal não pode ser excluído.'); return; }
    const sim = await confirmar({
      titulo: no.tipo === 'pasta' ? 'Excluir pasta?' : 'Excluir arquivo?',
      texto: `“${no.caminho}” ${no.tipo === 'pasta' ? 'e tudo o que há nela sai' : 'sai'} do projeto${vivo.ativo() ? '' : ', junto com o conteúdo dele na folha'}. Dá para desfazer.`,
      botoes: [{ valor: false, rotulo: 'cancelar' }, { valor: true, rotulo: 'excluir', perigo: true }],
    });
    if (!sim) return;
    concluirEdicao();
    if (contido(noEditor, no.caminho)) noEditor = '';
    if (vivo.ativo()) refletir(vivo.trocarArquivos(conservarPasta(excluirCaminho(st.doc.blocks, no.caminho), no.caminho)));
    else {
      const fica = (caminho: string): boolean => !contido(caminho, no.caminho);
      guardarGerado(st.doc.blocks.filter((b) => b.tipo === TIPO_BLOCO.REFERENCIA ? fica(ARQUIVO_BIB) : !b.arquivo || fica(b.arquivo)),
        pastasDeclaradas(st.doc.extrasCabecalho).filter(fica), arquivosDeclarados(st.doc.extrasCabecalho).filter(fica));
    }
  }

  async function enviar(pasta: string, arquivos: File[]): Promise<void> {
    const entradas = new Map<string, Uint8Array>();
    const recusados: string[] = [];
    for (const arquivo of arquivos) {
      const caminho = caminhoValido(pasta ? `${pasta}/${arquivo.name}` : arquivo.name);
      if (caminho && arquivo.size <= 50 * 1024 * 1024) entradas.set(caminho, new Uint8Array(await arquivo.arrayBuffer()));
      else recusados.push(arquivo.name);
    }
    const repetidos = [...entradas.keys()].filter(existe);
    if (repetidos.length && !await confirmar({
      titulo: 'Substituir arquivos?', texto: `Já estão no projeto: ${repetidos.join(', ')}.`,
      botoes: [{ valor: false, rotulo: 'cancelar' }, { valor: true, rotulo: 'substituir', principal: true }],
    })) return;
    const { blocos, assets } = await blocosDosArquivos(entradas, [], st.novoIdBloco);
    const perdidos = new Set<string>();
    for (const [asset, bytes] of assets) {
      try {
        await gravarImagemNaPastaDoProjeto(asset, new Blob([bytes as BlobPart]));
        if (!await lerArquivoGuardado(asset)) perdidos.add(asset);
      } catch { perdidos.add(asset); }
    }
    const prontos = blocos.filter((bloco) => {
      if (!perdidos.has(String(bloco.dados.asset ?? ''))) return true;
      recusados.push(nomeBase(String(bloco.dados.caminho)));
      return false;
    });
    if (prontos.length) {
      concluirEdicao();
      const trocados = new Set(prontos.map((bloco) => bloco.dados.caminho));
      caminhoAtual = String(prontos[0].dados.caminho);
      refletir(vivo.trocarArquivos([
        ...st.doc.blocks.filter((b) => b.tipo !== TIPO_BLOCO.ARQUIVO || !trocados.has(b.dados.caminho)), ...prontos,
      ]));
    }
    if (recusados.length) definirEstado(`Não foi possível guardar: ${recusados.join(', ')}.`);
  }

  async function baixarArquivo(caminho: string): Promise<void> {
    concluirEdicao();
    const asset = assetDe(caminho);
    const bloco = st.doc.blocks.find((b) => b.tipo === TIPO_BLOCO.ARQUIVO && b.dados.caminho === caminho);
    const bytes = asset ? await lerArquivoGuardado(asset)
      : bloco ? bytesDoTexto(String(bloco.dados.texto ?? ''), bloco.dados.codificacao)
        : new TextEncoder().encode(separarMarcadores(texDoArquivo(caminho, texCompleto(), st.doc.blocks, gerarBib(st.doc))).texto);
    if (bytes) baixarBytes(nomeBase(caminho), bytes);
    else definirEstado(`Não encontrei ${nomeBase(caminho)} no armazenamento.`);
  }

  // -------------------------------------------------------------------------
  // Estrutura do arquivo, problemas e navegação
  // -------------------------------------------------------------------------

  type ItemContorno = Local & { texto: string; nivel: number };
  /** Importação antiga, sem os arquivos originais: os títulos vêm do parser e apontam para o bloco. */
  function contornoDoArquivo(): ItemContorno[] {
    const itens: ItemContorno[] = indice.contorno.filter((item) => item.arquivo === caminhoAtual);
    if (vivo.ativo() || !temFolhasPosicionaisLatex(st.doc.metadadosAcademicos, st.doc.blocks)) return itens;
    const onde = new Map(editor.faixas().map((faixa) => [faixa.id, faixa.de]));
    const extras = entradasDoSumarioLatex(st.doc.metadadosAcademicos, st.doc.blocks).flatMap((entrada) => {
      const pos = entrada.blocoId ? onde.get(entrada.blocoId) : undefined;
      return pos === undefined ? [] : [{
        arquivo: caminhoAtual, pos, linha: codigo.value.slice(0, pos).split('\n').length,
        texto: textoSimples(entrada.titulo) || '(sem título)', nivel: Math.max(0, entrada.nivel - 1),
      }];
    });
    return [...itens, ...extras].sort((a, b) => a.pos - b.pos);
  }

  const gruposFechados = new Set<string>();
  function desenharEstrutura(): void {
    if (!estrutura.open) return;
    const itens = contornoDoArquivo();
    const caixa = estrutura.querySelector('div')!;
    const pais: { nivel: number; fechado: boolean }[] = [];
    caixa.replaceChildren(...itens.map((item, i) => {
      while (pais.length && pais[pais.length - 1].nivel >= item.nivel) pais.pop();
      const linha = document.createElement('div');
      linha.className = 'latex-contorno-linha';
      linha.hidden = pais.some((pai) => pai.fechado);
      linha.style.paddingLeft = `${pais.length * 12}px`;
      const botao = document.createElement('button');
      botao.type = 'button';
      botao.textContent = item.texto;
      botao.title = `Linha ${item.linha}`;
      botao.onclick = () => ir(item);
      if (itens[i + 1]?.nivel > item.nivel) {
        const chave = `${item.arquivo}/${item.nivel}/${item.texto}`;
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
          desenharEstrutura();
          caixa.children[i]?.querySelector('button')?.focus({ preventScroll: true });
        };
        linha.append(seta);
      } else botao.style.marginLeft = '18px';
      linha.append(botao);
      return linha;
    }));
    if (!itens.length) caixa.textContent = 'Sem seções neste arquivo';
  }
  estrutura.addEventListener('toggle', desenharEstrutura);

  function linhaDoOffset(texto: string, pos: number): number {
    let n = 1;
    for (let i = 0; i < pos && i < texto.length; i += 1) if (texto.charCodeAt(i) === 10) n += 1;
    return n;
  }

  function atualizarIndice(): void {
    clearTimeout(timerIndice);
    if (noEditor === caminhoAtual && /\.(?:tex|ltx|bib)$/iu.test(caminhoAtual)) fontes.set(caminhoAtual, codigo.value);
    if (!vivo.ativo() && caminhoAtual !== ARQUIVO_BIB) {
      const bib = gerarBib({ ...st.doc, nocite: true });
      if (bib) fontes.set(ARQUIVO_BIB, bib);
      else fontes.delete(ARQUIVO_BIB);
    }
    const diagArquivo = noEditor === caminhoAtual && /\.(?:tex|ltx)$/iu.test(caminhoAtual)
      ? diagnosticar(codigo.value, !vivo.ativo(), [...fontes].filter(([nome]) => /\.(?:tex|ltx)$/iu.test(nome)).map(([, fonte]) => fonte), fonteDoModelo)
      : [];
    if (/\.bib$/iu.test(caminhoAtual)) {
      const { ocorrencias } = coletarCitacoesDasFontes(fontes);
      const contagens = new Map<string, number>();
      for (const oc of ocorrencias) contagens.set(oc.chave, (contagens.get(oc.chave) ?? 0) + 1);
      editor.definirContagemCitacoes(contagens);
    } else {
      editor.definirContagemCitacoes(null);
    }
    indice = indexar(fontes);
    desenharEstrutura();
    type SeveridadeProblema = 'erro' | 'aviso' | 'revisar';
    type ItemProblemaUI = {
      severidade: SeveridadeProblema;
      texto: string;
      arquivo: string;
      linha: number;
      pos: number;
      de?: number;
      ate?: number;
      remover?: () => void;
    };
    const severidadeDoIndice = (texto: string): SeveridadeProblema =>
      /não encontrado|incompleto|inválid|sem entrada/iu.test(texto) ? 'erro' : 'aviso';

    const todosProblemas: ItemProblemaUI[] = [
      ...diagArquivo.map((d) => {
        const trecho = codigo.value.slice(d.de, d.ate).trim();
        const severidade: SeveridadeProblema = d.tipo === 'revisar' ? 'revisar' : d.tipo === 'erro' ? 'erro' : 'aviso';
        return {
          severidade,
          texto: `${trecho ? `${trecho} — ` : ''}${d.mensagem}`,
          arquivo: caminhoAtual,
          linha: linhaDoOffset(codigo.value, d.de),
          pos: d.de,
          de: d.de,
          ate: d.ate,
          remover: d.remover ? () => editor.removerDiagnostico(d) : undefined,
        };
      }),
      ...indice.problemas.map((p) => ({ ...p, severidade: severidadeDoIndice(p.texto) })),
      ...problemasBib.map((p) => ({
        ...p,
        severidade: (p.tipo === 'chave_duplicada' ? 'aviso' : 'erro') as SeveridadeProblema,
      })),
    ];

    const limiteDoc = codigo.value.length;
    const marcasNoEditor = [
      ...diagArquivo,
      ...todosProblemas
        .filter((p) => p.arquivo === caminhoAtual && p.de !== undefined && p.ate !== undefined && p.de >= 0 && p.ate > p.de && p.ate <= limiteDoc)
        .filter((p) => !diagArquivo.some((d) => d.de === p.de && d.ate === p.ate))
        .map((p) => ({
          de: p.de!,
          ate: p.ate!,
          tipo: p.severidade,
          mensagem: p.texto,
        })),
    ];
    if (noEditor === caminhoAtual) editor.diagnosticos(marcasNoEditor);

    problemas.hidden = !todosProblemas.length;
    const nErros = todosProblemas.filter((p) => p.severidade === 'erro').length;
    const nAvisos = todosProblemas.filter((p) => p.severidade === 'aviso').length;
    const nRevisar = todosProblemas.filter((p) => p.severidade === 'revisar').length;
    const resumoSpan = problemas.querySelector('summary > span')!;
    resumoSpan.className = 'latex-problemas-badges';
    resumoSpan.replaceChildren(
      ...[
        nErros ? { cls: 'prob-badge prob-erro', txt: `✕ ${nErros} ${nErros === 1 ? 'erro' : 'erros'}` } : null,
        nAvisos ? { cls: 'prob-badge prob-aviso', txt: `⚠ ${nAvisos} ${nAvisos === 1 ? 'aviso' : 'avisos'}` } : null,
        nRevisar ? { cls: 'prob-badge prob-revisar', txt: `◉ ${nRevisar} para revisar` } : null,
      ].filter((x): x is { cls: string; txt: string } => x !== null).map(({ cls, txt }) => {
        const b = document.createElement('span');
        b.className = cls;
        b.textContent = txt;
        return b;
      }),
    );

    const rotuloSev: Record<SeveridadeProblema, string> = { erro: 'Erro', aviso: 'Aviso', revisar: 'Revisar' };
    problemas.querySelector('div')!.replaceChildren(...todosProblemas.map((item) => {
      const linhaEl = document.createElement('div');
      linhaEl.className = `latex-problema-item latex-problema-${item.severidade}`;
      const botao = document.createElement('button');
      botao.type = 'button';
      const cab = document.createElement('span');
      cab.className = 'latex-problema-linha';
      const tag = document.createElement('span');
      tag.className = `prob-badge prob-${item.severidade}`;
      tag.textContent = rotuloSev[item.severidade];
      const msg = document.createElement('span');
      msg.className = 'latex-problema-msg';
      msg.textContent = item.texto;
      cab.append(tag, msg);
      const origem = document.createElement('small');
      origem.textContent = `${item.arquivo} · linha ${item.linha}`;
      botao.append(cab, origem);
      botao.onclick = () => {
        ir(item);
        if (item.de !== undefined && item.ate !== undefined && item.ate > item.de) {
          editor.destacarEdicao({ de: item.de, ate: item.ate });
        }
      };
      linhaEl.append(botao);
      if (item.remover) {
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'latex-problema-remover';
        rem.textContent = 'Remover';
        rem.onclick = (e) => { e.stopPropagation(); item.remover!(); };
        linhaEl.append(rem);
      }
      return linhaEl;
    }));
  }

  function fecharMenuFerramentas(): void {
    ferramentasMenu.hidden = true;
    ferramentasBtn.setAttribute('aria-expanded', 'false');
  }

  function arquivoBibDaReferencia(bloco: BlocoEstado): string | undefined {
    if (!vivo.ativo()) return existe(ARQUIVO_BIB) ? ARQUIVO_BIB : undefined;
    const chave = String(bloco.dados.chave ?? '');
    const origem = vivo.arquivoDoBloco(bloco.id);
    const arquivos = arquivosDoProjeto(st.doc.blocks);
    if (origem && /\.bib$/iu.test(origem) && trechoDaReferenciaNoBib(chave, arquivos.get(origem)?.texto ?? '')) return origem;
    for (const [caminho, arquivo] of arquivos) {
      if (/\.bib$/iu.test(caminho) && trechoDaReferenciaNoBib(chave, arquivo.texto ?? '')) return caminho;
    }
  }

  function encontrarArquivoBib(): string {
    if (/\.bib$/iu.test(caminhoAtual) && fontes.has(caminhoAtual)) return caminhoAtual;
    if (fontes.has(ARQUIVO_BIB)) return ARQUIVO_BIB;
    for (const caminho of fontes.keys()) {
      if (/(?:^|\/)referencias\.bib$/iu.test(caminho)) return caminho;
    }
    for (const caminho of fontes.keys()) {
      if (/\.bib$/iu.test(caminho)) return caminho;
    }
    return ARQUIVO_BIB;
  }

  function aplicarNovoBib(arquivoBib: string, novoTexto: string): void {
    abrirArquivo(arquivoBib);
    editor.definirTexto(novoTexto);
    fontes.set(arquivoBib, novoTexto);
    if (vivo.ativo()) aplicarImportado();
    else aplicarBibliografia();
    problemasBib = [];
    atualizarIndice();
  }

  comentarBtn.addEventListener('mousedown', (e) => e.preventDefault());
  comentarBtn.addEventListener('click', () => {
    if (assetDe(caminhoAtual)) return;
    editor.alternarComentario();
  });

  ferramentasBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const abrir = ferramentasMenu.hidden;
    ferramentasMenu.hidden = !abrir;
    ferramentasBtn.setAttribute('aria-expanded', String(abrir));
  });
  document.addEventListener('click', (e) => {
    if (!ferramentasMenu.hidden && !ferramentasMenu.contains(e.target as Node) && e.target !== ferramentasBtn) {
      fecharMenuFerramentas();
    }
  });
  ferramentasMenu.addEventListener('click', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-bib-acao]');
    if (!item) return;
    fecharMenuFerramentas();
    atualizarIndice();
    const arquivoBib = encontrarArquivoBib();
    const bibTexto = fontes.get(arquivoBib) ?? '';
    const acao = item.dataset.bibAcao;

    if (acao === 'limpar') {
      if (!bibTexto.trim()) { definirEstado(`O arquivo ${arquivoBib} está vazio.`); return; }
      const { citadas, nociteTodos } = coletarCitacoesDasFontes(fontes);
      if (nociteTodos) {
        definirEstado('O documento usa \\nocite{*}; todas as referências do .bib entram na bibliografia.');
        return;
      }
      const { novoTexto, removidas, mantidas } = removerReferenciasNaoCitadas(bibTexto, citadas);
      if (!removidas.length) {
        definirEstado(`Todas as ${mantidas} referência(s) de ${arquivoBib} estão citadas.`);
        return;
      }
      const n = removidas.length;
      const plural = n === 1 ? 'referência não citada' : 'referências não citadas';
      const mantidasTexto = mantidas === 1
        ? 'A referência citada no texto continua intacta.'
        : `As ${mantidas} referências citadas no texto continuam intactas.`;
      const resumo = document.createElement('div');
      resumo.className = 'bib-confirmar-corpo';
      resumo.innerHTML = `
        <div class="bib-confirmar-metricas">
          <span class="bib-metrica bib-metrica-remover"><strong>${n}</strong> para remover</span>
          <span class="bib-metrica bib-metrica-manter"><strong>${mantidas}</strong> mantidas</span>
        </div>
        <div class="bib-confirmar-lista" role="list" aria-label="Chaves que serão removidas"></div>
        <p class="bib-confirmar-dica">Você pode desfazer esta alteração com <kbd>Ctrl+Z</kbd> no editor LaTeX.</p>`;
      const lista = resumo.querySelector<HTMLElement>('.bib-confirmar-lista')!;
      for (const chave of removidas) {
        const chip = document.createElement('code');
        chip.className = 'bib-confirmar-chave';
        chip.setAttribute('role', 'listitem');
        chip.textContent = chave;
        lista.append(chip);
      }
      void confirmar({
        titulo: `Remover ${n} ${plural}?`,
        texto: `Estas entradas não aparecem em nenhum \\cite do projeto e serão removidas de ${arquivoBib}. ${mantidasTexto}`,
        conteudo: resumo,
        botoes: [
          { valor: false, rotulo: 'Cancelar' },
          { valor: true, rotulo: n === 1 ? 'Remover referência' : `Remover ${n} referências`, perigo: true },
        ],
      }).then((ok) => {
        if (!ok) return;
        aplicarNovoBib(arquivoBib, novoTexto);
        definirEstado(`${n} ${plural} removida(s) (${mantidas} mantida(s)).`);
      });
      return;
    }

    if (acao === 'ordenar') {
      if (!bibTexto.trim()) { definirEstado(`O arquivo ${arquivoBib} está vazio.`); return; }
      const { novoTexto, total } = ordenarEFormatarBib(bibTexto);
      if (novoTexto.trim() === bibTexto.trim()) {
        definirEstado(`${arquivoBib} já está ordenado e formatado (${total} entrada(s)).`);
        return;
      }
      aplicarNovoBib(arquivoBib, novoTexto);
      definirEstado(`${arquivoBib} ordenado e formatado (${total} entrada(s)).`);
      return;
    }

    if (acao === 'verificar') {
      const diag = diagnosticarBibliografia(fontes, bibTexto, arquivoBib);
      problemasBib = diag.problemas;
      atualizarIndice();
      if (diag.problemas.length) problemas.open = true;
      definirEstado(
        `Bibliografia (${arquivoBib}): ${diag.quebradas} citação(ões) quebrada(s), ${diag.duplicadas} duplicada(s), ${diag.naoCitadas.length} não citada(s).`,
      );
      return;
    }

    if (acao === 'orfaos') {
      if (!vivo.ativo()) {
        definirEstado('A limpeza de arquivos órfãos está disponível em projetos LaTeX importados com múltiplos arquivos.');
        return;
      }
      concluirEdicao();
      const arquivos = [...arquivosDoProjeto(st.doc.blocks).values()];
      const { imagens, tex, emUso } = encontrarArquivosOrfaos(arquivos, principal());
      const todos = [...imagens, ...tex];
      if (!todos.length) {
        definirEstado(`Nenhuma imagem ou arquivo .tex órfão encontrado (${emUso} em uso).`);
        return;
      }
      const n = todos.length;
      const resumo = document.createElement('div');
      resumo.className = 'bib-confirmar-corpo';
      const metricas = [
        imagens.length ? `<span class="bib-metrica bib-metrica-remover"><strong>${imagens.length}</strong> ${imagens.length === 1 ? 'imagem órfã' : 'imagens órfãs'}</span>` : '',
        tex.length ? `<span class="bib-metrica bib-metrica-remover"><strong>${tex.length}</strong> ${tex.length === 1 ? 'arquivo .tex órfão' : 'arquivos .tex órfãos'}</span>` : '',
        `<span class="bib-metrica bib-metrica-manter"><strong>${emUso}</strong> em uso</span>`,
      ].filter(Boolean).join('');
      resumo.innerHTML = `
        <div class="bib-confirmar-metricas">${metricas}</div>
        <div class="orfaos-confirmar-lista" role="list" aria-label="Arquivos órfãos selecionados para remoção"></div>
        <p class="bib-confirmar-dica">Desmarque qualquer arquivo que deseje manter. Você pode desfazer depois com <kbd>Ctrl+Z</kbd>.</p>`;
      const lista = resumo.querySelector<HTMLElement>('.orfaos-confirmar-lista')!;
      const checkboxes: HTMLInputElement[] = [];
      for (const caminho of todos) {
        const label = document.createElement('label');
        label.className = 'orfaos-confirmar-item';
        label.setAttribute('role', 'listitem');
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = true;
        cb.value = caminho;
        checkboxes.push(cb);
        const code = document.createElement('code');
        code.textContent = caminho;
        const tipo = document.createElement('span');
        tipo.className = 'orfaos-tipo';
        tipo.textContent = imagens.includes(caminho) ? 'imagem' : 'tex';
        label.append(cb, code, tipo);
        lista.append(label);
      }
      void confirmar({
        titulo: `Remover ${n} ${n === 1 ? 'arquivo órfão' : 'arquivos órfãos'}?`,
        texto: 'Estes arquivos não são referenciados por nenhum \\includegraphics, \\input ou \\include a partir do documento principal.',
        conteudo: resumo,
        botoes: [
          { valor: false, rotulo: 'Cancelar' },
          { valor: true, rotulo: 'Remover selecionados', perigo: true },
        ],
      }).then((ok) => {
        if (!ok) return;
        const escolhidos = checkboxes.filter((cb) => cb.checked).map((cb) => cb.value);
        if (!escolhidos.length) {
          definirEstado('Nenhum arquivo selecionado para remoção.');
          return;
        }
        concluirEdicao();
        let blocos = st.doc.blocks;
        for (const caminho of escolhidos) {
          if (contido(noEditor, caminho)) noEditor = '';
          blocos = conservarPasta(excluirCaminho(blocos, caminho), caminho);
        }
        abas = abas?.filter((aba) => !escolhidos.includes(aba)) ?? null;
        if (escolhidos.includes(caminhoAtual)) caminhoAtual = principal();
        refletir(vivo.trocarArquivos(blocos));
        definirEstado(`${escolhidos.length} ${escolhidos.length === 1 ? 'arquivo órfão removido' : 'arquivos órfãos removidos'}.`);
      });
    }
  });

  function ir(local: Local): void {
    ignorarFolha = ignorarCodigo = performance.now() + 700;
    abrirArquivo(local.arquivo);
    editor.ir(local.pos);
    selecionarDoCursor(true);
  }
  editor.aoSeguir((pos) => {
    if (fontes.get(caminhoAtual) !== codigo.value) atualizarIndice();
    const local = indice.resolver(caminhoAtual, pos);
    if (local) ir(local);
  });

  // -------------------------------------------------------------------------
  // Dobras do código acompanhando as pilhas da folha (opcional, no menu)
  // -------------------------------------------------------------------------

  const salvas = new Map<string, number[]>();
  const sincronizar = document.getElementById('sincronizar-empilhamento');
  const chaveSync = 'meutemplate-sincronizar-empilhamento';
  let sync = ler(chaveSync) === 'sim';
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
    if (folhaUnicaLigada()) return;   // dobrar o código não tira o autor da folha em foco
    const botao = botoesTextuais[grupo];
    if (botao && !botao.hidden && (botao.getAttribute('aria-checked') === 'true') !== fechar) botao.click();
  }
  function aplicarPilhas(): void {
    if (!sync || !ligado() || !caminhoAtual.endsWith('.tex')) return;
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
    editor.sincronizarDobras(dobrasDaPilha(codigo.value, editor.faixas(), ocultos,
      raiz.hasAttribute('data-pretextuais-empilhados'), raiz.hasAttribute('data-postextuais-empilhados'),
      !!paginas?.querySelector('.papel[data-pilha-quantidade] .capitulo-referencias')));
  }
  mostrarSync();
  sincronizar?.addEventListener('click', () => {
    sync = !sync;
    lembrar(chaveSync, sync ? 'sim' : 'nao');
    mostrarSync();
    ultimoBloco = '';
    selecaoVista = null;
    if (!sync) {
      clearTimeout(timerSelecao);
      clearTimeout(timerSelecaoFolha);
      editor.destacarSelecao(null);
      if (temRealce()) CSS.highlights.delete('selecao-codigo');
      editor.sincronizarDobras([]);
    }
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
    const id = faixaAte(editor.faixas(), pos)?.id;
    if (id) definirPilhaCapitulo(fechada && !capituloEmpilhado(id), id);
    queueMicrotask(aplicarPilhas);
  });

  // -------------------------------------------------------------------------
  // Cursor, seleção e rolagem entre o código e a folha
  // -------------------------------------------------------------------------

  function mostrarSelecaoNaFolha(): void {
    const id = st.selecao;
    if (!sync || !id || !ligado()) return;
    // Selecionar não muda a composição: repintar o realce basta (e não recompõe as folhas).
    medir('latex.mostrarSelecao', () => deps.mostrarSelecao());
    if (alvosDoBloco(id)[0]) destacarNaFolha(id);
  }

  function selecionarDoCursor(imediato: boolean): void {
    if (!sync) return;
    const id = faixaEm(editor.faixas(), editor.cursor())?.id;
    if (!id || id === st.selecao || !st.doc.blocks.some((bloco) => bloco.id === id)) return;
    selecaoVista = id;
    st.selecionar(id);
    clearTimeout(timerSelecao);
    if (imediato) mostrarSelecaoNaFolha();
    else timerSelecao = setTimeout(mostrarSelecaoNaFolha, ESPERA_SELECAO_MS);
  }
  editor.aoAndarCursor((mouse) => selecionarDoCursor(mouse));

  // Ignora o evento de retorno da rolagem programática.
  let ignorarFolha = 0;
  let ignorarCodigo = 0;
  let quadro = 0;
  let ultimoBloco = '';
  let timerLugar: ReturnType<typeof setTimeout> | undefined;
  const agendarLugar = (): void => { clearTimeout(timerLugar); timerLugar = setTimeout(guardarLugares, 300); };
  hospedeiro.addEventListener('keyup', agendarLugar);
  hospedeiro.addEventListener('pointerup', agendarLugar);
  window.addEventListener('pagehide', guardarLugares);
  editor.aoRolar((pos) => {
    agendarLugar();
    if (!sync || !ligado() || restaurando || performance.now() < ignorarCodigo) return;
    const id = faixaEm(editor.faixas(), pos)?.id ?? '';
    ultimoBloco = id;
    const alvo = id && trechoAMostra(alvosDoBloco(id));
    if (!alvo) return;
    trazerFolhaDe(alvo);
    const delta = alvo.getBoundingClientRect().top - area.getBoundingClientRect().top - area.clientHeight / 3;
    if (Math.abs(delta) < 2) return;
    ignorarFolha = performance.now() + 120;
    area.scrollTop += delta;
  });
  const iniciarRolagemFolha = (): void => { ignorarFolha = 0; };
  area.addEventListener('wheel', iniciarRolagemFolha, { passive: true });
  area.addEventListener('touchmove', iniciarRolagemFolha, { passive: true });
  area.addEventListener('pointerdown', (e) => {
    // Ao mudar a altura da pilha a folha pode rolar sem intenção de andar no código.
    if (e.target instanceof Element && e.target.closest('.pilha-capitulo-controle')) ignorarFolha = ignorarCodigo = performance.now() + 900;
    else {
      iniciarRolagemFolha();
      // Clicar na folha nunca deve deixar o scroll programático do código puxar a folha de volta.
      ignorarCodigo = performance.now() + 450;
    }
  });
  hospedeiro.addEventListener('wheel', () => { ignorarCodigo = 0; ultimoBloco = ''; }, { passive: true });
  area.addEventListener('scroll', () => {
    if (!sync || !ligado() || restaurando || quadro || performance.now() < ignorarFolha || !editor.faixas().length) return;
    quadro = requestAnimationFrame(() => {
      quadro = 0;
      if (!sync || !ligado() || performance.now() < ignorarFolha) return;
      const y = area.getBoundingClientRect().top + area.clientHeight / 3;
      let menor = Infinity;
      let id = '';
      // Busca a página antes de medir blocos para limitar o custo por quadro.
      const paginas = area.querySelectorAll('.papel:not(.pretextual-empilhada-oculta, .capitulo-empilhada-oculta, .postextual-empilhada-oculta, .folha-unica-oculta)');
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
      // Rolar a folha não troca o arquivo aberto: quem troca é a árvore ou um clique no texto.
      const faixa = editor.faixas().find((f) => f.id === id);
      if (!faixa) return;
      ultimoBloco = id;
      ignorarCodigo = performance.now() + 160;
      editor.rolarParaPosicao(faixa.de);
    });
  });

  document.addEventListener('artbook:antes-historico', concluirEdicao);
  document.addEventListener('artbook:restaurar-fonte', (evento) => {
    clearTimeout(timerFolha);
    clearTimeout(timerSelecao);
    vivo.esquecer();
    if (!ligado()) return;
    const fonte = (evento as CustomEvent<st.FonteHistorico | undefined>).detail;
    if (fonte && existe(fonte.arquivo)) caminhoAtual = fonte.arquivo;
    definirEstado('');
    assinaturaEscrita = '';
    escreverDaFolha(false);
    if (!fonte || fonte.arquivo !== caminhoAtual) return;
    if (!vivo.ativo()) {
      editor.definirTexto(fonte.texto);
      textoEscrito = fonte.texto;
      atualizarIndice();
    }
    if (editor.temFoco()) editor.ir(fonte.cursor);
  });
  editor.aoPerderFoco(() => {
    concluirEdicao();
    setTimeout(() => {
      if (!painel.contains(document.activeElement) && !estado.textContent && !timer) escreverDaFolha(false);
    }, 0);
  });

  divisor.addEventListener('pointerdown', (evento) => {
    if (!(evento instanceof PointerEvent) || evento.button !== 0) return;
    evento.preventDefault();
    const app = painel.parentElement;
    if (!app) return;
    divisor.setPointerCapture(evento.pointerId);
    // O arrasto muda a largura a cada quadro: a grade não pode animar entre eles.
    document.documentElement.setAttribute('data-latex-arrastando', 'sim');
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
      document.documentElement.removeAttribute('data-latex-arrastando');
      divisor.removeEventListener('pointermove', mover);
      divisor.removeEventListener('pointerup', soltar);
      divisor.removeEventListener('pointercancel', soltar);
      divisor.removeEventListener('lostpointercapture', soltar);
    };
    divisor.addEventListener('pointermove', mover);
    divisor.addEventListener('pointerup', soltar);
    divisor.addEventListener('pointercancel', soltar);
    divisor.addEventListener('lostpointercapture', soltar);
  });

  // Largura da árvore: arrasto ou setas do teclado, lembrada entre sessões.
  const divisorArvore = painel.querySelector<HTMLElement>('.latex-divisor-arvore')!;
  const larguraArvore = (px: number): void => {
    const largura = Math.round(limitar(px, 170, Math.max(170, painel.clientWidth * 0.5)));
    painel.style.setProperty('--latex-arvore', `${largura}px`);
    lembrar(CHAVE_ARVORE, String(largura));
  };
  divisorArvore.addEventListener('pointerdown', (evento) => {
    if (evento.button) return;
    evento.preventDefault();
    divisorArvore.setPointerCapture(evento.pointerId);
    const mover = (atual: PointerEvent): void => larguraArvore(atual.clientX - painel.getBoundingClientRect().left);
    divisorArvore.addEventListener('pointermove', mover);
    divisorArvore.addEventListener('lostpointercapture', () => divisorArvore.removeEventListener('pointermove', mover), { once: true });
  });
  divisorArvore.addEventListener('keydown', (evento) => {
    const passo = evento.key === 'ArrowLeft' ? -16 : evento.key === 'ArrowRight' ? 16 : 0;
    if (!passo) return;
    evento.preventDefault();
    larguraArvore(painel.querySelector('.painel-latex-arvore')!.clientWidth + passo);
  });

  // -------------------------------------------------------------------------
  // Ligar e desligar
  // -------------------------------------------------------------------------

  function alternarPastas(proximo = painel.dataset.pastas !== 'sim'): void {
    painel.dataset.pastas = proximo ? 'sim' : 'nao';
    botaoPastas.hidden = proximo;
    lembrar(CHAVE_PASTAS, proximo ? 'sim' : 'nao');
  }
  botaoPastas.addEventListener('click', () => {
    alternarPastas(true);
    painel.querySelector<HTMLElement>('.arq-topo button')?.focus();
  });

  /** No modo LaTeX a navegação é pelos arquivos: o painel de seções e blocos recolhe e volta ao sair. */
  function recolherPainelEsquerdo(recolher: boolean): void {
    const recolhido = document.documentElement.dataset.painelEsq === 'recolhido';
    if (recolher) {
      lembrar(CHAVE_PAINEL_RECOLHIDO, recolhido ? 'nao' : 'sim');
      if (!recolhido) document.getElementById('recolher-painel-esq')?.click();
    } else {
      if (recolhido && ler(CHAVE_PAINEL_RECOLHIDO) === 'sim') document.getElementById('abrir-painel-esq')?.click();
      lembrar(CHAVE_PAINEL_RECOLHIDO, 'nao');
    }
  }

  /** Duração da transição declarada no CSS (0 sem bancada, com movimento reduzido ou no boot). */
  function duracaoDoPainel(): number {
    const valor = getComputedStyle(document.documentElement).getPropertyValue('--painel-anim-dur').trim();
    if (valor.endsWith('ms')) return Math.max(0, parseFloat(valor) || 0);
    if (valor.endsWith('s')) return Math.max(0, (parseFloat(valor) || 0) * 1000);
    return 0;
  }

  let timerFimPainel: ReturnType<typeof setTimeout> | undefined;
  function cancelarFimPainel(): void {
    if (timerFimPainel === undefined) return;
    clearTimeout(timerFimPainel);
    timerFimPainel = undefined;
  }

  /**
   * Deixa o painel visível ainda na pose fechada e força o estilo antes de abrir.
   * É o que permite a coluna do LaTeX e a do painel esquerdo animarem juntas
   * quando o clique em "Editor LaTeX" também recolhe o painel esquerdo.
   */
  function prepararAberturaPainel(): void {
    const duracao = duracaoDoPainel();
    if (!(duracao > 0) || !window.matchMedia('(min-width: 681px)').matches) return;
    cancelarFimPainel();
    if (painel.hidden || barra.hidden) {
      painel.hidden = false;
      barra.hidden = false;
      // Com data-modo-latex ainda em "nao", a pose é a fechada (translateX(-100%),
      // coluna 0, linha 0). O reflow fixa também a posição esquerda atual.
      void painel.offsetWidth;
    }
  }

  function alternar(proximo = !ligado(), focar = true, animar = true): void {
    if (!proximo) concluirEdicao();
    const raiz = document.documentElement;
    const duracao = animar ? duracaoDoPainel() : 0;
    const animacao = duracao > 0 && window.matchMedia('(min-width: 681px)').matches;
    cancelarFimPainel();
    if (proximo) {
      if (animacao && (painel.hidden || barra.hidden)) {
        // Chamada sem prepararAberturaPainel (ex.: código): fixa a pose fechada.
        painel.hidden = false;
        barra.hidden = false;
        void painel.offsetWidth;
      } else {
        painel.hidden = false;
        barra.hidden = false;
      }
      raiz.dataset.modoLatex = 'sim';
    } else {
      raiz.dataset.modoLatex = 'nao';
      if (animacao) {
        // O CSS esconde (visibility) no fim; o atributo hidden só depois, para a saída aparecer.
        // A folga cobre o quadro em que o CSS ainda está terminando a transição.
        timerFimPainel = setTimeout(() => {
          timerFimPainel = undefined;
          if (ligado()) return;
          painel.hidden = true;
          barra.hidden = true;
        }, duracao + 20);
      } else {
        painel.hidden = true;
        barra.hidden = true;
      }
    }
    acomodarNavegador();
    const controle = document.querySelector('#modo-latex');
    controle?.setAttribute('aria-checked', String(proximo));
    controle?.setAttribute('aria-pressed', String(proximo));
    const valor = document.getElementById('valor-modo-latex');
    if (valor) valor.textContent = proximo ? 'Ligado' : 'Desligado';
    lembrar(CHAVE, proximo ? 'sim' : 'nao');
    if (proximo) {
      selecaoVista = st.selecao;
      escreverDaFolha(false);
      if (focar && !assetDe(caminhoAtual)) editor.focar();
    }
    document.dispatchEvent(new Event('artbook:historico'));
  }
  document.addEventListener('click', (evento) => {
    const alvo = evento.target instanceof Element ? evento.target.closest('#modo-latex') : null;
    if (!alvo) return;
    evento.preventDefault();
    if (!ligado()) prepararAberturaPainel();
    recolherPainelEsquerdo(!ligado());
    alternar();
  });

  /**
   * Texto selecionado na folha → trecho equivalente no código. Procura o texto (espaços livres) dentro
   * do bloco, na mesma ordem de ocorrência que tem na folha. Se a seleção atravessa formatação
   * (`\\emph{…}`) e o texto não aparece contínuo no código, não marca nada.
   */
  let timerSelecaoFolha: ReturnType<typeof setTimeout> | undefined;
  function destacarCampoInicial(campo: HTMLElement, faixa: Range): void {
    const bloco = st.doc.blocks.find((b) => b.id === campo.dataset.id);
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
    const destino = vivo.ativo() ? vivo.arquivoDoBloco(bloco.id) : arquivoDoBloco(bloco);
    if (destino) abrirArquivo(destino);
    const trecho = editor.faixas().find((f) => f.id === bloco.id);
    const alvo = trecho && trechoDoCampo(codigo.value.slice(trecho.de, trecho.ate), valor, inicio, fim);
    editor.destacarSelecao(alvo ? { de: trecho.de + alvo.de, ate: trecho.de + alvo.ate } : null);
  }

  function mostrarComandoGerador(bloco: Element): void {
    const comando = vivo.trechoDaLinha(bloco.getAttribute('data-id') ?? '');
    if (!comando) { editor.destacarSelecao(null); return; }
    if (comando.arquivo !== caminhoAtual) abrirArquivo(comando.arquivo);
    ignorarCodigo = performance.now() + 300;
    editor.destacarSelecao(comando);
  }

  function espelharSelecaoDaFolha(): void {
    timerSelecaoFolha = undefined;
    if (!sync || !ligado() || editor.temFoco()) return;
    const sel = document.getSelection();
    const noArea = !!sel && sel.rangeCount > 0 && area.contains(sel.anchorNode) && area.contains(sel.focusNode);
    const faixa = noArea ? sel.getRangeAt(0) : null;
    const alvo = faixa?.startContainer instanceof Element ? faixa.startContainer : faixa?.startContainer.parentElement;
    const campo = alvo?.closest<HTMLElement>('.papel-pretextual [data-pretextual-direct]');
    if (campo && faixa && (!faixa.collapsed || campo.contains(document.activeElement))) {
      destacarCampoInicial(campo, faixa);
      return;
    }
    const bloco = alvo?.closest('[data-id][data-nome]');
    if (bloco?.hasAttribute('data-gerado-latex')) { mostrarComandoGerador(bloco); return; }
    const id = bloco?.getAttribute('data-id');
    const texto = faixa ? faixa.toString().replace(/\s+/gu, ' ').trim() : '';
    // Num parágrafo compilado, o trecho impresso em que a seleção está diz o lugar com mais exatidão.
    const peca = alvo?.closest<HTMLElement>('[data-peca]');
    const origem = peca?.contains(faixa!.endContainer) ? vivo.trechoDaLinha(peca.dataset.peca!) : undefined;
    const el = origem ? peca : bloco;
    const trecho = origem ? (origem.arquivo === caminhoAtual ? origem : undefined)
      : id ? vivo.trechoDaLinha(id) ?? editor.faixas().find((f) => f.id === id) : undefined;
    if (!faixa || !el || !texto || !trecho) { editor.destacarSelecao(null); return; }
    const escapado = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
    const antes = document.createRange();
    antes.setStart(el, 0);
    antes.setEnd(faixa.startContainer, faixa.startOffset);
    const anteriores = [...antes.toString().replace(/\s+/gu, ' ').matchAll(new RegExp(escapado(texto), 'gu'))].length;
    const achados = [...codigo.value.slice(trecho.de, trecho.ate).matchAll(new RegExp(texto.split(' ').map(escapado).join('\\s+'), 'gu'))];
    const achado = achados[Math.min(anteriores, achados.length - 1)];
    editor.destacarSelecao(achado ? { de: trecho.de + achado.index, ate: trecho.de + achado.index + achado[0].length } : null);
  }
  /** Seleção no código → mesmo trecho pintado na folha. */
  function espelharSelecaoDoCodigo(de: number, ate: number): void {
    if (!temRealce()) return;
    const limpar = (): void => { CSS.highlights.delete('selecao-codigo'); };
    if (!sync || !ligado() || de === ate) { limpar(); return; }
    const faixaDoBloco = faixaEm(editor.faixas(), de);
    const id = faixaDoBloco?.id;
    const bruto = codigo.value.slice(de, ate);
    const trecho = textoVisivel(bruto);
    const el = id ? alvosDoBloco(id)[0] : undefined;
    if (!id || !el || !trecho) { limpar(); return; }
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
        if (visivel) {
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
    const antes = textoVisivel(codigo.value.slice(faixaDoBloco!.de, de));
    const anteriores = antes ? antes.split(trecho).length - 1 : 0;
    const faixas = alvosDoBloco(id).map((alvo) => rangeDoTrecho(alvo, trecho, anteriores)).filter((r): r is Range => r !== null);
    if (!faixas.length) { limpar(); return; }
    CSS.highlights.set('selecao-codigo', new Highlight(...faixas));
  }
  editor.aoSelecionar(espelharSelecaoDoCodigo);

  document.addEventListener('selectionchange', () => {
    if (!sync || !ligado()) return;
    clearTimeout(timerSelecaoFolha);
    timerSelecaoFolha = setTimeout(espelharSelecaoDaFolha, 160);
  });

  function agendarDaFolha(): void {
    // Digitar na folha redesenha a cada tecla; o código espera a pausa.
    clearTimeout(timerFolha);
    timerFolha = setTimeout(() => {
      timerFolha = undefined;
      if (aplicando || editor.temFoco() || !(ligado() || vivo.ativo())) return;
      const inicio = performance.now();
      escreverDaFolha(true);
      if (document.activeElement?.closest('.papel-pretextual [data-pretextual-direct]')) espelharSelecaoDaFolha();
      custoFolha = performance.now() - inicio;
    }, limitar(custoFolha, ESPERA_MIN_FOLHA_MS, ESPERA_MAX_FOLHA_MS));
  }

  document.addEventListener('artbook:documento-renderizado', () => {
    if (destacados.size) pintarDestaques();
    if (!aplicando) agendarDaFolha();
  });

  // O estado já mudou na hora em que a tecla entra na folha; o redesenho das páginas (centenas de
  // ms num documento grande) vem depois. Escutar a digitação encurta o caminho folha → código.
  area.addEventListener('input', (evento) => {
    if (evento.target instanceof Element && evento.target.closest('[data-campo]')) agendarDaFolha();
  });

  deps.ligarFormulas({
    abrir(peca) {
      if (!vivo.ativo() || !vivo.compilado()) return null;
      concluirEdicao();
      const formula = vivo.formula(peca);
      if ('aviso' in formula) { avisoRapido(formula.aviso); return null; }
      return formula.tex;
    },
    gravar(peca, tex) {
      const r = vivo.gravarFormula(peca, tex);
      if (r.avisos.length) { avisoRapido(r.avisos.join(' ')); return; }
      if (r.folhaMudou) renderizarFolha();
      escreverDaFolha(false, r.onde);
    },
  });

  // Clicar não redesenha a página: sem isto o código ficaria só na posição aproximada da rolagem.
  area.addEventListener('click', (evento) => {
    if (!sync || !ligado() || !(evento.target instanceof Element) || !evento.target.closest('[data-id][data-nome]')) return;
    const id = evento.target.closest('[data-id][data-nome]')?.getAttribute('data-id');
    const bloco = id && st.doc.blocks.find(item => item.id === id);
    if (bloco && bloco.tipo === TIPO_BLOCO.REFERENCIA) {
      const destino = arquivoBibDaReferencia(bloco);
      if (destino) {
        ignorarCodigo = performance.now() + 500;
        abrirArquivo(destino);
        const trecho = trechoDaReferenciaNoBib(String(bloco.dados.chave ?? ''), codigo.value);
        if (trecho) {
          editor.rolarParaPosicao(trecho.de);
          editor.destacarEdicao(trecho);
        }
        return;
      }
    }
    const gerado = evento.target.closest('[data-gerado-latex]');
    if (gerado) { mostrarComandoGerador(gerado); return; }
    selecaoVista = null;
    agendarDaFolha();
  });

  if (Number(ler(CHAVE_ARVORE)) >= 170) painel.style.setProperty('--latex-arvore', `${Number(ler(CHAVE_ARVORE))}px`);
  if (ler(CHAVE_PASTAS) === 'nao') alternarPastas(false);
  if (ler(CHAVE) === 'sim') {
    // A restauração do modo no boot não anima (nem o recolhimento do painel esquerdo).
    const raiz = document.documentElement;
    const semAnimacao = raiz.hasAttribute('data-painel-sem-anim');
    raiz.setAttribute('data-painel-sem-anim', '');
    try {
      // Quem já usava o modo antes da árvore de arquivos ainda tem o painel de seções aberto.
      if (ler(CHAVE_PAINEL_RECOLHIDO) === null) recolherPainelEsquerdo(true);
      alternar(true, false, false);
      void painel.offsetWidth;
    } finally {
      if (!semAnimacao) raiz.removeAttribute('data-painel-sem-anim');
    }
  }
}
