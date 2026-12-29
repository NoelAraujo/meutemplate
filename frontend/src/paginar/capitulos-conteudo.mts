// filepath: web/src/paginar/capitulos-conteudo.mts
// ============================================================================
// O PERCURSO DOS BLOCOS -> CAPÍTULOS: agrupa os blocos nas colunas de texto e
// nota, trata índice/capítulo/folha de atividade, separa os blocos com
// `_posTextual` e aplica as quebras de página própria dos grupos de exercício.
// ============================================================================

import { semTipografia } from '../inline.ts';
import { conteudoDepoisDaFolha } from '../blocks/folha-atividade.mts';
import { palavraDaParte, rotuloDaParte } from '../blocks/parte.mts';
import type { ContextoBloco } from '../blocks/registry/comum.ts';
import { COLUNA, TIPO_BLOCO } from '../constants.ts';
import { esc } from '../esc.ts';
import { ehGrupoDeExercicio, grupoDoMaterial, materialDoDocumento, nomeDoGrupo } from '../material.mts';
import type {
  BlocoDeCapitulo, CapituloMontado, DocumentoDeCapitulo, RegistroDeBlocos,
} from './capitulos-tipos.mts';
import { marcaCorrenteIta } from './folhas-ita.ts';
import { texto } from './regras-capitulos.mts';
import { ehPerfilEditorial, marcarFatiaEditorial } from './editorial.ts';
import type { PerfilDeCapitulos } from './regras-capitulos.mts';
import type { Fatia } from './tipos.ts';

interface MarcacaoPosTextual {
  marcador?: unknown;
  grupo?: unknown;
  campo?: unknown;
}

export interface OpcoesConteudoDeCapitulos {
  doc: DocumentoDeCapitulo;
  registry: RegistroDeBlocos;
  ctx: ContextoBloco;
  perfil: PerfilDeCapitulos;
  composicao?: string;
  colunaDoGrupo?: Map<string, string>;
  fluxoEntreColunas?: boolean;
}

export interface ResultadoDoConteudoDeCapitulos {
  capitulos: CapituloMontado[];
  blocosPosTextuais: Map<string, BlocoDeCapitulo[]>;
  fatiasPretextuaisUnip: Fatia[];
}

