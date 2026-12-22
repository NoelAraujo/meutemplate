import { fatiaDeLinhas, medir } from '../../paginar.ts';
import { gradeDoModelo, linhasComFigura, modeloPorId } from '../prancha.mts';
import type { CelulaFigura, LinhaPrancha } from '../prancha.mts';
import { lerRotuloDaSubfigura, letraDaSubfigura, perfilDoIta, rotuloAcimaDaSubfigura } from '../figura-composta.mts';
import { textoSimples } from '../../inline.ts';
import { htmlMatematica } from '../../matematica.ts';
import { htmlDoQuadro, normalizarFigura } from '../../math/figuras.ts';
import { attrCelula, attrMedidas, caminhoLinha, creditoLinha, larguraDaFigura } from './desenho.ts';
import { attrEtiqueta, comMarcas, editavel, esc } from './comum.ts';
import type { BlocoComum, ContextoBloco } from './comum.ts';
import { realcar } from './realce.ts';
import { textoSemImagemTikz } from '../../tikz/situacao.mts';

interface FatiaPranchaComposta {
  tipo: string;
  id?: string;
  nome: string;
  notas: unknown[];
  html: string;
  largura?: number;
  fatiar(espaco: number): { parte: FatiaPranchaComposta; resto: FatiaPranchaComposta } | null;
}

