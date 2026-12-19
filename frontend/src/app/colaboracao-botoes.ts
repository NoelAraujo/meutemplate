// filepath: web/src/app/colaboracao-botoes.ts
// ============================================================================
// COLABORAÇÃO — botões e controles da folha que o modo da sala bloqueia.
// ============================================================================

import { noModoColaborativo } from '../cola/modo.ts';
import { diagnosticarInsercao } from './diagnostico.ts';
import { $, elEstilo, elInspetor, elLista, elListaRefs, elPaginas, elPaleta } from './dom.ts';
import { estado } from './estado.ts';
import { atualizarStatusColaboracao } from './colaboracao-status.ts';

/**
 * Botão de menu obrigatório, pelo ID.
 *
 * Usa `getElementById` (e não o `$` de `app/dom.ts`) para não herdar o
 * `!` silencioso do helper nem a armadilha de import circular; se o botão
 * sumir numa refatoração, o erro nomeia o ID aqui em vez de estourar longe.
 */
function botaoDoMenu(id: string): HTMLButtonElement {
  const botao = document.getElementById(id);
  if (!botao) throw new Error(`colaboracao: botão #${id} não encontrado no editor.`);
  return botao as HTMLButtonElement;
}

export function criarBotoesDaSala() {
  let controlesDaFolhaBloqueados = false;

  function atualizarBotoesSala() {
    const colaborar = $('#colaborar');
    const sair = $('#sair-colaboracao');
    const compartilharFigura = $('#adicionar-figura-colaborativa');
    if (!colaborar || !sair) return;
    const ativo = !!estado.salaColaborativa?.sessao;
    // O rótulo mora num <span> PRÓPRIO: escrever no botão apagaria o ícone que o
    // shell Svelte desenhou — era o defeito de "Criar sala de colaboração" virar
    // uma coluna de uma palavra por linha (ver svelte/src/menus/menus-da-barra.ts).
    const rotuloColaborar = colaborar.querySelector<HTMLElement>('.barra-menu-rotulo') ?? colaborar;
    rotuloColaborar.textContent = ativo ? 'Copiar convite' : 'Criar sala de colaboração';
    sair.hidden = !ativo;
    if (compartilharFigura) {
      compartilharFigura.hidden = !ativo;
      (compartilharFigura as HTMLButtonElement).disabled = !estado.salaColaborativa?.editavel
      || !estado.salaColaborativa?.canalFiguras || !!estado.salaColaborativa?.limiteParticipantes;
    }
    const bloqueado = noModoColaborativo();
    botaoDoMenu('projeto-chip').disabled = bloqueado;
    botaoDoMenu('salvar-menu').disabled = bloqueado;
    botaoDoMenu('literal').disabled = bloqueado;
    botaoDoMenu('exemplo').disabled = bloqueado;
    botaoDoMenu('exemplo-atividades').disabled = bloqueado;
    botaoDoMenu('limpar').disabled = bloqueado;
    const estruturalBloqueado = bloqueado && !estado.salaColaborativa?.editavel;
    if (elPaleta.inert !== estruturalBloqueado) {
      diagnosticarInsercao('bloqueio-paleta-alterado', { bloqueada: estruturalBloqueado });
    }
    elPaleta.inert = estruturalBloqueado;
    if (elEstilo) elEstilo.disabled = bloqueado && !estado.salaColaborativa?.editavel;
    elLista.inert = estruturalBloqueado;
    elListaRefs.inert = estruturalBloqueado;
    elInspetor.inert = estruturalBloqueado;
    // Só há o que mexer nos controles da folha enquanto estão (ou acabaram de
    // estar) bloqueados: o laço passava por todos eles a cada desenho, à toa. Um
    // controle novo guarda o `disabled` de origem na primeira vez que o bloqueio o alcança.
    if (estruturalBloqueado || controlesDaFolhaBloqueados) {
      elPaginas.querySelectorAll('button, input, select, textarea').forEach((el) => {
        if ((el as HTMLButtonElement).dataset.disabledRegra === undefined) (el as HTMLButtonElement).dataset.disabledRegra = String((el as HTMLButtonElement).disabled);
        (el as HTMLButtonElement).disabled = estruturalBloqueado || (el as HTMLButtonElement).dataset.disabledRegra === 'true';
      });
      controlesDaFolhaBloqueados = estruturalBloqueado;
    }
    atualizarStatusColaboracao();
  }

  return { atualizarBotoesSala };
}
