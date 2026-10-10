// filepath: web/src/ui/figura-export.mts
// ============================================================================
// AS FIGURAS DE EQUAÇÃO NO `.tex` — gera o PNG de cada gráfico e sobe para o
// projeto ANTES de exportar.
//
// O problema que isto resolve: o gráfico do Plotly vive só na folha do editor.
// O `.tex` saía com a EQUAÇÃO (o gráfico ficava de fora), e o PDF do autor não
// batia com o que ele via na tela — na folha o bloco é "Figura 2", no PDF era
// "Equação 3".
//
// A solução: na exportação, cada bloco Equação COM figura vira um PNG de
// verdade, guardado em `imagens/` como qualquer imagem escolhida à mão (é o
// mesmo `POST /api/imagens`), e o `.tex` passa a citá-lo — então o pacote leva a
// imagem junto e o PDF fica igual à folha.
//
// Três decisões que valem saber:
//
//   1. **300 dpi.** O quadro tem um tamanho físico conhecido (a largura da
//      coluna × a altura que o autor escolheu, em mm); o CSS do editor desenha
//      1px = 1/96in, então `escala = 300/96` dá exatamente 300 dpi no papel. O
//      `.tex` entra com `width=\linewidth`: a altura sai da proporção do PNG,
//      que é a mesma do quadro.
//   2. **Captura o que está na tela.** Se o autor deu zoom ou arrastou o
//      gráfico, é isso que vai para o PNG. O quadro vivo da folha é reusado
//      quando existe; se ele não está mais no documento (o satélite guarda no
//      máximo 12), a figura é redesenhada no mesmo tamanho e aí sai no estado
//      de configuração (o zoom vive só no nó, não no documento).
//   3. **Assinatura.** O caminho do PNG fica no bloco com a assinatura do
//      quadro (equação + tipo + altura + opções + tema + tamanho + dpi):
//      exportar de novo sem mexer no gráfico NÃO regera nem sobe nada.
//
// O módulo é DOM + estado; o desenho é do satélite (`figura-plot.mjs`) e do
// motor (`math/figuras.ts`).
// ============================================================================

import { TIPO_BLOCO } from '../constants.ts';
import {
  assinaturaDoQuadro, candidatoPara, desenharFigura, imagemDoQuadro, limparFigura, normalizarFigura,
} from '../math/figuras.ts';
import { opcoesEfetivas } from '../math/figuras-opcoes.mts';
import type { NoComCampo } from '../math/figuras-campo.mts';

/** A resolução pedida: 300 dpi no papel (o CSS do editor desenha 96 px/in). */
export const DPI = 300;
const PX_POR_POLEGADA = 96;
const MM_POR_POLEGADA = 25.4;

/** O tema do gráfico é o do PAPEL (branco), como no satélite. */
const TEMA_DO_PAPEL = 'light';

type FiguraNormalizada = NonNullable<ReturnType<typeof normalizarFigura>>;
/** A figura do bloco mais o LaTeX que a gerou (o motor precisa dos dois). */
type FiguraDoBloco = FiguraNormalizada & { tex: string };

/** O bloco Equação com figura, como o documento o guarda. */
interface BlocoComFigura {
  id: string;
  tipo: string;
  coluna?: string;
  dados: {
    latex?: unknown;
    figura?: unknown;
    figuraPng?: { assinatura?: string; caminho?: string; largura?: number; altura?: number; dpi?: number } | null;
    [campo: string]: unknown;
  };
}

/** O nó vivo do Plotly (`.plot-vivo`), com o que a captura lê dele. */
interface NoVivoPlotly extends NoComCampo {
  _fullLayout?: {
    xaxis?: { range?: unknown };
    yaxis?: { range?: unknown };
    zaxis?: { range?: unknown };
    scene?: { camera?: { eye?: { x?: unknown; y?: unknown; z?: unknown } } };
  } | null;
  _fullData?: Array<{ visible?: unknown }>;
}

