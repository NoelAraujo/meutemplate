import { fatiaDeLinhas, medir } from '../../paginar.ts';
import { linhasComFigura } from '../prancha.mts';
import { letraDaSubfigura } from '../../perfis/figura-composta-ita.mts';
import { textoSimples } from '../../inline.ts';
import { attrCelula, attrMedidas, caminhoLinha, creditoLinha, larguraDaFigura } from './desenho.ts';
import { comMarcas, editavel, esc } from './comum.ts';
import type { Bloco, CtxPaginacao } from './comum.ts';
import { realcar } from './realce.ts';

/** Projeção acadêmica: conserva os dados da prancha para a volta ao Artbook. */
export function fatiasDaPranchaIta(bloco: Bloco, ctx: CtxPaginacao) {
  const figuras = linhasComFigura(bloco.dados);
  const composto = figuras.length > 1;
  const numero = esc(ctx.numeros.get(bloco.id) || 'Figura');
  const marca = (texto: string, campo: string) => comMarcas({ texto: texto || '', ctx, bloco, campo });
  const partes = figuras.map((linha, indice) => {
    const dados = linha.figura!;
    const campo = caminhoLinha(linha, 'figura', 'legendaFigura');
    const creditoCampo = caminhoLinha(linha, 'figura', 'credito');
    const letra = composto ? `(${letraDaSubfigura(indice)})` : '';
    const credito = creditoLinha(dados).trim();
    const fonte = credito && credito.toLocaleLowerCase('pt-BR') !== 'autoria própria'
      ? ` (${marca(credito, creditoCampo)})` : '';
    const imagem = String(dados.imagem || '').trim();
    const atributos = ` data-id="${esc(bloco.id)}" data-nome="Subfigura"${attrCelula(linha, 'figura')}`;
    const desenho = imagem
      ? `<div class="figura-imagem-wrap" style="max-width:${larguraDaFigura(dados) * 100}%"><img src="${esc(imagem)}" alt="${esc(textoSimples(dados.legendaFigura || ''))}"${attrMedidas(dados)} onerror="this.closest('.figura-imagem-wrap')?.classList.add('ausente')"><div class="aviso-imagem-ausente">Imagem não encontrada <code>${esc(imagem)}</code></div></div>`
      : '<div class="sem-imagem">(figura)</div>';
    return {
      imagem: `<div class="subfigura-ita"${atributos}>${desenho}<span class="subfigura-letra">${letra}</span></div>`,
      legenda: `<span class="subfigura-descricao"${atributos}>${letra ? `<span>${letra} </span>` : ''}<span${editavel(bloco, campo)} data-placeholder="Descrição da parte">${marca(dados.legendaFigura, campo)}</span><span class="credito"${editavel(bloco, creditoCampo)}>${fonte}</span></span>`,
    };
  });
  // Quebra somente entre fileiras; repete a identificação com continuação e
  // mantém cada descrição junto de sua imagem, sem renumerar a composição.
  const criarFigura = (de: number, ate: number) => ({
    tipo: 'figura', id: bloco.id, nome: 'Figura composta', notas: [],
    html: `<figure class="figura figura-composta-ita" data-id="${esc(bloco.id)}" data-nome="Figura composta">`
      + `<div class="subfiguras-ita${composto ? '' : ' subfiguras-unica'}">${partes.slice(de, ate).map((p: { imagem: string }) => p.imagem).join('')}</div>`
      + `<figcaption class="legenda legenda-ita"><span class="rotulo">${numero}${de ? ' (continuação)' : ''}</span><span class="travessao"> - </span>`
      + `<span class="texto"${de === 0 ? editavel(bloco, 'titulo') : ''} data-placeholder="Título da figura composta">${marca(bloco.dados.titulo, 'titulo')}</span>`
      + `<div class="subfiguras-legenda">${partes.slice(de, ate).map((p: { legenda: string }) => p.legenda).join('; ')}</div></figcaption></figure>`,
    fatiar(this: { largura?: number; html: string }, espaco: number) {
      for (let fim = de + Math.floor((ate - de - 1) / 2) * 2; fim > de; fim -= 2) {
        const parte = criarFigura(de, fim);
        if (medir(parte.html, this.largura || 0).altura <= espaco) {
          return { parte, resto: criarFigura(fim, ate) };
        }
      }
      return null;
    },
  });
  const fatias: import('../../paginar.ts').Fatia[] = partes.length ? [criarFigura(0, partes.length)] : [];
  // Códigos de qualquer modelo entram no fluxo e podem quebrar entre páginas.
  for (const linha of bloco.dados.linhas || []) {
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
        credito: `<span class="rotulo">${esc(ctx.numeros.get(`${bloco.id}:${linha.id}:codigo`) || 'Programa')}</span><span class="travessao"> -- </span><span class="credito"${editavel(bloco, creditoCampo)}>${marca(dados.creditoPrograma, creditoCampo)}</span>`,
      },
      linhas: linhas.map((l) => dados.linguagem ? realcar(l, dados.linguagem) : esc(l)),
      de: 0, ate: linhas.length,
    }));
  }
  return fatias;
}
