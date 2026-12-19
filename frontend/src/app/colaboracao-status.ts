// filepath: web/src/app/colaboracao-status.ts
// ============================================================================
// COLABORAÇÃO — indicador de estado da sala.
// ============================================================================

import { noModoColaborativo } from '../cola/modo.ts';
import { $ } from './dom.ts';
import { estado } from './estado.ts';

export function atualizarStatusColaboracao() {
  const indicador = $('#status-colaboracao');
  if (!indicador) return;
  const sessao = estado.salaColaborativa?.sessao;
  const ativo = noModoColaborativo();
  indicador.hidden = !ativo;
  if (!ativo) return;

  const pares = sessao?.pares() ?? 0;
  const abas = sessao?.abasLocais() ?? 0;
  const copiaPronta = !!estado.salaColaborativa?.copiaLocalPronta;
  const projetoPronto = !!estado.salaColaborativa?.hidratada;
  let rotulo = 'conectando';
  let texto = 'conectando · carregando cópia local';
  const limite = estado.salaColaborativa?.limiteParticipantes;
  if (limite) {
    rotulo = 'erro';
    texto = `sala cheia · limite ${limite}`;
  } else if (sessao && copiaPronta && !projetoPronto) {
    rotulo = 'aguardando';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · aguardando projeto`;
  } else if (sessao && copiaPronta && projetoPronto) {
    rotulo = 'pronto';
    texto = `${pares} ${pares === 1 ? 'par' : 'pares'} · cópia local pronta`;
  }
  indicador.dataset.estado = rotulo;
  indicador.textContent = texto;
  indicador.title = [
    `Sala: ${sessao?.nome ?? 'conectando'}`,
    `Pares WebRTC: ${pares}`,
    `Abas deste navegador: ${abas}`,
    `Cópia local: ${copiaPronta ? 'carregada' : 'carregando'}`,
    `Projeto compartilhado: ${projetoPronto ? 'disponível' : 'aguardando um par'}`,
    ...(limite ? [`Limite de participantes: ${limite}`] : []),
  ].join(' · ');
}