export interface OpcoesExportacaoFiguras {
  /** A folha desenhada (para reusar o quadro vivo). */
  paginas?: ParentNode | null;
  /** Sobe o PNG e devolve o caminho (`imagens/…`). */
  guardarImagem?: (arquivo: Blob) => Promise<string | null | undefined>;
  aviso?: (mensagem: string) => void;
}

export interface ResultadoExportacaoFiguras {
  geradas: number;
  prontas: number;
  falhas: Array<{ id: string; motivo: string }>;
}

export interface DocumentoExportavel {
  blocks?: BlocoComFigura[];
}

/**
 * A largura de uma coluna, em px de CSS — a MESMA que o paginador mediu.
 * Lê a variável do CSS (`--col-texto` / `--col-nota`), que é o que a folha usa.
 */
function larguraDaColuna(coluna: string | undefined): number {
  const nome = coluna === 'nota' ? '--col-nota' : '--col-texto';
  const bruto = getComputedStyle(document.documentElement).getPropertyValue(nome).trim();
  const mm = parseFloat(bruto) || 0;
  return Math.max(1, (mm / MM_POR_POLEGADA) * PX_POR_POLEGADA);
}

/** Altura do quadro em px de CSS (o autor escolhe em mm). */
function alturaDoQuadro(alturaMm: unknown): number {
  return Math.max(1, (Number(alturaMm) || 0) / MM_POR_POLEGADA * PX_POR_POLEGADA);
}

/** A figura normalizada de um bloco Equação, ou null. */
function figuraDoBloco(b: BlocoComFigura): FiguraDoBloco | null {
  if (b?.tipo !== TIPO_BLOCO.EQUACAO) return null;
  const figura = normalizarFigura(b.dados.figura);
  if (!figura) return null;
  return { ...figura, tex: String(b.dados.latex || '').trim() };
}

/**
 * O quadro vivo da folha para este bloco — o que o autor está vendo.
 *
 * Só vale se ele for o do ÚLTIMO desenho: o quadro guarda a equação, o tipo e a
 * altura com que foi desenhado (`data-plot-*`), e se o autor acabou de mudar
 * qualquer um dos três o satélite ainda não redesenhou. Nesse caso é melhor
 * redesenhar do que exportar um desenho velho.
 */
function quadroVivo(paginas: ParentNode | null | undefined, b: BlocoComFigura, figura: FiguraDoBloco): NoVivoPlotly | null {
  const quadro = paginas?.querySelector<HTMLElement>(`.equacao-plot[data-plot-id="${b.id}"]`);
  const vivo = quadro?.querySelector<NoVivoPlotly>('.plot-vivo');
  if (!vivo?._fullLayout) return null;
  const mesmaEquacao = quadro?.dataset.plotTex === figura.tex;
  const mesmoTipo = quadro?.dataset.plotTipo === figura.tipo;
  const mesmaAltura = (quadro?.style.getPropertyValue('--plot-altura') || '').trim()
    === `${figura.altura}mm`;
  return mesmaEquacao && mesmoTipo && mesmaAltura ? vivo : null;
}

/**
 * O ESTADO da vista que o autor mexeu com o mouse — e que não está na
 * configuração do bloco: o zoom/pan dos eixos (2D) e a câmera (3D), mais as
 * séries que ele escondeu na legenda.
 *
 * Ele entra na ASSINATURA porque é o que a captura leva: sem isso, exportar de
 * novo depois de dar zoom reaproveitava o PNG antigo — o defeito relatado. Os
 * números vão com 5 algarismos significativos para o ruído do autoscale não
 * disparar uma regeração a cada exportação.
 */
function estadoDaVista(vivo: NoVivoPlotly | null): string {
  const fl = vivo?._fullLayout;
  if (!fl) return 'limpo';
  const n = (v: unknown): string => (Number.isFinite(Number(v)) ? String(Number(Number(v).toPrecision(5))) : String(v));
  const partes: string[] = [];
  for (const nome of ['xaxis', 'yaxis', 'zaxis'] as const) {
    const r = fl[nome]?.range;
    if (Array.isArray(r) && r.length === 2) partes.push(`${nome}:${n(r[0])},${n(r[1])}`);
  }
  const olho = fl.scene?.camera?.eye;
  if (olho) partes.push(`olho:${n(olho.x)},${n(olho.y)},${n(olho.z)}`);
  const tracos = (vivo?._fullData || []).map((t) => (t.visible === false ? '0' : '1')).join('');
  if (tracos) partes.push(`tracos:${tracos}`);
  return partes.join('|') || 'limpo';
}

