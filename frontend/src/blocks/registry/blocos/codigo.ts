// filepath: web/src/blocks/registry/blocos/codigo.ts
import { paraLaTeX } from '../../../inline.ts';
import { fatiaDeLinhas } from '../../../paginar.ts';
import { COLUNA, TIPO_CAMPO, TIPO_BLOCO } from '../../../constants.ts';
import { OPCOES_LINGUAGEM, attr, creditoDe, creditoDoPrograma, editavel, esc } from '../comum.ts';
import { realcar } from '../realce.ts';
import { perfilAbnt } from '../legenda-tex.ts';
import type { DefinicaoBloco } from '../comum.ts';
import { defaultsDoTipo } from '../../catalogo.mts';

// --- cartão de código (l.467-527) ---------------------------------------
export const codigo: DefinicaoBloco = {
  categoria: 'ilustracao',
  label: 'Código',
  fields: [
    { key: 'linguagem', label: 'Linguagem', tipo: TIPO_CAMPO.ESCOLHA, opcoes: OPCOES_LINGUAGEM },
    { key: 'titulo', label: 'Título (opcional)', tipo: TIPO_CAMPO.TEXTO },
    { key: 'credito', label: 'Crédito', tipo: TIPO_CAMPO.TEXTO,
      dica: 'aceita \\citeonline{chave} — ex.: Adaptado de \\citeonline{backus1978}. Vazio: sai sem crédito' },
    { key: 'quebra', label: 'Quebrar linhas longas', tipo: TIPO_CAMPO.ESCOLHA,
      opcoes: [['sim', 'sim'], ['nao', 'não (rola na horizontal)']],
      dica: 'o .cls já usa breaklines=true nas duas listagens: sim é o fiel ao PDF' },
    { key: 'codigo', label: 'Código', tipo: TIPO_CAMPO.AREA },
  ],
  defaults: defaultsDoTipo(TIPO_BLOCO.CODIGO),
  colunaPadrao: COLUNA.TEXTO,
  trocaColuna: true,
  // o .cls: before = \addvspace{6pt} + \needspace{6\baselineskip}, after 6pt
  espacos: { antes: 6, depois: 6 },
  precisaDepois: 6,          // \needspace{6\baselineskip} (l.516)
  fatias: (b, ctx) => {
    const linguagem = String(b.dados?.linguagem || '');
    const linhas = String(b.dados?.codigo || '').replace(/\t/g, '    ').split('\n');
    while (linhas.length && linhas[linhas.length - 1].trim() === '') linhas.pop();
    if (!linhas.length) return [];
    const realcadas = linhas.map((l) => (linguagem ? realcar(l, linguagem) : esc(l)));
    return [fatiaDeLinhas({
      base: {
        tipo: TIPO_BLOCO.CODIGO, id: b.id, nome: 'Código',
        atributos: attr(b, codigo),
        editavel: editavel(b, 'codigo'),
        campoNota: 'codigo',
        // `breaklines=true` nas duas listagens do .cls: quebrar é o padrão fiel.
        quebra: String(b.dados?.quebra || 'sim') !== 'nao',
        titulo: b.dados?.titulo ? esc(b.dados.titulo) : '',
        credito: creditoDoPrograma(b, ctx),
      },
      linhas: realcadas, de: 0, ate: realcadas.length,
    })];
  },
  toTeX: (b, ctx) => {
    // O `[]` vai sempre: sem ele o LaTeX procura o argumento opcional na primeira linha
    // do código, e um `#` ali dá erro de compilação e um `[` some da listagem.
    const lang = `[${b.dados?.linguagem || ''}]`;
    const credito = creditoDe(b);
    // O crédito "Programa N" usa o contador `codigo` do .cls (l.452), o mesmo
    // que o `codepage` usa: o número é dinâmico no PDF, igual ao da folha.
    const complemento = credito ? ` -- ${paraLaTeX(credito)}` : '';
    // O título vai DENTRO do cartão, acima do código, como na folha
    // (`\\codigotitulo`, do artbook.cls e do academico.sty).
    const titulo = String(b.dados?.titulo ?? '').trim();
    return (titulo ? `\\codigotitulo{${paraLaTeX(titulo)}}\n` : '')
      + `\\begin{codigo}${lang}\n${String(b.dados?.codigo ?? '')}\n\\end{codigo}\n`
      + `\\par\\vspace{3pt}\\refstepcounter{codigo}\n`
      // Nos perfis ABNT a folha escreve "*Programa 1* -- crédito" no corpo do
      // texto, em preto; o rótulo cinza sublinhado é o do Artbook.
      + (perfilAbnt(ctx?.perfil)
        ? `{\\small\\noindent\\textbf{\\textit{Programa \\thecodigo}}${complemento}\\par}`
        : `{\\justifying\\footnotesize\\color{notegray}%\n`
          + ` \\noindent\\textbf{\\textit{\\uline{Programa \\thecodigo}}}${complemento}\\par}`);
  },
  resumo: (b) => `${String(b.dados?.linguagem || 'texto')} · ${String(b.dados?.codigo || '').split('\n')[0].slice(0, 34)}`,
};
