// filepath: web/src/ui/inspetor-material.mts
// ============================================================================
// MATERIAL DO ALUNO/PROFESSOR NO INSPETOR — HTML puro, sem DOM nem state.
//
// O bloco que transforma papel e grupo em controles (natureza, ocultar, página
// própria, mover/duplicar o exercício). O inspetor passa o documento e as
// seções abertas prontos; nada aqui lê `state` nem registra evento.
// ============================================================================

import { infoDe, rotuloComInfo } from './inspetor-info.mts';
import { esc } from '../esc.ts';
import {
  PAPEIS, ROTULO_PAPEL, ROTULO_TIPO_GRUPO, TIPO_GRUPO, TIPOS_GRUPO, blocosDoGrupo,
  grupoDoMaterial, materialDoDocumento, nomeDoGrupo, papelDoBloco, type TipoGrupo,
} from '../material.mts';
import type { BlocoInspetor } from './inspetor-campos.mts';

export interface ContextoDoMaterial {
  abertos: ReadonlySet<string>;
  blocos: BlocoInspetor[];
  metadadosAcademicos: unknown;
}

/** A seção "Material" do bloco, ou vazia nos blocos pré-textuais. */
export function htmlDoMaterial(b: BlocoInspetor, contexto: ContextoDoMaterial): string {
  if (String(b.tipo || '').startsWith('pretextuais-')) return '';
  const { abertos, blocos, metadadosAcademicos } = contexto;
  const papelAtual = papelDoBloco(b) || '';
  const grupo = nomeDoGrupo(b);
  // Fechado por padrão: num texto comum o material não é assunto. Abre sozinho quando o bloco
  // já tem papel ou grupo (e lembra o que o autor abriu).
  const abertoMaterial = abertos.has('material') || !!papelAtual || !!grupo;
  const membros = grupo ? blocosDoGrupo(blocos, grupo).length : 0;
  const config = grupo ? grupoDoMaterial(materialDoDocumento(metadadosAcademicos), grupo) : null;
  const off = grupo ? '' : ' disabled';
  const opcaoTipo = (tipo: TipoGrupo) => `<option value="${esc(tipo)}"${config?.tipo === tipo ? ' selected' : ''}>${esc(ROTULO_TIPO_GRUPO[tipo])}</option>`;
  const opcaoPapel = '<option value=""' + (config?.papel ? '' : ' selected') + '>— Sem papel próprio —</option>'
    + PAPEIS.map((papel) => `<option value="${esc(papel)}"${config?.papel === papel ? ' selected' : ''}>${esc(ROTULO_PAPEL[papel])}</option>`).join('');
  const resumo = grupo ? `${esc(grupo)} · ${membros}` : (papelAtual ? esc(ROTULO_PAPEL[papelAtual as keyof typeof ROTULO_PAPEL] ?? papelAtual) : 'sem marcação');
  return `<details class="grupo-campos material-secao" data-grupo="material"${abertoMaterial ? ' open' : ''}>`
    + `<summary>Material<span class="insp-resumo">${resumo}</span></summary><div class="grupo-corpo">`
    + '<div class="campo material-do-bloco">'
    + rotuloComInfo('material-papel', 'Papel no material', 'A versão do aluno omite dica, resolução e orientação; "somente exercícios" deixa o texto corrido de fora.')
    + '<select id="material-papel" class="campo" data-key="_papel">'
    + '<option value=""' + (papelAtual ? '' : ' selected') + '>— Sem marcação —</option>'
    + PAPEIS.map((papel) => `<option value="${esc(papel)}"${papelAtual === papel ? ' selected' : ''}>${esc(ROTULO_PAPEL[papel])}</option>`).join('')
    + '</select>'
    + rotuloComInfo('material-grupo', 'Grupo (exercício)', 'Blocos com o mesmo grupo formam um exercício — o enunciado, a dica, a resolução e a figura dele.')
    + `<input id="material-grupo" class="campo" type="text" data-key="_grupo" value="${esc(grupo)}" placeholder="ex.: exercicio-banquete">`
    + '</div>'
    // O grupo é uma UNIDADE: move e duplica inteiro, com os blocos na ordem em que estão.
    // Sem grupo os controles ficam à vista, desativados, com o motivo.
    + `<div class="campo material-grupo-acoes"${grupo ? '' : ' data-sem-grupo'}>`
    + (grupo
      ? `<div class="insp-nota"><b>${esc(grupo)}</b> · ${membros} bloco(s) neste exercício</div>`
      : '<div class="insp-nota">Defina um grupo acima para ativar as opções do exercício.</div>')
    + '<label class="campo-rotulo" for="material-grupo-tipo">Natureza do grupo</label>'
    + `<select id="material-grupo-tipo" class="campo" data-material-grupo="tipo"${off}>${TIPOS_GRUPO.filter((tipo) => tipo !== TIPO_GRUPO.DUPLA || config?.tipo === TIPO_GRUPO.DUPLA).map(opcaoTipo).join('')}</select>`
    + '<label class="campo-rotulo" for="material-grupo-papel">Papel dos blocos sem marcação própria</label>'
    + `<select id="material-grupo-papel" class="campo" data-material-grupo="papel"${off}>${opcaoPapel}</select>`
    + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-material-grupo="ocultoNaImpressao"${config?.ocultoNaImpressao ? ' checked' : ''}${off}>`
    + '<span>Ocultar o exercício da impressão</span>' + infoDe('O exercício continua no projeto e na lista; só não sai na folha nem na impressão.') + '</label>'
    + `<label class="rotulo-checkbox campo-opcao"><input type="checkbox" data-material-grupo="paginaPropria"${config?.paginaPropria ? ' checked' : ''}${off}>`
    + '<span>Começar em página nova</span></label>'
    + '<div class="material-grupo-botoes">'
    + `<button type="button" class="campo-botao" data-material-acao="grupo-up" title="Mover o exercício inteiro para cima"${off}>↑ Subir o exercício</button>`
    + `<button type="button" class="campo-botao" data-material-acao="grupo-down" title="Mover o exercício inteiro para baixo"${off}>↓ Descer o exercício</button>`
    + `<button type="button" class="campo-botao" data-material-acao="grupo-dup" title="Duplicar o exercício inteiro, com IDs novos"${off}>⧉ Duplicar o exercício</button>`
    + '</div></div></div></details>';
}