/**
 * O PNG do gráfico deste bloco, no tamanho e na resolução pedidos.
 * Usa o quadro da folha quando ele existe (é o estado que o autor vê).
 */
async function pngDoBloco(
  b: BlocoComFigura,
  figura: FiguraDoBloco,
  { vivo, largura, altura, escala }: { vivo: NoVivoPlotly | null; largura: number; altura: number; escala: number },
): Promise<string> {
  if (vivo) return imagemDoQuadro(vivo, { largura, altura, escala });

  const candidato = await candidatoPara(figura.tex, figura.tipo);
  if (!candidato) throw new Error('esta equação não gera mais este tipo de figura');

  // Sem quadro na folha: desenha um do mesmo tamanho, só para a captura.
  const palco = document.createElement('div');
  palco.style.cssText = `position:fixed;left:-10000px;top:0;width:${largura}px;height:${altura}px`;
  document.body.appendChild(palco);
  try {
    await desenharFigura(palco, candidato, {
      theme: TEMA_DO_PAPEL,
      ...opcoesEfetivas({ tipo: figura.tipo, candidate: candidato, opcoes: figura.opcoes }),
    });
    return await imagemDoQuadro(palco, { largura, altura, escala });
  } finally {
    await limparFigura(palco);
    palco.remove();
  }
}

/** O PNG em `data:` URL vira Blob, que é o que o upload entende. */
async function blobDoDataUrl(url: string): Promise<Blob> {
  return (await fetch(url)).blob();
}

/**
 * Garante o PNG de TODOS os blocos Equação com figura do documento.
 */
