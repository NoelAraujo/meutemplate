// filepath: web/src/app/imagens.ts
// ============================================================================
// O TAMANHO DAS IMAGENS — e por que ele importa para a paginação.
//
// O paginador mede cada bloco num `#medidor` invisível ANTES de a imagem
// carregar: sem `width`/`height` no `<img>`, a figura mede a legenda (46px) e a
// folha desenha 613px — a última figura da página saía cortada. Aqui se
// memoriza o que a sessão já mediu, se injeta no documento antes de paginar e
// se aprende quando a imagem carrega. Também mora aqui o upload (guardar a
// imagem no projeto e escolher o arquivo pelo inspetor).
// ============================================================================

import { $, elPaginas } from './dom.ts';
import { estado } from './estado.ts';
import { status } from './diagnostico.ts';
import * as st from '../state.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { descartarUrlImagemLocal, idProjetoAberto, repararImagensDoProjeto, urlImagemProjetoLocal, urlImagemProjetoLocalEmCache } from '../ui/persistencia.mts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { LIMITE_FIGURA_BYTES } from '../cola/figuras.ts';
import { CONFIGURACAO_WEBP_FIGURA, comprimirFiguraWebp } from '../cola/compressao-figura.ts';
import { caminhoFiguraP2P, hashDaFiguraP2P } from '../cola/figuras-editor.mts';
import { ORIGEM_LOCAL, blocos as mapaBlocosCola } from '../cola/doc.ts';
import { avisoRapido } from '../ui/persistencia.mts';
import { Y } from '../../vendor/cola/cola.mjs';
import type { criarColaboracao } from './colaboracao.ts';
import { TIPO_BLOCO } from '../constants.ts';

/** O que a gestão de imagens precisa do ponto de entrada. */
export interface DepsDasImagens {
  renderizar(opcoes?: { inspetor?: boolean }): boolean | undefined;
  colaboracao: ReturnType<typeof criarColaboracao>;
}

