// filepath: web/src/app/barra.ts
// ============================================================================
// AÇÕES DA BARRA, ATALHOS DE TECLADO E EXPORTAÇÃO.
//
// Colaborar/sair, carregar o exemplo, limpar, imprimir, exportar (.tex, .bib,
// figuras) e os atalhos globais (Ctrl+Z/Y, Ctrl+S, Delete no bloco/imagem escolhidos).
// O editor de folha trata as teclas que são dele; aqui só as que são do app.
// ============================================================================

import { $, elArea, elPaginas } from './dom.ts';
import { estado } from './estado.ts';
import * as st from '../state.ts';
import { gerarBib, gerarTeX } from '../exportar.ts';
import { pacoteDoPerfil } from '../perfis/exportacao-latex.mts';
import { exportacaoLatexDisponivel, ICONE_DA_MARCA } from '../perfis/documento.mts';
import { exemploAtividades, exemploRadar } from '../exemplo.ts';
import { exportarFiguras } from '../ui/figura-export.mts';
import { avisoRapido } from '../ui/persistencia.mts';
import { limparCacheDeMedidas } from '../paginar.ts';
import { agendarAutoSalvar } from '../ui/persistencia.mts';
import { noModoColaborativo } from '../cola/modo.ts';
import { TIPO_BLOCO, TIPO_LINHA_PRANCHA } from '../constants.ts';
import type { criarColaboracao } from './colaboracao.ts';
import type { criarImagens } from './imagens.ts';
import type { DocumentoSerializavel } from '../projeto.mts';

/** O que as ações da barra precisam do orquestrador. */
export interface DepsDaBarra {
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
  agendar(): void;
  colaboracao: ReturnType<typeof criarColaboracao>;
  imagens: ReturnType<typeof criarImagens>;
  prepararDocumento(doc: DocumentoSerializavel): Promise<boolean>;
  status(texto: string, classe: string, titulo?: string): void;
  mostrarErro(msg: string): void;
  atualizarBotaoLiteral(): void;
  sincronizarPerfilDoDocumento(): void;
  diagnosticarPerfil(evento: { modulo?: string; etapa?: string; perfil?: unknown; [x: string]: unknown }): void;
}