export function montarCapitulosDoConteudo({
  doc, registry, ctx, perfil, composicao, colunaDoGrupo, fluxoEntreColunas,
}: OpcoesConteudoDeCapitulos): ResultadoDoConteudoDeCapitulos {
  const { tccUnip, posTextual, sufixoPosTextual, posTextuaisAtivas, divisorias, ita } = perfil;
  const capitulos: CapituloMontado[] = [];
  const fatiasPretextuaisUnip: Fatia[] = [];
  const blocosPosTextuais = new Map<string, BlocoDeCapitulo[]>();
  let atual: CapituloMontado = { cabecalho: null, nota: [], texto: [] };
  const material = materialDoDocumento(doc.metadadosAcademicos);
  for (let indiceBloco = 0; indiceBloco < doc.blocks.length; indiceBloco += 1) {
    const b = doc.blocks[indiceBloco];
    const pos = (b.dados?._posTextual ?? null) as MarcacaoPosTextual | null;
    if (posTextual && pos) {
      if (!pos.marcador) {
        const grupo = typeof pos.grupo === 'string' && pos.grupo
          ? pos.grupo
          : (pos.campo === 'conteudoApendice' ? `__apendice-${sufixoPosTextual}` : `__anexo-${sufixoPosTextual}`);
        const lista = blocosPosTextuais.get(grupo) || [];
        lista.push(b);
        blocosPosTextuais.set(grupo, lista);
      }
      continue;
    }
    // O ÍNDICE é o último elemento pós-textual e sai em folha própria, como as
    // Referências: vira um capítulo com o título dele. As páginas de cada termo
    // entram depois, no `preencherIndice`, quando a numeração já existe.
    if (b.tipo === TIPO_BLOCO.INDICE) {
      // Pós-textual: documento em branco não mostra índice (nem template novo).
      if (!posTextuaisAtivas) continue;
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      capitulos.push({
        cabecalho: {
          id: b.id,
          tituloSecao: texto(b.dados?.titulo) || 'Índice',
          html: `<header class="capitulo capitulo-pos-textual" data-id="${b.id}" data-nome="${texto(b.dados?.titulo) || 'Índice'}">`
            + `<span class="tit">${texto(b.dados?.titulo) || 'Índice'}</span></header>`,
        },
        nota: [],
        texto: registry[b.tipo].fatias(b, ctx),
      });
      atual = { cabecalho: null, nota: [], texto: [] };
      continue;
    }
    if (b.tipo === TIPO_BLOCO.CAPITULO) {
      if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
      // O cabeçalho já vira HTML pronto: a página de Referências usa o mesmo
      // caminho, com um título que não é bloco.
      let html = registry.capitulo.fatias(b, ctx)[0].html;
      // Abertura medida como um conjunto, com os IDs e controles de cada bloco.
      const chamada = doc.blocks[indiceBloco + 1];
      const foto = doc.blocks[indiceBloco + 2];
      const legenda = doc.blocks[indiceBloco + 3];
      if (doc.estilo?.id?.startsWith('rose-editorial-')
        && chamada?.tipo === 'paragrafo' && chamada.dados?.papelEditorial === 'chamada'
        && foto?.tipo === 'figura') {
        const temLegenda = legenda?.tipo === 'paragrafo' && legenda.dados?.papelEditorial === 'legenda-abertura';
        const imagem = registry.figura.fatias(foto, ctx)[0].html;
        const categoria = registry.paragrafo.fatias(chamada, ctx).map(f => f.html).join('');
        const credito = temLegenda ? registry.paragrafo.fatias(legenda, ctx).map(f => f.html).join('') : '';
        html = `<div class="abertura-ilustrada"><div>${categoria}${html}</div><div>${imagem}${credito}</div></div>`;
        if (b.dados?.retratoAbertura === 'grande') {
          html = html.replace('class="abertura-ilustrada"', 'class="abertura-ilustrada retrato-grande"');
        }
        indiceBloco += temLegenda ? 3 : 2;
      }
      const parte = palavraDaParte(b.dados);
      const numeroDoBloco = String(ctx.numeros?.get(b.id) || '');
      const numero = esc(parte ? rotuloDaParte(b.dados, numeroDoBloco) : numeroDoBloco);
      const titulo = esc(semTipografia(String(b.dados?.titulo || '')));
      atual = {
        // `tituloSecao` é o texto PURO do título: o cabeçalho corrente da UNIFESP
        // imprime o nome da seção nas folhas de continuação.
        cabecalho: {
          html,
          id: b.id,
          tituloSecao: titulo,
          ...(ehPerfilEditorial(doc.estilo?.id ?? '') ? {
            tituloTexto: semTipografia(String(b.dados?.titulo || '')),
            layout: {
              larguraLateral: Number(b.dados?.larguraLateral) || 0,
              lado: String(b.dados?.ladoLateral ?? ''),
              colunas: String(b.dados?.colunas ?? ''),
              semCabecalho: b.dados?.semCabecalho === true || b.dados?.semCabecalho === 'sim',
              semFolio: b.dados?.semFolio === true || b.dados?.semFolio === 'sim',
              tituloCorrente: String(b.dados?.tituloCorrente ?? ''),
            },
          } : {}),
          // `\leftmark` da ita.cls (fancyhdr): "CAPÍTULO N. TÍTULO" em caixa alta
          // (capítulo sem número: só o título). Texto cru — quem desenha escapa.
          marcaCorrente: ita ? marcaCorrenteIta(parte ? '' : numeroDoBloco, String(b.dados?.titulo || '')) : undefined,
        },
        nota: [],
        texto: [],
        // O título NÃO se repete na página seguinte (a norma diz que não é
        // preciso), e a folha é contada sem número.
        divisoria: divisorias
          ? `<div class="unifesp-divisoria"><span class="unifesp-divisoria-titulo">`
            + `${numero ? `${numero} ` : ''}${titulo}</span></div>`
          : null,
      };
      continue;
    }
    const def = registry[b.tipo];
    if (!def) continue;
    const grupoBruto = b.dados?._grupo;
    const nomeGrupo = typeof grupoBruto === 'string' ? grupoBruto.trim() : '';
    const configGrupo = nomeGrupo ? grupoDoMaterial(material, nomeGrupo) : null;
    const grupoAnterior = nomeDoGrupo(doc.blocks[indiceBloco - 1]);
    if (configGrupo?.paginaPropria && nomeGrupo && grupoAnterior !== nomeGrupo
      && (atual.cabecalho || atual.nota.length || atual.texto.length)) {
      capitulos.push(atual);
      atual = { cabecalho: null, nota: [], texto: [] };
    }
    const col = composicao === 'uma-coluna' || composicao === 'poster' || fluxoEntreColunas
      ? COLUNA.TEXTO : (b.coluna || colunaDoGrupo?.get(nomeGrupo) || def.colunaPadrao);
    // A FOLHA DE ATIVIDADE consome, como conteúdo dela, os blocos seguintes até
    // o próximo `folha`/`capitulo`. Eles são renderizados pelo MESMO `fatias` de
    // sempre (e já passaram pelo filtro do `material.mts` em `docVisivel`), mas
    // o HTML entra dentro da página inteira da folha em vez de virar fatias
    // soltas no fluxo. O callback adia a renderização até depois do cabeçalho,
    // para notas de rodapé e lacunas seguirem a ordem do texto na folha.
    let fatias: Fatia[];
    if (b.tipo === TIPO_BLOCO.FOLHA) {
      const faixa = conteudoDepoisDaFolha(doc.blocks, indiceBloco);
      let conteudo: Array<{ id?: string; tipo?: string; dados?: Record<string, unknown>; html: string }> | null = null;
      const renderizarConteudo = (): Array<{ id?: string; tipo?: string; dados?: Record<string, unknown>; html: string }> => {
        if (conteudo) return conteudo;
        conteudo = [];
        for (const filho of faixa.blocos) {
          const defFilho = registry[filho.tipo ?? ''];
          if (!defFilho?.fatias) continue;
          // O filho precisa saber a folha dona e a versão da prova: é o que
          // embaralha as alternativas da questão (e o gabarito acompanha).
          const fatiasFilho = defFilho.fatias(filho, { ...ctx, folhaId: b.id, folhaVersao: b.dados?.versao ?? '' });
          const html = fatiasFilho
            .map((fatia) => String(fatia?.html || fatia?.prancha?.html || ''))
            .join('');
          if (html) conteudo.push({ id: filho.id, tipo: filho.tipo, dados: filho.dados, html });
        }
        return conteudo;
      };
      fatias = def.fatias(b, { ...ctx, folhaConteudo: renderizarConteudo });
      // Pula os blocos que já foram consumidos pela folha.
      indiceBloco = faixa.fim - 1;
    } else {
      fatias = def.fatias(b, ctx);
    }
    // No fluxo entre colunas, o exercício tenta ficar inteiro na mesma coluna.
    if (fluxoEntreColunas && nomeGrupo && configGrupo && ehGrupoDeExercicio(configGrupo)) {
      for (const fatia of fatias) fatia.grupoNaColuna = nomeGrupo;
    }
    if (ehPerfilEditorial(doc.estilo?.id ?? '')) {
      for (const fatia of fatias) marcarFatiaEditorial(fatia, b.dados);
    }
    if (composicao === 'poster' && fatias.length && b.dados?._posterPosicao) {
      const p = b.dados._posterPosicao as { coluna?: unknown; pagina?: unknown; topo?: unknown };
      if (typeof p.coluna === 'number' && Number.isInteger(p.coluna) && p.coluna >= 1 && p.coluna <= 3
          && typeof p.pagina === 'number' && Number.isInteger(p.pagina) && p.pagina >= 1
          && typeof p.topo === 'number' && Number.isFinite(p.topo) && p.topo >= 0) {
        fatias[0].posicaoPoster = { pagina: p.pagina, coluna: p.coluna, topo: p.topo };
      }
    }
    if (tccUnip && b.tipo === TIPO_BLOCO.PRETEXTUAIS_UNIP) {
      fatiasPretextuaisUnip.push(...fatias);
      continue;
    }
    (col === COLUNA.NOTA ? atual.nota : atual.texto).push(...fatias);
    const proximoMesmoGrupo = nomeGrupo && nomeDoGrupo(doc.blocks[indiceBloco + 1]) === nomeGrupo;
    if (configGrupo?.paginaPropria && nomeGrupo && !proximoMesmoGrupo) {
      capitulos.push(atual);
      atual = { cabecalho: null, nota: [], texto: [] };
    }
  }
  if (atual.cabecalho || atual.nota.length || atual.texto.length) capitulos.push(atual);
  return { capitulos, blocosPosTextuais, fatiasPretextuaisUnip };
}