/** Projeta as linhas de uma prancha como figura composta no fluxo acadêmico. */
export function fatiasDaPranchaComposta(bloco: BlocoComum, ctx: ContextoBloco): FatiaPranchaComposta[] {
  const figuras = linhasComFigura(bloco.dados);
  const composto = figuras.length > 1;
  const modelo = modeloPorId(bloco.dados?.modelo);
  const grade = gradeDoModelo(modelo, figuras.length);
  const colunas = composto ? Math.max(2, ...grade.map((linha) => linha.length)) : 1;
  const colunasEfetivas = grade.length ? Math.max(...grade.map((linha) => linha.length)) : colunas;
  const spans: number[] = [];
  const limites: number[] = [];
  // Repetir a última fileira conserva partes de documentos antigos que
  // excedam a capacidade do modelo, sem quebrar uma fileira entre páginas.
  for (let fila = 0; spans.length < figuras.length; fila += 1) {
    const linha = grade.length ? grade[Math.min(fila, grade.length - 1)] : Array(colunas).fill(12 / colunas);
    spans.push(...linha.slice(0, figuras.length - spans.length));
    limites.push(spans.length);
  }
  const numero = esc(ctx.numeros?.get(bloco.id) || 'Figura');
  const perfil = ctx.documento?.estilo?.id;
  const rotuloAcima = rotuloAcimaDaSubfigura(perfil);
  const ita = perfilDoIta(perfil);
  const separador = perfil === 'nuwell-report' ? '. ' : ita ? ' – ' : ' - ';
  const marca = (texto: unknown, campo: string): string => comMarcas({ texto: texto || '', ctx, bloco, campo });
  const partes = figuras.map((linha, indice) => {
    const dados: CelulaFigura = linha.figura ?? {};
    const campo = caminhoLinha(linha, 'figura', 'legendaFigura');
    const creditoCampo = caminhoLinha(linha, 'figura', 'credito');
    const letra = composto ? `(${letraDaSubfigura(indice)})` : '';
    const credito = creditoLinha(dados).trim();
    const fonte = credito && credito.toLocaleLowerCase('pt-BR') !== 'autoria própria'
      ? ` (${marca(credito, creditoCampo)})` : '';
    const imagem = String(dados.imagem || '').trim();
    const tipo = String(dados.tipo || 'imagem');
    const atributos = ` data-id="${esc(bloco.id)}" data-nome="Subfigura"${attrCelula(linha, 'figura')}${attrEtiqueta(bloco, caminhoLinha(linha, 'figura', 'etiqueta'))}`;
    const latexEquacao = String(dados.equacaoLatex || '').trim();
    const grafico = normalizarFigura(dados.grafico || { tipo: 'contour_map', altura: 60, opcoes: {} });
    const desenho = tipo === 'grafico'
      ? latexEquacao
        ? htmlDoQuadro({ id: bloco.id, linha: linha.id, tipo: grafico?.tipo || 'contour_map', tex: latexEquacao, altura: grafico?.altura || 60, largura: larguraDaFigura(dados) })
        : '<div class="sem-imagem">(escreva uma equação para gerar o gráfico)</div>'
      : tipo === 'equacao'
      ? `<div class="subfigura-equacao">${latexEquacao
        ? htmlMatematica(latexEquacao, { exibicao: true, bloco: false, numero: '', atributos: ` data-id="${esc(bloco.id)}" data-campo="${esc(caminhoLinha(linha, 'figura', 'equacaoLatex'))}"` })
        : '<span class="sem-imagem">(escreva uma equação no inspetor)</span>'}</div>`
      : imagem
      ? `<div class="figura-imagem-wrap" style="max-width:${larguraDaFigura(dados) * 100}%"><img src="${esc(imagem)}" alt="${esc(textoSimples(dados.legendaFigura || ''))}"${attrMedidas(dados)} onerror="this.closest('.figura-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente">Imagem não encontrada <code>${esc(imagem)}</code> <span class="detalhe-alerta">Não está guardada neste navegador.</span> <button type="button" class="reparar-imagens" data-reparar-imagens>Reparar imagens</button></div></div>`
      : tipo === 'tikz'
        ? `<div class="sem-imagem">${esc(textoSemImagemTikz(String(bloco.id), String(linha.id), String(dados.tikz || '')))}</div>`
        : '<div class="sem-imagem">(figura)</div>';
    if (rotuloAcima) {
      const { temLetra, pontuacao } = lerRotuloDaSubfigura(dados.legendaFigura);
      // Os dois spans são neutros para o leitor do campo (`paraMarcacao`): o
      // rótulo continua um texto só, e o salvo não muda.
      const texto = pontuacao
        ? `<span>${marca(pontuacao.rotulo, campo)}</span> <span class="subfigura-pontuacao faixa-${pontuacao.faixa}">${marca(pontuacao.nota, campo)}</span>`
        : marca(dados.legendaFigura, campo);
      const rotulo = composto || String(dados.legendaFigura || '').trim()
        ? `<div class="subfigura-rotulo">${letra && !temLetra ? `<span class="subfigura-letra">${letra}</span> ` : ''}`
          + `<span class="subfigura-descricao${pontuacao ? ' com-pontuacao' : ''}"${editavel(bloco, campo)} data-placeholder="Descrição da parte">${texto}</span></div>`
        : '';
      return {
        imagem: `<div class="subfigura subfigura-${esc(tipo)}${pontuacao ? ' subfigura-tela' : ''}" style="grid-column:span ${spans[indice] * colunasEfetivas / 12}"${atributos}>${rotulo}${desenho}`
          + (fonte ? `<div class="credito"${editavel(bloco, creditoCampo)}>${marca(credito, creditoCampo)}</div>` : '') + '</div>',
        legenda: '',
      };
    }
    if (ita) {
      const creditoHTML = fonte ? `<span class="credito"${editavel(bloco, creditoCampo)}>${fonte}</span>` : '';
      return {
        imagem: `<div class="subfigura subfigura-${esc(tipo)}" style="grid-column:span ${spans[indice] * colunasEfetivas / 12}"${atributos}>${desenho}`
          + `<div class="subfigura-rotulo">${letra ? `<span class="subfigura-letra">${letra}</span> ` : ''}`
          + `<span class="subfigura-descricao"${editavel(bloco, campo)} data-placeholder="Descrição da parte">${marca(dados.legendaFigura, campo)}</span>${creditoHTML}</div></div>`,
        legenda: '',
      };
    }
    return {
      imagem: `<div class="subfigura subfigura-${esc(tipo)}" style="grid-column:span ${spans[indice] * colunasEfetivas / 12}"${atributos}>${desenho}<span class="subfigura-letra">${letra}</span></div>`,
      legenda: `<span class="subfigura-descricao"${atributos}>${letra ? `<span>${letra} </span>` : ''}<span${editavel(bloco, campo)} data-placeholder="Descrição da parte">${marca(dados.legendaFigura, campo)}</span><span class="credito"${editavel(bloco, creditoCampo)}>${fonte}</span></span>`,
    };
  });
  // Quebra somente entre fileiras; repete a identificação com continuação e
  // mantém cada descrição junto de sua imagem, sem renumerar a composição.
  const criarFigura = (de: number, ate: number): FatiaPranchaComposta => ({
    tipo: 'figura', id: bloco.id, nome: 'Figura composta', notas: [],
    html: `<div class="prancha-editor figura-composta-editor" data-id="${esc(bloco.id)}">`
      + `<figure class="figura figura-composta" data-id="${esc(bloco.id)}" data-nome="Figura composta">`
      + `<div class="subfiguras${composto ? '' : ' subfiguras-unica'}" style="grid-template-columns:repeat(${colunasEfetivas},minmax(0,1fr))">${partes.slice(de, ate).map((p) => p.imagem).join('')}</div>`
      + `<figcaption class="legenda legenda-composta${perfil === 'tg-ita' ? ' legenda-ita' : ''}"><span class="rotulo">${numero}${de ? ' (continuação)' : ''}</span><span class="travessao">${separador}</span>`
      + `<span class="texto"${de === 0 ? editavel(bloco, 'titulo') : ''} data-placeholder="Título da figura composta">${marca(bloco.dados?.titulo, 'titulo')}</span>`
      + (rotuloAcima || ita ? '' : `<div class="subfiguras-legenda">${partes.slice(de, ate).map((p) => p.legenda).join('; ')}</div>`)
      + '</figcaption></figure>'
      + (de === 0 ? '<div class="prancha-adicionar"><button type="button" data-prancha-act="adicionar-figura">+ subfigura</button><button type="button" data-prancha-act="adicionar-codigo">+ código</button></div>' : '')
      + '</div>',
    fatiar(espaco: number) {
      for (const fim of limites.filter((limite) => limite > de && limite < ate).reverse()) {
        const parte = criarFigura(de, fim);
        if (medir(parte.html, this.largura || 0).altura <= espaco) {
          return { parte, resto: criarFigura(fim, ate) };
        }
      }
      return null;
    },
  });
  const fatias: FatiaPranchaComposta[] = partes.length ? [criarFigura(0, partes.length)] : [];
  // Códigos de qualquer modelo entram no fluxo e podem quebrar entre páginas.
  for (const linha of (bloco.dados?.linhas as LinhaPrancha[] | undefined) || []) {
    if (!linha.codigo) continue;
    const dados = linha.codigo;
    const campo = caminhoLinha(linha, 'codigo', 'codigo');
    const creditoCampo = caminhoLinha(linha, 'codigo', 'creditoPrograma');
    const linhas = String(dados.codigo || '').replace(/\t/g, '    ').split('\n');
    while (linhas.length && !linhas.at(-1)?.trim()) linhas.pop();
    if (!linhas.length) continue;
    fatias.push(fatiaDeLinhas({
      base: {
        tipo: 'codigo', id: bloco.id, nome: 'Código',
        atributos: ` data-id="${esc(bloco.id)}" data-nome="Código"${attrCelula(linha, 'codigo')}`,
        editavel: editavel(bloco, campo), campoNota: campo, quebra: true,
        credito: `<span class="rotulo">${esc(ctx.numeros?.get(`${bloco.id}:${linha.id}:codigo`) || 'Programa')}</span><span class="travessao"> -- </span><span class="credito"${editavel(bloco, creditoCampo)}>${marca(dados.creditoPrograma, creditoCampo)}</span>`,
      },
      linhas: linhas.map((l) => dados.linguagem ? realcar(l, dados.linguagem) : esc(l)),
      de: 0, ate: linhas.length,
    }) as unknown as FatiaPranchaComposta);
  }
  return fatias;
}