export function criarBarra(deps: DepsDaBarra) {
// A marca da barra é o símbolo do grupo Autoral — o desenho mora num lugar só
// (`ICONE_DA_MARCA`) e a cor vem do CSS, porque o SVG é de traço (`currentColor`).
const marcaDaBarra = document.querySelector('.barra-marca-icone');
if (marcaDaBarra) marcaDaBarra.innerHTML = ICONE_DA_MARCA;

// ---------------------------------------------------------------------------
// Ações da barra
// ---------------------------------------------------------------------------
$('#colaborar').addEventListener('click', async () => {
  try {
    if (estado.salaColaborativa?.sessao) {
      // Após F5, o endereço do anfitrião ainda pode ser localhost. O convite
      // copiado precisa recuperar o endereço da LAN sem trocar a sala.
      const link = await deps.colaboracao.conviteParaCompartilhar(estado.salaColaborativa.convite || location.href);
      estado.salaColaborativa.convite = link;
      try {
        await navigator.clipboard.writeText(link);
        avisoRapido('Convite copiado. Envie o link para quem vai editar.');
      } catch {
        window.prompt('Copie este link para compartilhar a sala:', link);
      }
      return;
    }
    const convite = await deps.colaboracao.criarSalaColaborativa();
    try { await navigator.clipboard.writeText(convite.link); }
    catch { window.prompt('Sala criada. Copie e envie este link:', convite.link); }
    deps.status('sala criada', 'ok', `Sala ${convite.sala}; o convite está pronto para compartilhar.`);
  } catch (erro) {
    deps.status('falha na sala', 'erro', (erro as Error).message || String(erro));
    window.alert(`Não foi possível iniciar a sala: ${(erro as Error | null)?.message || erro}`);
  }
});

$('#sair-colaboracao').addEventListener('click', async () => {
  try { await deps.colaboracao.sairDaSala(); }
  catch (erro) { deps.status('falha ao sair', 'erro', (erro as Error).message || String(erro)); }
});

type DocumentoDeExemplo = ReturnType<typeof exemploRadar> | ReturnType<typeof exemploAtividades>;

async function carregarExemplo(documento: DocumentoDeExemplo, {
  pergunta, falhaEstilo, status, descricao,
}: {
  pergunta: string;
  falhaEstilo: string;
  status: string;
  descricao: string;
}) {
  if (st.doc.blocks.length && !confirm(pergunta)) return;
  if (!await deps.prepararDocumento(documento)) {
    avisoRapido(falhaEstilo);
    return;
  }
  st.substituir(documento.blocks);
  st.definirEstilo(documento.estilo, { semHistorico: true });
  st.doc.literal = documento.literal;
  st.doc.nocite = documento.nocite;
  st.doc.metadadosAcademicos = documento.metadadosAcademicos;
  st.doc.extrasCabecalho = 'extrasCabecalho' in documento && documento.extrasCabecalho
    ? { ...documento.extrasCabecalho }
    : {};
  estado.piscada = null;
  deps.sincronizarPerfilDoDocumento();
  limparCacheDeMedidas();
  deps.atualizarBotaoLiteral();
  if (!deps.renderizar({ inspetor: true })) {
    st.undo();
    deps.sincronizarPerfilDoDocumento();
    limparCacheDeMedidas();
    deps.atualizarBotaoLiteral();
    deps.renderizar({ inspetor: true });
    return;
  }
  elArea.scrollTo({ top: 0, behavior: 'auto' });
  deps.status(status, 'ok', descricao);
}

$('#exemplo').addEventListener('click', () => carregarExemplo(exemploRadar(), {
  pergunta: 'Substituir o documento atual pelo exemplo TG ITA de engenharia (radar)?',
  falhaEstilo: 'Não foi possível carregar o estilo TG ITA.',
  status: 'exemplo TG ITA',
  descricao: 'Documento demonstrativo de engenharia: arranjo de antenas para radar.',
}));

$('#exemplo-atividades').addEventListener('click', () => carregarExemplo(exemploAtividades(), {
  pergunta: 'Substituir o documento atual pelo exemplo de atividades (folhas de exercícios)?',
  falhaEstilo: 'Não foi possível carregar o estilo Artbook.',
  status: 'exemplo de atividades',
  descricao: 'Documento demonstrativo com cinco folhas de atividade sobre o ciclo da água.',
}));

$('#limpar').addEventListener('click', () => {
  if (!st.doc.blocks.length) return;
  if (!confirm('Apagar todo o texto do documento?')) return;
  st.limpar();
  deps.renderizar({ inspetor: true });
});

$('#imprimir').addEventListener('click', () => window.print());

function baixar(nome: string, texto: BlobPart, tipo: string) {
  const blob = new Blob([texto], { type: `${tipo};charset=utf-8` });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = nome;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/**
 * Gera (e sobe) os PNGs das figuras de equação que ainda não estão em dia.
 *
 * É o passo que faz o `.tex` sair com o GRÁFICO no lugar da equação, igual à
 * folha: cada bloco Equação com figura vira uma imagem em `imagens/`, e o
 * pacote a leva junto. O que já está em dia (mesma assinatura) não é refeito.
 *
 * Devolve o resultado: quantas gerou, quantas já estavam prontas e as falhas —
 * uma figura que não pôde ser gerada NÃO impede a exportação, ela cai no
 * comportamento antigo (a equação).
 */
async function garantirFigurasParaExportar() {
  const resultado = await exportarFiguras(st.doc, {
    paginas: elPaginas,
    guardarImagem: deps.imagens.guardarImagem,
    aviso: (msg) => console.warn('[artbook]', msg),
  });
  if (resultado.geradas) {
    // O caminho do PNG vive no documento: salva para ele não se perder.
    st.salvar();
    agendarAutoSalvar();
  }
  return resultado;
}

/**
 * O perfil na tela pode exportar LaTeX? Se não, explica e barra.
 *
 * O item do menu já fica `disabled` quando o perfil não tem pacote (em
 * `ui/menus-barra.mts`), mas este guarda é a segunda tranca: o pedido não sai
 * daqui para um perfil sem entrada no contrato de exportação.
 */
function latexLiberado(): boolean {
  if (exportacaoLatexDisponivel(document.documentElement.dataset.perfilDocumento)) return true;
  avisoRapido('Este template não tem pacote LaTeX: use Imprimir / PDF.', 6000);
  return false;
}

/** Avisa (sem travar a exportação) das figuras que não puderam ser geradas. */
function avisarFigurasQueFalharam(resultado: { geradas?: number; prontas?: number; falhas: { motivo?: string }[] }) {
  if (!resultado.falhas.length) return;
  const quantas = resultado.falhas.length;
  avisoRapido(`Sem a figura de ${quantas === 1 ? 'uma equação' : `${quantas} equações`}: `
    + `${resultado.falhas[0].motivo} — no .tex ${quantas === 1 ? 'ela sai' : 'elas saem'} como equação.`,
  6000);
}

// O `.tex` sai pelo mesmo portão do pacote: a classe que o compila é a
// `artbook.cls`, do grupo Autoral (ver `exportacaoLatexDisponivel`).
$('#tex').addEventListener('click', async () => {
  if (!latexLiberado()) return;
  deps.status('gerando as figuras…', 'aviso');
  const figuras = await garantirFigurasParaExportar();
  avisarFigurasQueFalharam(figuras);
  baixar('capitulo.tex', gerarTeX(st.doc, estado.tela.numeros,
    pacoteDoPerfil(document.documentElement.dataset.perfilDocumento)), 'text/x-tex');
  deps.status('ok', 'ok', figuras.geradas ? `capitulo.tex baixado (+${figuras.geradas} figura(s))` : 'capitulo.tex baixado');
});

// O .bib anda junto com o .tex: `\cite{}` só resolve com o arquivo ao lado.
$('#bib').addEventListener('click', () => baixar('referencias.bib', gerarBib(st.doc), 'text/plain'));

// A exportação (.tex e .bib) fica em `exportar.js`: lá ela não toca no DOM,
// então o arquivo gerado pode ser testado no Node (exportar.test.mjs).


// ---------------------------------------------------------------------------
// Teclado
// ---------------------------------------------------------------------------
/**
 * O campo de imagem do que está selecionado, ou null.
 *
 * "Selecionar a imagem" é clicar nela: o clique seleciona o bloco Figura ou a
 * célula da prancha. A célula escolhida manda — é a figura que está sob o
 * cursor —; sem ela, vale o bloco Figura.
 */
function imagemSelecionada() {
  const b = st.blocoPorId(st.selecao);
  if (!b) return null;
  if (estado.celulaPrancha?.id === b.id && estado.celulaPrancha.tipo === TIPO_LINHA_PRANCHA.FIGURA) {
    const chave = `linhas.${estado.celulaPrancha.linha}.figura.imagem`;
    return String(st.lerDados(b, chave) || '').trim() ? { id: b.id, chave } : null;
  }
  // Figura e objeto 3D guardam a imagem no próprio bloco: limpar a imagem vem
  // antes de remover o bloco (fora da prancha, a Figura já saiu no ramo acima).
  if (String(b.dados.imagem || '').trim()) {
    return { id: b.id, chave: 'imagem' };
  }
  return null;
}

/** O foco está num campo que digita? Então a tecla é dele, não do editor. */
function digitando() {
  const el = document.activeElement;
  return !!el && ((el as HTMLElement).isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));
}

/**
 * Delete (ou Backspace) sem campo em edição: apaga o que está selecionado.
 *
 * O bloco Figura conserva o gesto de sempre: fora de célula de prancha remove
 * o BLOCO, com ou sem imagem (senão sobraria o quadro de "inserir imagem");
 * numa célula de prancha limpa só a imagem daquela célula (o `✕` remove a
 * linha/célula inteira). Imagem de outro tipo de bloco também é só limpa.
 * Para os demais tipos — títulos com numeração gerada, parágrafos, tabelas,
 * equações, citações etc. — a tecla remove o bloco selecionado, com um passo
 * de desfazer, o redesenho e a numeração recalculada.
 *
 * A seleção depois de remover é a que `removeBlock` já deixa: o bloco de
 * baixo (ou o de cima, quando o removido era o último). O foco NÃO é levado
 * para um campo editável — quem não estava digitando continua fora de
 * input/contenteditable, e um próximo Delete segue apagando blocos em vez de
 * virar digitação.
 */
function apagarSelecionado() {
  if (noModoColaborativo() || digitando()) return false;
  const bloco = st.blocoPorId(st.selecao);
  if (!bloco) return false;
  // Bloco Figura inteiro selecionado (fora de célula de prancha): Delete remove o
  // BLOCO, com ou sem imagem — senão sobraria o quadro de "inserir imagem".
  if (bloco.tipo === TIPO_BLOCO.FIGURA && estado.celulaPrancha?.id !== bloco.id) {
    st.removeBlock(bloco.id);
    deps.renderizar({ inspetor: true });
    deps.status('bloco removido', 'ok', 'Ctrl+Z traz a figura de volta.');
    return true;
  }
  const alvo = imagemSelecionada();
  if (alvo) {
    st.checkpoint();
    st.updateDados(alvo.id, alvo.chave, '');
    deps.renderizar({ inspetor: true });
    deps.status('imagem removida', 'ok', 'Ctrl+Z traz a imagem de volta.');
    return true;
  }
  // Uma célula de prancha escolhida manda só na imagem/código dela (como antes):
  // não é o gesto para apagar o bloco Prancha inteiro.
  if (estado.celulaPrancha?.id === bloco.id) return false;
  st.removeBlock(bloco.id);
  deps.renderizar({ inspetor: true });
  deps.status('bloco removido', 'ok', 'Ctrl+Z traz o bloco de volta.');
  return true;
}

document.addEventListener('keydown', (e) => {
  if (e.defaultPrevented || e.isComposing) return;
  const mod = e.ctrlKey || e.metaKey;
  if (!mod) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && apagarSelecionado()) e.preventDefault();
    return;
  }
  if (e.key.toLowerCase() === 'z' || e.code === 'KeyZ') {
    e.preventDefault();
    if (e.shiftKey) refazer();
    else desfazer();
  } else if (e.key.toLowerCase() === 'y' || e.code === 'KeyY') {
    e.preventDefault();
    refazer();
  }
});

