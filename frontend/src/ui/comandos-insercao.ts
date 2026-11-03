import { blocks, paletaPorCategoria } from '../blocks/registry.ts';
import { TIPOS_CATALOGO } from '../blocks/catalogo.mts';
import { esquemaPosTextual } from '../perfis/pos-textuais.mts';
import { novaFiguraComposta } from '../blocks/figura-composta.mts';
import { catalogoInserirFoco, criarInserirFoco } from './foco-inserir.ts';

export interface ItemInsercao {
  id: string;
  grupo: string;
  rotulo: string;
  descricao: string;
  submenu?: boolean;
}
export interface OpcoesComandosInsercao {
  aoAdicionar(tipo: string, dados: Record<string, unknown>): void;
  aoPrepararCuda?: () => Promise<void>;
  guardarImagem?: (arquivo: File | Blob) => Promise<string | null>;
  aoInserirPretextuais?: () => void;
  aoAbrirNuvem?: () => void;
  aoAdicionarPosTextual?: (tipo: string) => void;
  aoInserirExercicio?: (tipo: 'proposto' | 'resolvido' | 'dupla') => void;
  pretextuaisAtivo?: () => boolean;
  perfilPretextual?: () => string | undefined;
  podeInserir?: () => boolean;
}
export interface ComandosInsercao {
  listar(): ItemInsercao[];
  executar(id: string, ancora: HTMLButtonElement): Promise<boolean>;
  permitido(): boolean;
  atualizar(): void;
  fechar(): void;
}
let comandosAtuais: ComandosInsercao | null = null;
export function obterComandosInsercao(): ComandosInsercao | null { return comandosAtuais; }

/** Catálogo e ações independentes da paleta DOM; ambos os pontos de entrada
 * compartilham defaults, flyouts, preparação CUDA e callbacks do app. */
export function configurarComandosInsercao(opcoes: OpcoesComandosInsercao): ComandosInsercao {
  const permitido = (): boolean => opcoes.podeInserir?.() ?? true;
  const adicionar = (tipo: string, dados: Record<string, unknown>): void => {
    if (permitido()) opcoes.aoAdicionar(tipo, dados);
  };
  const foco = criarInserirFoco({ aoAdicionar: adicionar, guardarImagem: opcoes.guardarImagem });
  function listar(): ItemInsercao[] {
    const perfil = opcoes.perfilPretextual?.() ?? 'artbook';
    const pretextuais = opcoes.pretextuaisAtivo?.() ?? false;
    const itens: ItemInsercao[] = catalogoInserirFoco.flatMap(grupo => grupo.items.map(item => ({
      id: item.id, grupo: grupo.cat, rotulo: item.label, descricao: item.desc,
      submenu: item.sub || item.id === 'linha-do-tempo',
    })));
    if (pretextuais && opcoes.aoInserirPretextuais) {
      itens.push({ id: 'pretextuais', grupo: 'Trabalho acadêmico', rotulo: 'Páginas pré-textuais', descricao: 'Capa, folhas iniciais, resumos, listas e sumário' });
      if (esquemaPosTextual(perfil)?.marcador && opcoes.aoAdicionarPosTextual) {
        itens.push({ id: 'apendice', grupo: 'Apêndices e anexos', rotulo: 'Novo apêndice', descricao: 'Material complementar de sua autoria' },
          { id: 'anexo', grupo: 'Apêndices e anexos', rotulo: 'Novo anexo', descricao: 'Material complementar de outras fontes' });
      }
    }
    if (opcoes.aoInserirExercicio) {
      for (const [tipo, rotulo, descricao] of [
        ['proposto', 'Exercício proposto', 'Título numerado, enunciado e caixa com gabarito'],
        ['resolvido', 'Exercício resolvido', 'Título numerado, enunciado e resolução'],
        ['dupla', 'Atividade em dupla', 'Título numerado, enunciado, caixa com gabarito e orientação'],
      ]) itens.push({ id: `exercicio-${tipo}`, grupo: 'Exercícios', rotulo, descricao });
    }
    if (opcoes.aoAbrirNuvem) itens.push({ id: 'cientifico', grupo: 'Recursos científicos', rotulo: 'Recurso científico', descricao: 'Estatística, figuras, química e objetos 3D', submenu: true });
    // Os níveis seguintes já estão no submenu de Seção; não duplicar no ribbon.
    const presentes = new Set([...itens.map(item => item.id), 'subsecao', 'subsubsecao', 'subsubsubsecao']);
    for (const grupo of paletaPorCategoria(perfil)) {
      for (const tipo of grupo.tipos) {
        if (presentes.has(tipo) || (pretextuais && tipo === 'nota-lateral')) continue;
        const def = blocks[tipo];
        if (!def) continue;
        const composta = tipo === 'prancha' && perfil !== 'artbook';
        itens.push({ id: tipo, grupo: grupo.nome,
          rotulo: composta ? 'Figura com subfiguras' : def.label ?? tipo,
          descricao: composta ? 'Imagens, equações, gráficos ou TikZ em partes' : TIPOS_CATALOGO.find(item => item.tipo === tipo)?.descricao ?? 'Inserir no trabalho' });
      }
    }
    return itens;
  }
  async function executar(id: string, ancora: HTMLButtonElement): Promise<boolean> {
    if (!permitido() || !listar().some(item => item.id === id)) return false;
    if (foco.acionar(id, ancora)) return true;
    foco.fechar();
    if (id === 'pretextuais') opcoes.aoInserirPretextuais?.();
    else if (id === 'apendice' || id === 'anexo') opcoes.aoAdicionarPosTextual?.(id);
    else if (id === 'cientifico') opcoes.aoAbrirNuvem?.();
    else if (id.startsWith('exercicio-')) opcoes.aoInserirExercicio?.(id.slice(10) as 'proposto' | 'resolvido' | 'dupla');
    else {
      if (id === 'diagrama-cuda') await opcoes.aoPrepararCuda?.();
      // A permissão e o perfil podem mudar enquanto o chunk opcional carrega.
      if (!permitido() || !listar().some(item => item.id === id)) return false;
      const def = blocks[id]; if (!def) return false;
      adicionar(id, id === 'prancha' && opcoes.perfilPretextual?.() !== 'artbook' ? novaFiguraComposta() : structuredClone(def.defaults ?? {}));
    }
    return true;
  }
  const comandos: ComandosInsercao = {
    listar, executar, permitido, fechar: () => foco.fechar(),
    atualizar() { document.dispatchEvent(new Event('meutemplate:insercao-atualizada')); },
  };
  comandosAtuais = comandos;
  comandos.atualizar();
  return comandos;
}
