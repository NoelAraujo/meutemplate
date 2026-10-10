// ============================================================================
// GERAÇÃO AUTOMÁTICA DAS SUBFIGURAS TIKZ.
//
// Uma célula de prancha com `tipo: 'tikz'`, código em `tikz` e `imagem` vazia
// (o agente escreve só o código) é compilada sozinha depois do desenho, com o
// mesmo motor e o mesmo rasterizador do botão do inspetor. A ordem é o que
// impede um estado pela metade: o PNG primeiro vai para o servidor e, com a
// pasta local, para `<pasta>/<id>/imagens/`; SÓ ENTÃO o documento passa a
// citá-lo. Qualquer falha antes disso deixa a célula como estava (sem imagem,
// com o código), e o motivo aparece na própria célula.
//
// A cada etapa assíncrona a célula é conferida de novo: se o código mudou, a
// imagem chegou por outro caminho ou a subfigura saiu, o resultado é
// descartado. Nada é sobrescrito: só se preenche `imagem` VAZIA.
// ============================================================================

import * as st from '../state.ts';
import { TIPO_BLOCO } from '../constants.ts';
import { noModoColaborativo } from '../cola/modo.ts';
import { registrarDiagnostico } from '../diagnostico.mts';
import { gravarImagemNaPastaDoProjeto, pastaLocalSemPermissao } from '../ui/persistencia.mts';
import { compilarTikzParaPng } from './editor.ts';
import { definirSituacaoTikz, esquecerSituacoesTikz, situacaoTikz } from './situacao.mts';

export interface DepsDoTikzAutomatico {
  guardarImagem(arquivo: File): Promise<string | null>;
  renderizar(): unknown;
  status(texto: string, classe: string, titulo?: string): void;
}

interface Pendente { blocoId: string; linhaId: string; codigo: string; }

/** As células TikZ com código e sem imagem, na ordem do documento. */
function pendentes(): Pendente[] {
  const saida: Pendente[] = [];
  for (const bloco of st.doc.blocks) {
    if (bloco.tipo !== TIPO_BLOCO.PRANCHA || !Array.isArray(bloco.dados.linhas)) continue;
    for (const linha of bloco.dados.linhas as Array<{ id?: string; figura?: Record<string, unknown> | null } | null>) {
      const f = linha?.figura;
      if (!linha?.id || !f || f.tipo !== 'tikz') continue;
      const codigo = String(f.tikz || '');
      if (codigo.trim() && !String(f.imagem || '').trim()) saida.push({ blocoId: bloco.id, linhaId: linha.id, codigo });
    }
  }
  return saida;
}

/** A célula ainda é a mesma candidata (mesmo código, sem imagem)? */
function aindaPendente(p: Pendente): boolean {
  const figura = st.linhasDaPrancha(p.blocoId)?.find((l) => l.id === p.linhaId)?.figura;
  return !!figura && figura.tipo === 'tikz' && String(figura.tikz || '') === p.codigo
    && !String(figura.imagem || '').trim();
}

export function criarTikzAutomatico(deps: DepsDoTikzAutomatico) {
  let rodando = false;
  let deNovo = false;

  async function gerar(p: Pendente): Promise<string | null> {
    const arquivo = await compilarTikzParaPng(p.codigo);
    if (!aindaPendente(p)) return null;
    const caminho = await deps.guardarImagem(arquivo);
    if (!caminho) throw new Error('O servidor não devolveu o caminho da imagem.');
    if (!aindaPendente(p)) return null;
    // A permissão pode ter sido revogada durante a compilação: a pasta é
    // gravada antes de o documento citar a imagem.
    await gravarImagemNaPastaDoProjeto(caminho, arquivo);
    if (!aindaPendente(p)) return null;
    if (!st.updateDados(p.blocoId, `linhas.${p.linhaId}.figura.imagem`, caminho)) {
      throw new Error('A subfigura não aceitou a imagem.');
    }
    return caminho;
  }

  /** Chamado depois de cada desenho; uma passada por vez, as outras se juntam a ela. */
  async function verificar(): Promise<void> {
    if (rodando) { deNovo = true; return; }
    rodando = true;
    try {
      do {
        deNovo = false;
        for (const p of pendentes()) {
          // Erro e "manual" esperam o código mudar (a situação é por código).
          const atual = situacaoTikz(p.blocoId, p.linhaId, p.codigo)?.fase;
          if (atual === 'erro' || atual === 'manual') continue;
          // Na sala, cada participante geraria a sua cópia ao mesmo tempo: o
          // botão do inspetor continua sendo o caminho ali.
          if (noModoColaborativo()) {
            if (definirSituacaoTikz(p.blocoId, p.linhaId, p.codigo, { fase: 'manual' })) deps.renderizar();
            continue;
          }
          if (pastaLocalSemPermissao()) {
            if (definirSituacaoTikz(p.blocoId, p.linhaId, p.codigo, { fase: 'permissao' })) deps.renderizar();
            continue;
          }
          definirSituacaoTikz(p.blocoId, p.linhaId, p.codigo, { fase: 'compilando' });
          deps.status('gerando desenho TikZ…', 'aviso');
          try {
            const caminho = await gerar(p);
            definirSituacaoTikz(p.blocoId, p.linhaId, p.codigo, null);
            if (caminho) {
              registrarDiagnostico('tikz', 'gerado-automaticamente', { bloco: p.blocoId, linha: p.linhaId });
              deps.status('ok', 'ok', `Desenho TikZ salvo em ${caminho}`);
            }
          } catch (erro) {
            const mensagem = (erro as Error | null)?.message || String(erro);
            definirSituacaoTikz(p.blocoId, p.linhaId, p.codigo, { fase: 'erro', mensagem });
            registrarDiagnostico('tikz', 'falha-automatica', { bloco: p.blocoId, linha: p.linhaId, mensagem: mensagem.slice(0, 240) });
            deps.status('erro no desenho TikZ', 'erro', mensagem);
          }
          // O desenho grava o documento (localStorage + projeto) e chama esta
          // função de novo; a chamada só marca `deNovo`.
          deps.renderizar();
        }
      } while (deNovo);
    } finally {
      rodando = false;
    }
  }

  // Projeto aberto ou permissão da pasta concedida: tenta de novo o que
  // esperava a pasta, e dá outra chance ao que falhou (o motor pode ter
  // falhado por rede).
  window.addEventListener('artbook:projeto-pronto-imagens', () => {
    const permissao = esquecerSituacoesTikz('permissao');
    const erro = esquecerSituacoesTikz('erro');
    if (permissao || erro) deps.renderizar();
    else void verificar();
  });

  return { verificar };
}