// Desfazer/Refazer: o atalho e os botões da barra passam pelo MESMO caminho.
// Na sala, a pilha é a do Yjs (só o que é seu); fora dela, a do `state.ts`.
function moverHistorico(acao: 'undo' | 'redo') {
  document.dispatchEvent(new Event('artbook:antes-historico'));
  const sala = noModoColaborativo();
  if (sala) {
    if (!estado.undoColaborativo?.[acao]()) return;
  } else {
    if (!st[acao]()) return;
    deps.sincronizarPerfilDoDocumento();
    deps.atualizarBotaoLiteral();
    deps.renderizar({ inspetor: true });
  }
  document.dispatchEvent(new CustomEvent('artbook:restaurar-fonte', {
    detail: sala ? undefined : st.fonteRestaurada,
  }));
}
function desfazer() { moverHistorico('undo'); }
function refazer() { moverHistorico('redo'); }
const botaoDesfazer = document.getElementById('desfazer') as HTMLButtonElement | null;
const botaoRefazer = document.getElementById('refazer') as HTMLButtonElement | null;
function atualizarBotoesHistorico() {
  const sala = noModoColaborativo() ? estado.undoColaborativo : null;
  if (botaoDesfazer) botaoDesfazer.disabled = sala ? sala.undoStack.length === 0 : !st.podeDesfazer();
  if (botaoRefazer) botaoRefazer.disabled = sala ? sala.redoStack.length === 0 : !st.podeRefazer();
}
for (const [botao, acao] of [[botaoDesfazer, desfazer], [botaoRefazer, refazer]] as const) {
  // Não rouba o foco: o cursor continua no campo onde a pessoa escrevia.
  botao?.addEventListener('pointerdown', (e) => e.preventDefault());
  botao?.addEventListener('click', () => { acao(); atualizarBotoesHistorico(); });
}
st.observarHistorico(atualizarBotoesHistorico);
document.addEventListener('artbook:historico', atualizarBotoesHistorico);
document.addEventListener('artbook:documento-renderizado', atualizarBotoesHistorico);
atualizarBotoesHistorico();


  return {
    garantirFigurasParaExportar,
  };
}