export async function exportarFiguras(
  doc: DocumentoExportavel | null | undefined,
  { paginas, guardarImagem, aviso = () => {} }: OpcoesExportacaoFiguras = {},
): Promise<ResultadoExportacaoFiguras> {
  const salvarImagem = guardarImagem;
  if (!salvarImagem) throw new Error('exportarFiguras precisa de guardarImagem');
  const escala = DPI / PX_POR_POLEGADA;
  const resultado: ResultadoExportacaoFiguras = { geradas: 0, prontas: 0, falhas: [] };

  // Gráficos de equação que vivem dentro de uma linha de prancha.
  for (const b of doc?.blocks || []) {
    const linhas = Array.isArray(b.dados.linhas) ? b.dados.linhas as Array<{
      id?: string;
      figura?: { tipo?: string; equacaoLatex?: unknown; grafico?: unknown; graficoPng?: { assinatura?: string; caminho?: string; largura?: number; altura?: number; dpi?: number }; [k: string]: unknown } | null;
    }> : [];
    for (const linha of linhas) {
      const f = linha?.figura;
      if (!linha?.id || f?.tipo !== 'grafico') continue;
      const config = normalizarFigura(f.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} });
      const tex = String(f.equacaoLatex || '').trim();
      if (!config || !tex) {
        resultado.falhas.push({ id: `${b.id}:${linha.id}`, motivo: 'informe uma equação e uma configuração de gráfico' });
        continue;
      }
      const quadro = [...(paginas?.querySelectorAll<HTMLElement>('.equacao-plot[data-plot-linha]') || [])]
        .find((el) => el.dataset.plotId === b.id && el.dataset.plotLinha === linha.id) || null;
      const candidatoVivo = quadro?.querySelector<NoVivoPlotly>('.plot-vivo') || null;
      const largura = Math.max(1, Math.round(quadro?.clientWidth || larguraDaColuna(b.coluna)));
      const altura = alturaDoQuadro(config.altura);
      const id = `${b.id}:${linha.id}`;
      const assinaturaQuadro = assinaturaDoQuadro({ id, tipo: config.tipo, tex, altura: config.altura,
        tema: TEMA_DO_PAPEL, opcoes: config.opcoes });
      // O autor pode exportar antes de o satélite terminar a atualização.
      // Só capturamos um nó que já desenhou exatamente estas opções.
      const vivo = candidatoVivo?.dataset?.plotAssinatura === assinaturaQuadro
        ? candidatoVivo : null;
      const assinatura = [assinaturaQuadro, `${largura}x${Math.round(altura)}`, DPI,
        estadoDaVista(vivo)].join('\u0001');
      if (f.graficoPng?.caminho && f.graficoPng.assinatura === assinatura) { resultado.prontas += 1; continue; }
      try {
        let dataUrl: string;
        if (vivo) dataUrl = await imagemDoQuadro(vivo, { largura, altura, escala });
        else {
          const candidato = await candidatoPara(tex, config.tipo);
          if (!candidato) throw new Error('esta equação não gera o tipo de gráfico escolhido');
          const palco = document.createElement('div');
          palco.style.cssText = `position:fixed;left:-10000px;top:0;width:${largura}px;height:${altura}px`;
          document.body.appendChild(palco);
          try {
            await desenharFigura(palco, candidato, { theme: TEMA_DO_PAPEL,
              ...opcoesEfetivas({ tipo: config.tipo, candidate: candidato, opcoes: config.opcoes }) });
            dataUrl = await imagemDoQuadro(palco as NoComCampo, { largura, altura, escala });
          } finally { await limparFigura(palco as NoComCampo); palco.remove(); }
        }
        const caminho = await salvarImagem(await blobDoDataUrl(dataUrl));
        if (!caminho) throw new Error('o servidor não devolveu o caminho da imagem');
        f.graficoPng = { assinatura, caminho, largura: Math.round(largura * escala), altura: Math.round(altura * escala), dpi: DPI };
        resultado.geradas += 1;
      } catch (erro) {
        const motivo = String((erro as { message?: unknown })?.message || erro);
        resultado.falhas.push({ id: `${b.id}:${linha.id}`, motivo });
        aviso(`gráfico de ${b.id}/${linha.id}: ${motivo}`);
      }
    }
  }

  for (const b of doc?.blocks || []) {
    const figura = figuraDoBloco(b);
    if (!figura) continue;

    const largura = larguraDaColuna(b.coluna);
    const altura = alturaDoQuadro(figura.altura);
    // O quadro vivo (o que o autor está vendo) entra na conta ANTES da
    // assinatura: o estado da vista dele — zoom, câmera — é parte do que a
    // captura leva.
    const vivo = quadroVivo(paginas, b, figura);
    const assinatura = [
      assinaturaDoQuadro({ id: b.id, tipo: figura.tipo, tex: figura.tex, altura: figura.altura,
        tema: TEMA_DO_PAPEL, opcoes: figura.opcoes }),
      `${Math.round(largura)}x${Math.round(altura)}`, DPI, estadoDaVista(vivo),
    ].join('\u0001');

    const guardado = b.dados.figuraPng;
    if (guardado?.caminho && guardado.assinatura === assinatura) {
      resultado.prontas += 1;
      continue;
    }

    try {
      const dataUrl = await pngDoBloco(b, figura, { vivo, largura, altura, escala });
      const caminho = await salvarImagem(await blobDoDataUrl(dataUrl));
      if (!caminho) throw new Error('o servidor não devolveu o caminho da imagem');
      b.dados.figuraPng = {
        assinatura,
        caminho,
        largura: Math.round(largura * escala),
        altura: Math.round(altura * escala),
        dpi: DPI,
      };
      resultado.geradas += 1;
    } catch (erro) {
      // Sem PNG, o `.tex` cai no comportamento antigo (a equação): o pacote
      // continua compilando, e o autor é avisado.
      resultado.falhas.push({ id: b.id, motivo: String((erro as { message?: unknown })?.message || erro) });
      aviso(`figura de ${b.id}: ${(erro as { message?: unknown })?.message || erro}`);
    }


  }
  return resultado;
}
