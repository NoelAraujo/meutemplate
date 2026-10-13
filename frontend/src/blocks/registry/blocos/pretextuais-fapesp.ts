import { COLUNA } from '../../../constants.ts';
import { paraLaTeX } from '../../../inline.ts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { esc, editavel, type DefinicaoBloco, type BlocoComum } from '../comum.ts';

const campos = [
  ['titulo', 'Título em português'], ['tituloIngles', 'Título em inglês'],
  ['pesquisador', 'Pesquisador responsável / orientador'], ['instituicao', 'Instituição sede'],
  ['candidato', 'Candidato à bolsa'], ['resumo', 'Resumo em português'], ['abstract', 'Abstract em inglês'],
];
const campo = (b: BlocoComum, chave: string, tag = 'div') =>
  `<${tag} class="fapesp-${chave}" data-placeholder="${esc(chave === 'resumo' ? 'Escreva o resumo em até 20 linhas.' : campos.find(([key]) => key === chave)?.[1] ?? chave)}"${editavel(b, chave)}>${esc(b.dados?.[chave]).replace(/\n/g, '<br>')}</${tag}>`;

export const pretextuaisFapesp: DefinicaoBloco = {
  label: 'Folhas de rosto · FAPESP', categoria: 'abertura',
  dicaInline: 'Modelo autoral baseado no roteiro FAPESP. Resumos: até 20 linhas. Regular: até 25 páginas de conteúdo; bolsas: até 20 páginas. Orçamento e demais anexos são enviados no SAGe.',
  fields: [
    { key: 'modalidade', label: 'Modalidade da bolsa', tipo: 'escolha', opcoes: [['Iniciação Científica', 'Iniciação Científica'], ['Mestrado', 'Mestrado'], ['Doutorado', 'Doutorado'], ['Doutorado Direto', 'Doutorado Direto'], ['Pós-Doutorado', 'Pós-Doutorado']], dica: 'Aplicável ao template de bolsas. Confira também as normas específicas da modalidade.' },
    ...campos.map(([key, label]) => ({ key, label, tipo: ['resumo', 'abstract'].includes(key) ? 'area' : 'texto', inline: true,
      dica: ['resumo', 'abstract'].includes(key) ? 'Máximo de 20 linhas na folha renderizada. Confira o PDF antes de enviar.' : '' })),
  ],
  defaults: defaultsDoTipo('pretextuais-fapesp'), colunaPadrao: COLUNA.TEXTO,
  foraDaGrade: true, foraDoFluxo: true, espacos: { antes: 0, depois: 0 },
  fatias: (b, ctx) => {
    const perfil = ctx.documento?.estilo?.id;
    if (!['fapesp-regular', 'fapesp-bolsas'].includes(perfil ?? '')) return [];
    const regular = perfil === 'fapesp-regular';
    return (regular ? [false, true] : [false]).map((ingles) => {
      const titulo = ingles ? 'Research proposal' : 'Projeto de pesquisa';
      const html = `<div class="fapesp-rosto"><div class="fapesp-modalidade">${regular ? (ingles ? 'Regular Research Grant' : 'Auxílio à Pesquisa Regular') : esc(b.dados?.modalidade)}</div>`
        + campo(b, ingles ? 'tituloIngles' : 'titulo', 'h1')
        + `<p>${ingles ? 'Principal Investigator' : regular ? 'Pesquisador responsável' : 'Orientador'}</p>` + campo(b, 'pesquisador')
        + (!regular ? '<p>Candidato</p>' + campo(b, 'candidato') : '')
        + `<p>${ingles ? 'Host institution' : 'Instituição sede'}</p>` + campo(b, 'instituicao')
        + `<h2>${ingles ? 'Abstract' : 'Resumo'}</h2>` + campo(b, ingles ? 'abstract' : 'resumo') + '</div>';
      return { tipo: 'pretextuais-fapesp', id: b.id, nome: titulo, html: '', notas: [], fatiar: null,
        paginaEspecial: { id: `${b.id}-${ingles ? 'en' : 'pt'}`, titulo, html, classes: 'papel-pretextual papel-fapesp-rosto', blocoId: b.id, semFolio: false, contaFolha: true, paridadeAlvo: '' } };
    });
  },
  // A mesma folha que `fatias` desenha: modalidade no topo, título, cada rótulo
  // com o valor na linha de baixo e o resumo — antes o PDF omitia a modalidade
  // e trocava os rótulos ("Pesquisador responsável / orientador:").
  toTeX: (b, ctx) => {
    const regular = (ctx.perfil ?? ctx.documento?.estilo?.id) === 'fapesp-regular';
    const tex = (key: string) => paraLaTeX(String(b.dados?.[key] ?? ''));
    const item = (rotulo: string, chave: string) => `{\\bfseries ${rotulo}\\par}\n${tex(chave)}\\par\\medskip\n`;
    return (regular ? [false, true] : [false]).map((en) =>
      '\\clearpage\n'
      + `{\\centering\\normalsize ${regular ? (en ? 'Regular Research Grant' : 'Auxílio à Pesquisa Regular') : tex('modalidade')}\\par}\n\\bigskip\n`
      + `{\\centering\\normalsize\\bfseries \\MakeUppercase{${tex(en ? 'tituloIngles' : 'titulo')}}\\par}\n\\bigskip\n`
      + item(en ? 'Principal Investigator' : regular ? 'Pesquisador responsável' : 'Orientador', 'pesquisador')
      + (!regular ? item('Candidato', 'candidato') : '')
      + item(en ? 'Host institution' : 'Instituição sede', 'instituicao')
      + `{\\centering\\section*{${en ? 'Abstract' : 'Resumo'}}}\n\\noindent ${tex(en ? 'abstract' : 'resumo')}\n\\clearpage\n`).join('\n');
  },
  resumo: (b) => b.dados?.titulo || 'Identificação e resumos do projeto',
};
