import { COLUNA } from '../../../constants.ts';
import { analisar, palavras, paragrafos, paraLaTeX } from '../../../inline.ts';
import { fatiaDeLinhasDeTabela, fatiaDePalavras } from '../../../paginar.ts';
import { modeloCronograma, descricoesDoCronograma } from '../../cronograma.mts';
import { defaultsDoTipo } from '../../catalogo.mts';
import { attr, esc, editavel, meio, CAMPO_ETIQUETA, type DefinicaoBloco } from '../comum.ts';

export const cronograma: DefinicaoBloco = {
  label: 'Cronograma de projeto', categoria: 'ilustracao', colunaPadrao: COLUNA.TEXTO,
  defaults: defaultsDoTipo('cronograma'), espacos: { antes: 10, depois: 10 },
  fields: [
    { key: 'unidade', label: 'Unidade do período', tipo: 'escolha', opcoes: ['Mês', 'Bimestre', 'Trimestre', 'Semestre', 'Ano'].map(v => [v, v]) },
    { key: 'periodos', label: 'Quantidade de períodos (1 a 36)', tipo: 'texto' },
    { key: 'atividades', label: 'Atividades e períodos', tipo: 'area', dica: 'Uma atividade por linha: Revisão bibliográfica | 1-5, 8. Use intervalos ou períodos separados por vírgulas. Também pode marcar e desmarcar células na folha.' },
    { key: 'mostrarNomes', label: 'Mostrar nomes na grade', tipo: 'alternancia' },
    { key: 'legenda', label: 'Legenda', tipo: 'texto', inline: true },
    CAMPO_ETIQUETA,
  ],
  dicaInline: 'Edite os nomes na folha. Clique ou arraste sobre os períodos para marcar a execução. Use a barra acima da grade para ajustar a duração e adicionar atividades.',
  fatias: (b, ctx) => {
    const modelo = modeloCronograma(b.dados);
    const descricoes = descricoesDoCronograma(b.dados ?? {});
    const mostrarDetalhes = b.dados?.mostrarDetalhes !== false;
    const numeros = Array.from({ length: modelo.quantidade }, (_, i) => i + 1);
    const rotulo = ctx.numeros?.get(b.id) ?? 'Tabela';
    const ferramentas = `<div class="cronograma-ferramentas" contenteditable="false"><div class="cronograma-barra" role="group" aria-label="Editar cronograma">
      <select data-cronograma-config="unidade" aria-label="Unidade dos períodos">${['Mês', 'Bimestre', 'Trimestre', 'Semestre', 'Ano'].map(u => `<option${u === modelo.unidade ? ' selected' : ''}>${u}</option>`).join('')}</select>
      <span class="cronograma-duracao"><button type="button" data-cronograma-act="menos-periodo" aria-label="Remover último período"${modelo.quantidade <= 1 ? ' disabled' : ''}>−</button><label><input type="number" min="1" max="36" value="${modelo.quantidade}" data-cronograma-config="periodos" aria-label="Quantidade de períodos"><span>períodos</span></label><button type="button" data-cronograma-act="mais-periodo" aria-label="Adicionar período"${modelo.quantidade >= 36 ? ' disabled' : ''}>+</button></span>
      <button type="button" data-cronograma-act="nomes" aria-pressed="${!!b.dados?.mostrarNomes}" title="Alternar nomes ou números na grade">${b.dados?.mostrarNomes ? 'Nomes' : 'Números'}</button>
      <button type="button" data-cronograma-act="detalhes" aria-pressed="${mostrarDetalhes}" title="Mostrar descrições das atividades">Detalhes</button>
      <button type="button" class="cronograma-adicionar" data-cronograma-act="adicionar">+ Atividade</button>
    </div></div>`;
    const acoes = (linha: number) => `<span class="cronograma-linha-acoes" contenteditable="false" role="group" aria-label="Organizar atividade ${linha + 1}">
      <button type="button" data-cronograma-act="descricao" data-cronograma-linha="${linha}" aria-label="Detalhar atividade" title="Escrever descrição">¶</button>
      <button type="button" data-cronograma-act="subir" data-cronograma-linha="${linha}" aria-label="Mover atividade para cima"${linha === 0 ? ' disabled' : ''}>↑</button>
      <button type="button" data-cronograma-act="descer" data-cronograma-linha="${linha}" aria-label="Mover atividade para baixo"${linha === modelo.atividades.length - 1 ? ' disabled' : ''}>↓</button>
      <button type="button" data-cronograma-act="remover" data-cronograma-linha="${linha}" aria-label="Remover atividade"${modelo.atividades.length <= 1 ? ' disabled' : ''}>×</button>
    </span>`;
    const nome = (linha: number, texto: string) => `<span class="cronograma-nome"${editavel(b, 'atividades')} data-cronograma-atividade="${linha}" data-placeholder="Nome da atividade" title="Clique para editar o nome" role="textbox" aria-label="Nome da atividade ${linha + 1}" aria-multiline="false">${esc(texto)}</span>`;
    const montar = (de: number, ate: number) => `<figure class="cronograma"${attr(b, cronograma)}>${ferramentas}`
      + `<table class="cronograma-grade" style="width:min(100%, ${modelo.quantidade * 7 + (b.dados?.mostrarNomes ? 45 : 24)}mm)"><colgroup><col style="width:${b.dados?.mostrarNomes ? 35 : 18}%"><col span="${modelo.quantidade}"></colgroup><thead><tr><th class="cronograma-canto"></th><th colspan="${modelo.quantidade}">${esc(modelo.unidade)}</th></tr>`
      + `<tr><th scope="col">Atividades</th>${numeros.map(p => `<th scope="col">${p}</th>`).join('')}</tr></thead><tbody>`
      + modelo.atividades.slice(de, ate).map((a, i) => `<tr><th scope="row" title="${esc(a.nome)}">${b.dados?.mostrarNomes ? nome(de + i, a.nome) : de + i + 1}${acoes(de + i)}</th>`
        + numeros.map(p => { const ativo = a.periodos.includes(p); return `<td class="${ativo ? 'cronograma-ativo' : ''}"><button type="button" data-cronograma-linha="${de + i}" data-cronograma-periodo="${p}" aria-pressed="${ativo}" aria-label="${esc(a.nome)}, ${esc(modelo.unidade)} ${p}" title="${esc(a.nome)} · ${esc(modelo.unidade)} ${p}"><span>${ativo ? '■' : ''}</span></button></td>`; }).join('') + '</tr>').join('')
      + `</tbody></table><figcaption>${esc(rotulo)}: <span${editavel(b, 'legenda')}>${esc(b.dados?.legenda)}</span>${de > 0 ? ' (continuação)' : ''}</figcaption></figure>`;
    const lista: unknown[] = [];
    for (let i = 0; i < modelo.atividades.length; i++) {
      if (!mostrarDetalhes && b.dados?.mostrarNomes) continue;
      const vazio = b.dados?.mostrarNomes && !descricoes.some(d => d.trim());
      lista.push({ tipo: 'cronograma', id: b.id, nome: 'Atividades do cronograma', html: `<div class="cronograma-atividade${vazio ? ' cronograma-detalhe-vazio' : ''}"${attr(b, cronograma)}><span>${i + 1}.</span> ${nome(i, modelo.atividades[i].nome)}${acoes(i)}</div>`, notas: [], fatiar: null });
      if (!mostrarDetalhes) continue;
      const campo = `descricoes.${i}`;
      const textos = paragrafos(descricoes[i], ctx.literal);
      if (!textos.length) textos.push('');
      const contadorMat = { prox: 0 };
      for (const texto of textos) {
        const { pedacos } = analisar(texto, ctx.contadorNotas, contadorMat, ctx.contadorLacunas);
        const itens = palavras(pedacos);
        lista.push(fatiaDePalavras({ base: {
          tipo: 'cronograma', id: b.id, nome: 'Descrição da atividade',
          atributos: `${attr(b, cronograma)}${editavel(b, campo)} data-placeholder="Descreva como esta atividade será realizada…" aria-label="Descrição da atividade ${i + 1}"`,
          classe: `par cronograma-descricao${!texto.trim() ? ' cronograma-descricao-em-branco' : ''}${vazio ? ' cronograma-detalhe-vazio' : ''}`,
          campoNota: campo, ctx: meio(ctx, b, campo),
        }, itens, de: 0, ate: itens.length, continua: false }));
      }
    }
    return [...lista, fatiaDeLinhasDeTabela({ base: { tipo: 'cronograma', id: b.id, nome: 'Cronograma de projeto' }, de: 0, ate: modelo.atividades.length, montar })];
  },
  toTeX: (b) => {
    const modelo = modeloCronograma(b.dados);
    const n = modelo.quantidade;
    const tex = (v: unknown) => paraLaTeX(String(v ?? ''));
    const descricoes = descricoesDoCronograma(b.dados ?? {});
    const detalhes = b.dados?.mostrarDetalhes !== false;
    const entradas = (!b.dados?.mostrarNomes || (detalhes && descricoes.some(d => d.trim())))
      ? modelo.atividades.map((a, i) => ({nome: a.nome, descricao: detalhes ? descricoes[i] : ''})) : [];
    const lista = entradas.length ? `\\begin{enumerate}\n${entradas.map(a => `\\item \\textbf{${tex(a.nome)}}${a.descricao ? `\\par\n${tex(a.descricao)}` : ''}`).join('\n')}\n\\end{enumerate}\n` : '';
    return lista + `\\par\\refstepcounter{table}${b.dados?.etiqueta ? `\\label{${tex(b.dados.etiqueta)}}` : ''}\n\\begin{center}${n > 24 ? '\\scriptsize' : '\\small'}\n`
      + `\\setlength{\\tabcolsep}{1pt}\n\\begin{supertabular}{|${b.dados?.mostrarNomes ? 'p{0.35\\linewidth}' : '>{\\centering\\arraybackslash}p{0.15\\linewidth}'}|${(`>{\\centering\\arraybackslash}p{${(b.dados?.mostrarNomes ? .45 : .65) / n}\\linewidth}|`).repeat(n)}}\n`
      + `\\cline{2-${n + 1}}\n\\multicolumn{1}{c|}{} & \\multicolumn{${n}}{c|}{${tex(modelo.unidade)}} \\\\\n\\hline\n`
      + `Atividades & ${Array.from({length:n}, (_,i) => i+1).join(' & ')} \\\\\n\\hline\n`
      + `\\tablehead{\\hline Atividades & ${Array.from({length:n}, (_,i) => i+1).join(' & ')} \\\\\n\\hline}\n`
      + modelo.atividades.map((a,i) => `${b.dados?.mostrarNomes ? tex(a.nome) : i+1} & ${Array.from({length:n}, (_,p) => a.periodos.includes(p+1) ? '\\cellcolor[gray]{0.4}\\textcolor[gray]{0.4}{X}' : '\\phantom{X}').join(' & ')} \\\\\n\\hline`).join('\n')
      + `\n\\end{supertabular}\n\\par\\smallskip Tabela \\thetable: ${tex(b.dados?.legenda)}\n\\end{center}\n`;
  },
  resumo: (b) => `${modeloCronograma(b.dados).atividades.length} atividades · ${modeloCronograma(b.dados).quantidade} períodos`,
};