export function criarImagens(deps: DepsDasImagens) {
function memorizarMedidas(src: string, largura: number, altura: number) {
  if (!src || !(largura > 0) || !(altura > 0)) return;
  estado.medidasPorImagem.set(String(src), { largura: Math.round(largura), altura: Math.round(altura) });
}

/** O bloco/célula dono de um `<img>` da folha, com o caminho do campo. */
function donoDaImagem(img: Element) {
  const alvo = img.closest<HTMLElement>('[data-id]');
  if (!alvo) return null;
  const celula = img.closest<HTMLElement>('[data-celula-linha]');
  const linha = celula?.dataset.celulaLinha;
  return {
    blocoId: alvo.dataset.id,
    campo: linha ? `linhas.${linha}.figura` : null,
  };
}

/** Os dados de figura (do bloco ou da célula) de um `<img>`, ou null. */
function dadosDaImagem(img: Element) {
  const dono = donoDaImagem(img);
  const bloco = dono && st.blocoPorId(dono.blocoId);
  if (!bloco) return null;
  if (!dono.campo) return bloco.tipo === TIPO_BLOCO.FIGURA ? bloco.dados : null;
  return st.linhasDaPrancha(dono.blocoId ?? undefined)?.find((l) => `linhas.${l.id}.figura` === dono.campo)?.figura || null;
}

/** Grava as dimensões num bloco/célula (sem checkpoint: é dado derivado). */
function gravarMedidas(img: Element, medidas: { largura: number; altura: number } | undefined) {
  const dono = donoDaImagem(img);
  if (!dono || !medidas) return false;
  const prefixo = dono.campo ? `${dono.campo}.` : '';
  st.updateDados(dono.blocoId ?? null, `${prefixo}imagemLargura`, medidas.largura);
  st.updateDados(dono.blocoId ?? null, `${prefixo}imagemAltura`, medidas.altura);
  return true;
}

/** Uma figura (bloco ou célula) ainda sem as dimensões da imagem. */
function semMedidas(imagem: string, dados: Record<string, any> | null) {
  if (!imagem || !dados) return false;
  return !(Number(dados.imagemLargura) > 0 && Number(dados.imagemAltura) > 0);
}

/**
 * Injeta no documento as dimensões que a sessão já conhece — roda ANTES de
 * paginar, para o primeiro desenho depois de subir uma imagem já sair certo.
 */
function aplicarMedidasConhecidas() {
  const aplicar = (imagem: string, dados: Record<string, any>) => {
    if (!semMedidas(imagem, dados)) return;
    const medidas = estado.medidasPorImagem.get(String(imagem));
    if (medidas) {
      dados.imagemLargura = medidas.largura;
      dados.imagemAltura = medidas.altura;
    }
  };
  for (const b of st.doc.blocks) {
    if (b.tipo === TIPO_BLOCO.FIGURA) {
      aplicar(String(b.dados.imagem || '').trim(), b.dados);
    } else if (b.tipo === TIPO_BLOCO.PRANCHA) {
      const linhas = b.dados.linhas;
      if (!Array.isArray(linhas)) continue;
      for (const linha of linhas as Array<{ figura?: Record<string, unknown> } | null>) {
        if (linha?.figura) aplicar(String(linha.figura.imagem || '').trim(), linha.figura);
      }
    }
  }
}

let timerRenderizarImagens: number | null = null;
function agendarRenderizarPorImagem() {
  if (timerRenderizarImagens !== null) return;
  timerRenderizarImagens = window.setTimeout(() => {
    timerRenderizarImagens = null;
    deps.renderizar();
  }, 80);
}

const SELETOR_WRAP_IMAGEM = '.figura-imagem-wrap, .prancha-imagem-wrap, .objeto-3d-wrap, .prancha-dobra';

function limparAusente(img: HTMLImageElement): void {
  img.closest(SELETOR_WRAP_IMAGEM)?.classList.remove('ausente');
}

function aplicarUrlLocal(imagemElemento: HTMLImageElement, src: string, url: string): void {
  const aoCarregar = () => {
    if (!(imagemElemento.naturalWidth > 0) || !(imagemElemento.naturalHeight > 0)) return;
    memorizarMedidas(src, imagemElemento.naturalWidth, imagemElemento.naturalHeight);
    limparAusente(imagemElemento);
    const atual = dadosDaImagem(imagemElemento);
    const dimensoesMudaram = !!atual && (Number(atual.imagemLargura) !== imagemElemento.naturalWidth
      || Number(atual.imagemAltura) !== imagemElemento.naturalHeight);
    if (dimensoesMudaram) {
      gravarMedidas(imagemElemento, estado.medidasPorImagem.get(src));
      agendarRenderizarPorImagem();
    }
  };
  imagemElemento.addEventListener('load', aoCarregar, { once: true });
  // URL em cache pode apontar para um File que já não existe: descarta e tenta UMA vez.
  if (imagemElemento.dataset.imagemRetentada !== src) {
    imagemElemento.addEventListener('error', () => {
      if (imagemElemento.dataset.imagemRetentada === src || imagemElemento.getAttribute('src') !== url) return;
      imagemElemento.dataset.imagemRetentada = src;
      descartarUrlImagemLocal(src);
      void urlImagemProjetoLocal(src).then((nova) => {
        if (nova && imagemElemento.isConnected) aplicarUrlLocal(imagemElemento, src, nova);
      }).catch(() => {});
    }, { once: true });
  }
  limparAusente(imagemElemento);
  imagemElemento.src = url;
  if (imagemElemento.complete && imagemElemento.naturalWidth > 0) aoCarregar();
}

/**
 * Olha as imagens da folha que ainda não têm dimensões: as que já carregaram
 * ensinam agora (e pedem UM redesenho), as outras ensinam quando carregarem.
 */
function observarImagens() {
  for (const img of elPaginas.querySelectorAll('.figura img, .prancha-figura img, .prancha-dobra img, img.capa-imagem')) {
    const src = img.getAttribute('src') || '';
    const dados = dadosDaImagem(img);
    const imagemElemento = img as HTMLImageElement;
    if (imagemElemento.complete && imagemElemento.naturalWidth > 0) {
      limparAusente(imagemElemento);
    }
    if (imagemElemento.dataset.imagemLocalConsultada !== src && /^imagens\/[A-Za-z0-9][A-Za-z0-9._-]*$/u.test(src)) {
      const emCache = urlImagemProjetoLocalEmCache(src);
      if (emCache) {
        aplicarUrlLocal(imagemElemento, src, emCache);
      } else {
        imagemElemento.dataset.imagemLocalConsultada = src;
        void urlImagemProjetoLocal(src).then((url) => {
          if (!url || !img.isConnected || img.getAttribute('src') !== src) {
            // Uma busca feita antes da restauração do projeto ou da permissão da
            // pasta não é um resultado definitivo. Libera nova tentativa quando
            // o projeto ficar pronto ou a estrutura da página for redesenhada.
            if (imagemElemento.dataset.imagemLocalConsultada === src) {
              delete imagemElemento.dataset.imagemLocalConsultada;
            }
            return;
          }
          // A render can reuse this <img> and restore its relative src. Keep the
          // marker only while the lookup is pending; otherwise later renders
          // would mistake the failed relative URL for an already checked image.
          delete imagemElemento.dataset.imagemLocalConsultada;
          aplicarUrlLocal(imagemElemento, src, url);
        }).catch(() => {
          if (imagemElemento.dataset.imagemLocalConsultada === src) {
            delete imagemElemento.dataset.imagemLocalConsultada;
          }
        });
      }
    }
    // A capa preenche a folha: basta achar o arquivo, as medidas não paginam nada.
    if (imagemElemento.classList.contains('capa-imagem') || !semMedidas(src, dados)) continue;
    if (estado.medidasPorImagem.has(src)) continue;
    if ((img as HTMLImageElement).complete) {
      // `complete` também é verdadeiro para imagem quebrada: o `naturalWidth`
      // zero é que diz que não há o que aprender (e o aviso já está na folha).
      if (!(img as HTMLImageElement).naturalWidth || !(img as HTMLImageElement).naturalHeight) continue;
      memorizarMedidas(src, (img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight);
      if (!gravarMedidas(img, estado.medidasPorImagem.get(src))) continue;
      if (estado.aprendizadosEmCurso.has(src)) continue;
      estado.aprendizadosEmCurso.add(src);
      // A paginação desta passagem contou com a altura errada: refaz em lote.
      agendarRenderizarPorImagem();
      continue;
    }
    img.addEventListener('load', () => {
      if (!(img as HTMLImageElement).naturalWidth || !(img as HTMLImageElement).naturalHeight) return;
      memorizarMedidas(src, (img as HTMLImageElement).naturalWidth, (img as HTMLImageElement).naturalHeight);
      const dono = donoDaImagem(img);
      const bloco = dono && st.blocoPorId(dono.blocoId);
      if (!bloco) return;
      gravarMedidas(img, estado.medidasPorImagem.get(src));
      if (estado.aprendizadosEmCurso.has(src)) return;
      estado.aprendizadosEmCurso.add(src);
      agendarRenderizarPorImagem();
    }, { once: true });
  }
}

// A restauração do projeto e da permissão da pasta pode terminar depois da
// primeira renderização. Nesse caso, refaz a busca sem depender de um clique
// que provoque outra renderização.
document.addEventListener('click', (e) => {
  const alvo = e.target instanceof Element ? e.target.closest('[data-reparar-imagens]') : null;
  if (!alvo) return;
  e.preventDefault();
  void repararImagensDoProjeto();
});

window.addEventListener('artbook:projeto-pronto-imagens', () => {
  queueMicrotask(observarImagens);
});

async function guardarImagem(arquivo: File | Blob): Promise<string | null> {
  if (!arquivo) return null;
  if (!arquivo.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem.');
  if (noModoColaborativo()) {
    const canal = estado.salaColaborativa?.canalFiguras;
    if (!canal) throw new Error('O canal P2P de figuras ainda não está pronto.');
    if (arquivo.size > LIMITE_FIGURA_BYTES) {
      throw new Error(`A imagem original deve ter até ${Math.round(LIMITE_FIGURA_BYTES / 1024 / 1024)} MiB para ser compactada com segurança.`);
    }
    estado.carregarCodecWebp ||= import('../cola/codec/webp-entry.js').then(() => window.encodeWebpWasm);
    const codificar = await estado.carregarCodecWebp;
    const conversao = await comprimirFiguraWebp(arquivo, codificar, CONFIGURACAO_WEBP_FIGURA);
    if (conversao.arquivo.size > LIMITE_FIGURA_BYTES) {
      throw new Error('A figura WebP compactada excede o limite de transferência de 16 MiB.');
    }
    const referencia = await canal.publicarFigura(conversao.arquivo);
    const caminho = caminhoFiguraP2P(referencia.hash);
    memorizarMedidas(caminho, conversao.largura, conversao.altura);
    registrarDiagnostico('cola-figuras', 'compressao-publicacao', {
      hash: referencia.hash, mime: conversao.arquivo.type,
      bytesOriginais: conversao.bytesOriginais, bytesCompactados: conversao.bytesCompactados,
      qualidade: conversao.qualidade, metodo: conversao.metodo,
      duracaoMs: conversao.duracaoMs,
    });
    return caminho;
  }
  if (arquivo.size > 40 * 1024 * 1024) throw new Error('A imagem deve ter no máximo 40 MB.');
  let imagem: Blob = arquivo;
  // O TAMANHO da imagem é medido sempre, mesmo quando o arquivo sobe como está:
  // é ele que faz a paginação contar com a figura certa antes de a imagem
  // carregar (ver `observarImagens`). Decodificar também serve à conversão.
  const bitmap = await createImageBitmap(arquivo);
  try {
    if (arquivo.type !== 'image/png' && arquivo.type !== 'image/jpeg') {
      const tela = document.createElement('canvas');
      tela.width = bitmap.width;
      tela.height = bitmap.height;
      const contexto = tela.getContext('2d');
      if (!contexto) throw new Error('Não foi possível converter a imagem.');
      contexto.drawImage(bitmap, 0, 0);
      imagem = await new Promise((resolve, reject) => tela.toBlob(
        (blob) => blob ? resolve(blob) : reject(new Error('Não foi possível converter a imagem.')),
        'image/png',
      ));
    }
    if (imagem.size > 40 * 1024 * 1024) throw new Error('A imagem convertida excede 40 MB.');
    const resposta = await fetch('/api/imagens', {
      method: 'POST',
      // Com projeto aberto, o servidor grava a imagem dentro da pasta dele.
      headers: { 'X-Artbook-Upload': '1', 'X-Artbook-Projeto': idProjetoAberto() ?? '', 'Content-Type': imagem.type },
      body: imagem,
    });
    if (!resposta.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('Este servidor não aceita imagens. Abra o editor com ./web/abrir.sh e use o endereço mostrado.');
    }
    let dados;
    try {
      dados = await resposta.json();
    } catch {
      throw new Error('O servidor respondeu com dados inválidos. Reinicie o editor com ./web/abrir.sh.');
    }
    if (!resposta.ok || !dados.url) throw new Error(dados.erro || 'Não foi possível salvar a imagem.');
    memorizarMedidas(dados.url, bitmap.width, bitmap.height);
    return dados.url;
  } finally {
    bitmap.close();
  }
}

elPaginas.addEventListener('click', (evento) => {
  const botao = (evento.target as Element).closest<HTMLButtonElement>('[data-figura-upload]');
  if (!botao) return;
  const id = botao.dataset.figuraUpload;
  if (!id) return;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.hidden = true;
  input.addEventListener('change', () => {
    if (input.files?.length) void aoEscolherImagem(id, 'imagem', input);
    input.remove();
  }, { once: true });
  elPaginas.appendChild(input);
  input.click();
});

$('#adicionar-figura-colaborativa')?.addEventListener('click', () => {
  $<HTMLInputElement>('#arquivo-figura-colaborativa')?.click();
});

$('#arquivo-figura-colaborativa')?.addEventListener('change', async (evento) => {
  const input = evento.currentTarget as HTMLInputElement;
  const arquivo = input.files?.[0];
  input.value = '';
  if (!arquivo || !estado.salaColaborativa?.editavel) return;
  try {
    status('compactando figura', 'aviso', 'Preparando WebP q40 para transferência P2P.');
    const caminho = await guardarImagem(arquivo);
    const hash = hashDaFiguraP2P(caminho);
    if (!hash) throw new Error('A publicação P2P não devolveu uma referência válida.');
    const id = deps.colaboracao.inserirBlocoEstrutural(TIPO_BLOCO.FIGURA, st.doc.blocks.length);
    if (!id) throw new Error('Não foi possível inserir o bloco Figura no documento compartilhado.');
    st.checkpoint();
    st.updateDados(id, 'imagem', caminho);
    const registro = mapaBlocosCola(estado.salaColaborativa!.sessao!.doc).get(id);
    if (!registro) throw new Error('O bloco Figura não apareceu no Y.Doc.');
    estado.salaColaborativa!.sessao!.doc.transact(() => {
      const dados = registro.get('dados');
      if (dados instanceof Y.Map) dados.set('imagem', caminho);
    }, ORIGEM_LOCAL);
    deps.renderizar({ inspetor: true });
    status('figura compartilhada', 'ok', 'A referência está no documento; os bytes seguem pelo canal P2P.');
    registrarDiagnostico('cola-figuras', 'bloco-inserido', { id, hash });
  } catch (erro) {
    registrarDiagnostico('cola-figuras', 'falha-publicar-pela-ui', {
    nomeErro: (erro as Error | null)?.name || 'Error', mensagem: String((erro as Error | null)?.message || erro).slice(0, 240),
});
    status('falha ao compartilhar figura', 'erro', String((erro as Error | null)?.message || erro));
    avisoRapido(`Não foi possível compartilhar a figura: ${(erro as Error | null)?.message || erro}`, 7000);
  }
});

async function aoEscolherImagem(id: string | null | undefined, campo: string | undefined, input: HTMLInputElement, propagarErro = false) {
  const arquivo = input.files?.[0];
  input.value = '';
  if (!arquivo) return;
  try {
    status('salvando imagem', 'aviso');
    const caminho = await guardarImagem(arquivo);
    if (!st.blocoPorId(id)) return;
    st.checkpoint();
    st.updateDados(id ?? null, campo!, caminho);
    deps.renderizar({ inspetor: st.selecao === id });
    status('ok', 'ok', 'Imagem salva em ' + caminho);
  } catch (erro) {
    status('erro na imagem', 'erro', (erro as Error).message);
    if (propagarErro) throw erro;
    window.alert('Não foi possível inserir a imagem: ' + (erro as Error).message);
  }
}

  return {
    aplicarMedidasConhecidas,
    observarImagens,
    guardarImagem,
    aoEscolherImagem,
  };
}
