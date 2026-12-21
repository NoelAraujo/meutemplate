// filepath: web/src/ui/figura-gerador-painel.ts
// ============================================================================
// O MODAL "Biblioteca científica" — menu lateral com a lista, a prévia viva e
// a inserção no documento.
//
// Ele é a migração do mockup que rodou em `control/app/static/index.html`:
//
//   À esquerda  a lista dos 121 recursos, agrupada por temática, com busca —
//               fica sempre visível, como o menu lateral do site antigo;
//   À direita   o formulário da capacidade escolhida + a prévia do que vai
//               entrar, atualizada sozinha enquanto se digita.
//
// O que o mockup fazia e aqui NÃO se repete, de propósito:
//
//   - ele montava o bloco por conta própria (`renderizarBloco`, `T`/`d` à mão).
//     Aqui quem monta é o `POST /api/cloud/v1/apresentar` do plano de controle,
//     que JÁ devolve um bloco no formato do projeto. Duas montagens divergem —
//     e a do serviço é a que conhece cada capacidade.
//   - ele carregava Three.js e 3Dmol de CDN. Aqui o Three.js vai no bundle como
//     dependência npm e chega por `import()` dinâmico só quando uma capacidade
//     `3d.*` abre (`figura-gerador-cena-webgl.ts`) — sem CDN, o modo offline
//     continua de pé, e quem não tem WebGL cai no palco de `<canvas>` 2D
//     (`figura-gerador-cena.ts`), que também serve de retrato garantido.
//
// A divisão da casa continua: a leitura dos widgets está em
// `figura-gerador-campos.ts`, a projeção em `figura-gerador-cena.mts`, e o que
// decide o que é o quê (bloco, erro, proveniência) em `figura-gerador.mts`.
// ============================================================================

import { CREDITO_PADRAO, TIPO_BLOCO } from '../constants.ts';
import {
  blocoDaApresentacao,
  classificarResposta,
  corpoDaRequisicao,
  filtrarCatalogo,
  precisaDeImagem,
  mensagemDeErro,
  urlDaCapacidade,
  validarValores,
  PREFIXO_NUVEM,
  type Apresentacao,
  type CampoCapacidade,
  type ItemCapacidade,
} from './figura-gerador.mts';
import {
  montarControle,
  objetosDaLinha,
  type ControleDeCampo,
} from './figura-gerador-campos.ts';
import { criarVisualizador3D, type Visualizador3D } from './figura-gerador-cena.ts';
import type { Cena } from './figura-gerador-cena.mts';
import { indiceInsercao, type EstadoDaMidia } from './midia.ts';
import { esc } from '../esc.ts';

export interface OpcoesDoGerador {
  /** Estado do documento — o mesmo contrato que `inicializarMidia` recebe. */
  st: EstadoDaMidia & {
    selecao?: string | null;
    doc: { blocks: Array<{ id: string }> };
  };
  renderizar: (opcoes?: { inspetor?: boolean }) => void;
  /** Sobe o PNG para o armazém do projeto e devolve `imagens/<hash>.png`. */
  guardarImagem: (arquivo: File | Blob) => Promise<string | null | undefined>;
  rolarAteBloco?: (el: Element, comportamento?: ScrollBehavior) => void;
  avisoRapido?: (texto: string, duracao?: number) => void;
  /** Onde pendurar o botão de abrir. Padrão: `header.barra`. */
  ancora?: Element | null;
  /** Insere o bloco nativo Diagrama CUDA (carrega o chunk sob demanda). */
  aoInserirCuda?: () => Promise<void>;
}

const ID_CUDA_LOCAL = 'local.diagrama-cuda';
const ITEM_CUDA_LOCAL: ItemCapacidade = {
  id: ID_CUDA_LOCAL,
  area: 'Computação e GPU',
  titulo: 'Diagrama CUDA (grid, blocos e threads)',
  campos: [],
};

/** O que a última consulta ao serviço produziu, pronto para inserir. */
interface Consulta {
  apresentacao: Apresentacao | null;
  /** O PNG/JPEG que a capacidade devolveu, quando devolveu imagem. */
  imagem: Blob | null;
  /** A geometria, quando a capacidade é `3d.*`. */
  cena: Cena | null;
  /** O corpo exato que foi enviado — é o que vira `nuvem.entradas`. */
  corpo: Record<string, unknown>;
  /** Capacidade + entradas: mudou isto, a consulta anterior não serve mais. */
  assinatura: string;
}

/** Número no padrão brasileiro, para a tabela de apoio. */
function numeroBr(valor: unknown): string {
  if (typeof valor === 'number' && Number.isFinite(valor)) {
    return Number.isInteger(valor) ? String(valor) : valor.toFixed(4).replace(/0+$/, '').replace(/\.$/, '').replace('.', ',');
  }
  if (valor === null || valor === undefined) return '—';
  if (typeof valor === 'boolean') return valor ? 'sim' : 'não';
  return String(valor);
}

/**
 * Rasteriza o SVG que o serviço devolveu.
 *
 * Existe porque `POST /api/imagens` aceita SÓ PNG/JPEG e responde 415 para SVG:
 * sem este passo as ilustrações de biologia (que são SVG) não entram no
 * documento nem no PDF. O serviço manda SVG autocontido (sem recurso externo),
 * então desenhar num `<canvas>` e exportar PNG é suficiente — e não depende da
 * rede, ao contrário de buscar as fontes de um TikZ na internet.
 */
async function rasterizarSvg(svg: string): Promise<Blob> {
  // As ilustrações de anatomia vêm de exports do Adobe Illustrator, que embute
  // `<foreignObject>` com metadados de edição (`<switch><foreignObject…>`).
  // Num `<img>` o elemento é ignorado, mas a PRESENÇA dele contamina o canvas:
  // o `toBlob` estoura com "Tainted canvases may not be exported" e a figura
  // nunca aparecia no modal (o Firefox nem desenha). Remove-se antes de ler.
  const limpo = svg
    .replace(/<foreignObject\b[^>]*\/>/gi, '')
    .replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject>/gi, '');
  const url = URL.createObjectURL(new Blob([limpo], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const imagem = new Image();
    const carregada = new Promise<void>((resolve, reject) => {
      imagem.onload = () => resolve();
      imagem.onerror = () => reject(new Error('O desenho vetorial não pôde ser lido.'));
    });
    imagem.src = url;
    await carregada;
    // SVG sem `width`/`height` chega com naturalWidth 0; o `viewBox` é o plano B
    // e preserva a proporção — um 800×600 fixo achataria o desenho.
    const caixa = /viewBox\s*=\s*["']\s*[\d.eE+-]+[ ,]+[\d.eE+-]+[ ,]+([\d.eE+-]+)[ ,]+([\d.eE+-]+)/.exec(limpo);
    const largura = imagem.naturalWidth || (caixa ? Number(caixa[1]) : 0) || 800;
    const altura = imagem.naturalHeight || (caixa ? Number(caixa[2]) : 0) || 600;
    const escala = Math.min(2, 4096 / Math.max(largura, altura));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(largura * escala));
    canvas.height = Math.max(1, Math.round(altura * escala));
    const contexto = canvas.getContext('2d');
    if (!contexto) throw new Error('Sem contexto 2D para rasterizar a figura.');
    // Fundo branco: a figura entra numa folha branca e o PDF não lida bem com
    // transparência em traço fino.
    contexto.fillStyle = '#ffffff';
    contexto.fillRect(0, 0, canvas.width, canvas.height);
    contexto.drawImage(imagem, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('Falha ao gerar o PNG.'))),
        'image/png',
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * A tabela de apoio de um resultado que não virou imagem.
 *
 * Existe para o caso em que o serviço promete figura e não manda imagem
 * (`bio.estrutura_pdb` é o exemplo: ele devolve os metadados da estrutura, e a
 * ilustração ficaria por conta de um visualizador de PDB que o editor não tem).
 * Em vez de inserir uma figura apontando para um arquivo que não existe, o
 * painel insere os DADOS — que é o que ele de fato recebeu.
 */
function tabelaDoResultado(resultado: unknown): { linhas: string[][] } | null {
  const alvo = resultado;
  if (Array.isArray(alvo)) return null;
  if (!alvo || typeof alvo !== 'object') return null;
  const registro = alvo as Record<string, unknown>;
  const linhas: string[][] = [['Campo', 'Valor']];
  for (const [chave, valor] of Object.entries(registro)) {
    // Um campo aninhado (lista de objetos) não cabe numa célula: vai resumido.
    if (valor && typeof valor === 'object') {
      linhas.push([chave.replace(/_/g, ' '), Array.isArray(valor) ? `${valor.length} item(ns)` : '(composto)']);
      continue;
    }
    linhas.push([chave.replace(/_/g, ' '), numeroBr(valor)]);
  }
  return linhas.length > 1 ? { linhas } : null;
}

/** A API de URL de objeto que a prévia usa; nos testes entra uma falsa. */
export interface ApiDeUrlDeObjeto {
  createObjectURL(blob: Blob): string;
  revokeObjectURL(url: string): void;
}

/**
 * Ciclo de vida da URL de objeto da prévia de imagem.
 *
 * Cada prévia nova tem de revogar a anterior: sem isso o Blob URL fica vivo
 * até a página ser descarregada. `definir` já revoga o que existia, e
 * `revogar` é para limpar, voltar ao início ou fechar o diálogo.
 */
export function criarUrlDaPrevia(api: ApiDeUrlDeObjeto = URL): {
  definir(blob: Blob): string;
  revogar(): void;
} {
  let atual: string | null = null;
  return {
    definir(blob) {
      if (atual) api.revokeObjectURL(atual);
      atual = api.createObjectURL(blob);
      return atual;
    },
    revogar() {
      if (atual) api.revokeObjectURL(atual);
      atual = null;
    },
  };
}

export function criarGeradorDeFiguras({
  st,
  renderizar,
  guardarImagem,
  rolarAteBloco,
  avisoRapido,
  ancora,
  aoInserirCuda,
}: OpcoesDoGerador): { abrir: () => void } {
  // Elemento por `querySelector` direto, sem o helper `$` de `app/dom.ts`: este
  // módulo é carregado durante o boot e cai em ciclo de import — o `$` chegaria
  // `undefined` e o erro apareceria longe daqui (armadilha documentada).
  let abrirDialogo: (() => void) | null = null;

  const alvo = (ancora as Element | null) ?? document.querySelector('header.barra');
  if (!alvo) {
    console.warn('figura-gerador: não achei a barra para pendurar o botão.');
    return { abrir: () => abrirDialogo?.() };
  }

  // A aparência mora em `css/ui.css` (`.barra-acao`), e NÃO em estilo inline:
  // inline vence media query, e a barra muda de layout em ≤860px — lá o botão
  // precisa entrar na grade junto dos menus e trocar o rótulo pelo curto.
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.dataset.geradorFiguras = '1';
  botao.className = 'barra-acao';
  botao.title = 'Figura, tabela, texto ou objeto 3D gerado no servidor';
  botao.innerHTML = '<span class="barra-acao-longo">Recursos científicos</span>'
    + '<span class="barra-acao-curto">Recursos</span>';
  alvo.appendChild(botao);

  let dialogo: HTMLDialogElement | null = null;
  let catalogo: ItemCapacidade[] | null = null;
  let escolhido: ItemCapacidade | null = null;
  let consulta: Consulta | null = null;
  let controles: Array<{ nome: string; controle: ControleDeCampo; campo: CampoCapacidade }> = [];
  let visualizador: Visualizador3D | null = null;
  const previaUrl = criarUrlDaPrevia();
  let rotacaoControle: (ControleDeCampo & { definir?: (r: readonly number[]) => void }) | null = null;
  let timer: number | null = null;
  let sequencia = 0;

  const el = <T extends HTMLElement>(seletor: string): T => {
    const achado = dialogo?.querySelector<T>(seletor);
    if (!achado) throw new Error(`figura-gerador: elemento ausente no painel: ${seletor}`);
    return achado;
  };

  /**
   * Roda uma troca de conteúdo ANIMANDO a altura do diálogo.
   *
   * O diálogo é ancorado no alto (ver o `<style>`), então crescer já não o
   * recentraliza; o que faltava era a transição. Medimos a altura antes e depois
   * e deixamos o Web Animations interpolar. Nada de `height` presa no `style`: o
   * `fill` padrão é `none`, então o `auto` volta sozinho no fim e o conteúdo
   * nunca fica cortado. Com `prefers-reduced-motion` a troca é instantânea.
   */
  function comAlturaAnimada(mudanca: () => void): void {
    const d = dialogo;
    const semMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!d || !d.open || semMovimento) { mudanca(); return; }
    const antes = d.getBoundingClientRect().height;
    mudanca();
    const depois = d.getBoundingClientRect().height;
    // Medir força o layout, mas não pinta: a animação entra no mesmo quadro.
    if (Math.abs(depois - antes) < 1) return;
    d.animate([{ height: `${antes}px` }, { height: `${depois}px` }],
      { duration: 220, easing: 'ease' });
  }

  // -------------------------------------------------------------------------
  // O diálogo
  // -------------------------------------------------------------------------

  function montarDialogo(): HTMLDialogElement {
    const d = document.createElement('dialog');
    d.dataset.geradorFiguras = '1';
    d.className = 'nuvem-dialogo modal-projetos';
    d.style.cssText = 'width:min(1180px,96vw);height:min(740px,calc(100dvh - 32px));overflow:hidden;padding:0;border-radius:12px';
    d.innerHTML = `
      <style>
        @layer componentes {
        /* O display fica AQUI e nunca inline: estilo inline ganha de qualquer
           seletor, então um \`display:none\` no atributo \`style\` venceria o
           \`.nuvem-dialogo[open]\` e o diálogo abriria invisível — com \`open\`
           verdadeiro, o conteúdo montado e nada na tela. */
        .nuvem-dialogo{display:none;flex-direction:row;background:var(--ui-painel);color:var(--ui-texto);
          border:1px solid var(--ui-linha);box-shadow:0 18px 60px rgba(0,0,0,.35)}
        .nuvem-dialogo::backdrop{background:rgba(20,22,30,.45)}
        /* Qualquer \`display\` declarado aqui dentro ganha do \`hidden\` do UA
           stylesheet — foi assim que o detalhe (display:grid) vazava na lista.
           A regra genérica restaura a semântica do atributo. */
                /* O topo é FIXO, não centralizado: \`dialog:modal\` traz \`margin:auto\`, e
           com ele cada troca de conteúdo (lista ⇄ capacidade) mudava a altura e
           o navegador RECENTRALIZAVA — o modal pulava na tela. Com 4vh de topo e
           \`margin-bottom:auto\` ele fica parado e só cresce para baixo; a troca é
           animada por \`comAlturaAnimada\`. */
        .nuvem-dialogo[open]{display:flex;margin:auto}
        .nuvem-principal{flex:1 1 auto;min-width:0;min-height:0;display:flex;flex-direction:column}
        .nuvem-topo{display:flex;align-items:center;gap:8px;padding:16px 20px 10px}
        .nuvem-topo-texto{flex:1;min-width:0}
        .nuvem-topo h3{margin:0;font-size:18px;font-weight:700}
        .nuvem-topo .contagem{margin:1px 0 0;font-size:12px;color:var(--projetos-suave,var(--ui-suave))}
        .nuvem-fechar{border:0;background:transparent;font:inherit;font-size:14px;cursor:pointer;width:30px;height:30px;
          color:var(--ui-suave);border-radius:var(--ui-raio)}
        .nuvem-fechar:hover{background:color-mix(in srgb,var(--ui-texto) 7%,transparent)}
        /* Navegação em MENU LATERAL (o desenho do site antigo): a lista fica
           sempre à esquerda e o recurso escolhido abre à direita — sem etapas.
           O corpo é uma faixa horizontal; o menu é uma coluna rolável fixa. */
        .nuvem-lado{flex:1;display:flex;min-height:0}
        .nuvem-menu{flex:0 0 236px;width:236px;display:flex;flex-direction:column;min-height:0;
          border-right:1px solid var(--ui-linha);background:var(--ui-painel-2)}
        .nuvem-menu h2{margin:0;padding:16px 18px 10px;font-size:inherit}
        .nuvem-busca{padding:0 10px 8px}
        .nuvem-resumo{margin:6px 8px 0;font-size:11.5px;color:var(--projetos-suave,var(--ui-suave));font-variant-numeric:tabular-nums}
        .nuvem-busca input{width:100%;box-sizing:border-box;height:30px;padding:0 9px;border-radius:var(--ui-raio);
          border:1px solid var(--ui-linha-forte);background:var(--ui-painel);color:var(--ui-texto);font:inherit;font-size:13px}
        .nuvem-corpo{flex:1;overflow:auto;padding:0 10px 14px}
        .cat-grupo{margin-top:10px}
        .cat-cabecalho{display:flex;justify-content:space-between;font-size:12px;font-weight:600;
          color:var(--projetos-suave,var(--ui-suave));padding:0 8px 4px}
        .cat-cabecalho .qtd{font-weight:400;font-variant-numeric:tabular-nums}
        .cat-itens{display:flex;flex-direction:column;gap:2px}
        .cat-item{display:flex;align-items:center;text-align:left;height:32px;padding:0 8px;
          border:0;border-radius:var(--ui-raio);background:none;color:var(--ui-texto);cursor:pointer;font:inherit}
        .cat-item:hover{background:color-mix(in srgb,var(--ui-texto) 7%,transparent)}
        .cat-item.ativo{background:var(--ui-acento-fraco);color:var(--projetos-acento,var(--ui-acento))}
        .cat-item .titulo{font-weight:500;font-size:13px}
        .cat-item.ativo .titulo{font-weight:700}
        .nuvem-detalhe{flex:1;display:grid;grid-template-columns:minmax(280px,1fr) minmax(300px,1.05fr);
          gap:24px;min-width:0;min-height:0;padding:8px 20px 20px;overflow:auto;align-items:start}
        .nuvem-dialogo[data-estado="inicial"] .nuvem-detalhe{grid-template-columns:1fr;align-content:center}
        .nuvem-dialogo[data-estado="inicial"] .nuvem-previa,.nuvem-dialogo[data-estado="inicial"] .nuvem-acoes{display:none}
        .nuvem-dialogo[data-estado="inicial"] .vazio{text-align:center;font-size:14px}
        /* Tela estreita: o menu sobe como faixa rolável e o detalhe empilha. */
        @media (max-width:780px){
          .nuvem-lado{flex-direction:column}
          .nuvem-menu{flex:0 0 auto;width:100%;max-height:32vh;border-right:0;
            border-bottom:1px solid var(--ui-linha)}
          .nuvem-detalhe{grid-template-columns:1fr}
        }
        .nuvem-campos .campo{display:flex;flex-direction:column;gap:3px;margin-bottom:10px}
        .nuvem-campos .campo>label{font-size:12px;font-weight:600;text-transform:none;letter-spacing:normal}
        .nuvem-campos input:not([type="checkbox"]),.nuvem-campos select,.nuvem-campos textarea{font:inherit;padding:5px 7px;
          border-radius:7px;border:1px solid var(--ui-linha-forte);background:var(--ui-painel);color:var(--ui-texto);max-width:100%}
        .nuvem-campos .campo small{font-size:11px;opacity:.65}
        .nuvem-campos .campo-erro input:not([type="checkbox"]),.nuvem-campos .campo-erro textarea,.nuvem-campos .campo-erro select{border-color:#b3261e}
        .nuvem-campos small.erro{color:#b3261e;font-size:11px;display:block;text-transform:none;letter-spacing:normal;font-weight:400}
        .grade-editor table{border-collapse:collapse;width:100%}
        .grade-editor th,.grade-editor td{border:1px solid #e2e8f0;padding:2px 4px;font-size:12px}
        .grade-editor th{background:#f1f5f9;font-size:11px;text-align:left;white-space:nowrap}
        .grade-editor input{width:100%;box-sizing:border-box;border:0;padding:3px 4px;font:inherit;font-size:12px;background:transparent}
        .grade-editor .cab-flex{display:flex;align-items:center;justify-content:space-between;gap:5px}
        .grade-editor .acao-celula{text-align:center;width:1%;padding:1px 2px}
        /* O × de remover é QUIETO até ser preciso: cinza apagado de repouso,
           vermelho da cor de erro no hover — secundário não compete com a
           célula que ele apaga. */
        .acao-remover{width:18px;height:18px;padding:0;display:inline-flex;align-items:center;
          justify-content:center;border:0;border-radius:5px;background:transparent;
          color:#94a3b8;font:inherit;font-size:14px;line-height:1;cursor:pointer}
        .acao-remover:hover{background:#fee2e2;color:#b3261e}
        /* Adicionar pede para ser visto sem gritar: borda tracejada é o sinal de
           "tem espaço para mais" — o acento do editor só acende no hover. */
        .grade-acoes{display:flex;gap:6px;margin-top:6px}
        .grade-acoes button{font:inherit;font-size:11.5px;padding:4px 10px;border:1px dashed #cbd5e1;
          border-radius:7px;background:transparent;color:#475569;cursor:pointer}
        .grade-acoes button:hover{border-color:var(--ui-acento,#a9761a);
          color:var(--ui-acento,#a9761a);background:var(--ui-acento-fraco,#f6eeda)}
        .chips{display:flex;flex-wrap:wrap;gap:4px;border:1px solid #cbd5e1;border-radius:7px;padding:4px;align-items:center}
        .chips input{border:0;flex:1;min-width:110px;background:transparent}
        .chip{display:inline-flex;align-items:center;gap:3px;background:#eef2f7;border-radius:999px;padding:1px 4px 1px 8px;font-size:12px}
        .chip button{border:0;background:transparent;cursor:pointer;font:inherit;padding:0 3px}
        .rotacao .eixo{display:grid;grid-template-columns:96px 1fr 46px;gap:6px;align-items:center;font-size:12px}
        .rotacao output{font-variant-numeric:tabular-nums;text-align:right}
        .checklist{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px;font-size:12.5px}
        .checklist label{display:flex;flex-direction:row-reverse;align-items:center;justify-content:space-between;
          gap:10px;min-height:32px;padding:0 2px;border-bottom:1px solid var(--ui-linha);
          text-transform:none;letter-spacing:normal;font-weight:400;font-size:12.5px;cursor:pointer}
        .checklist label:hover{background:color-mix(in srgb,var(--ui-texto) 5%,transparent)}
        .checklist-unica{grid-template-columns:1fr}
        @media (max-width:1000px){.checklist{grid-template-columns:1fr}}
        .intervalo,.cor-campo{display:flex;gap:8px;align-items:center;font-size:12px}
        .lista-numerica textarea{width:100%;box-sizing:border-box;font-family:ui-monospace,monospace;font-size:12px}
        .resumo-lista{font-size:11px;opacity:.7}
        .nuvem-previa{display:flex;flex-direction:column;gap:8px;min-width:0;position:sticky;top:0}
        .nuvem-abas{display:inline-flex;align-self:flex-start;gap:2px;padding:2px;border-radius:var(--ui-raio);
          background:var(--ui-painel-2);border:1px solid var(--ui-linha)}
        .nuvem-abas button{border:0;background:transparent;color:var(--projetos-suave,var(--ui-suave));
          border-radius:calc(var(--ui-raio) - 2px);height:26px;padding:0 12px;font:inherit;font-size:12px;cursor:pointer}
        .nuvem-abas button.ativa{background:var(--ui-painel);color:var(--ui-texto);font-weight:600;
          box-shadow:0 0 0 1px var(--ui-linha)}
        /* A prévia imita a folha do documento: cartão claro, sombra baixa e a
           imagem contida — sem ela um PNG 900px de lado estourava a coluna. */
        .nuvem-papel{border:1px solid #e2e8f0;border-radius:10px;padding:14px;background:#fcfcfa;
          min-height:150px;max-height:62vh;overflow:auto;box-shadow:0 1px 4px rgba(15,23,42,.06)}
        .nuvem-papel table{border-collapse:collapse;width:100%;font-size:12.5px}
        .nuvem-papel th,.nuvem-papel td{border-bottom:1px solid #eef2f7;padding:3px 6px;text-align:left}
        .nuvem-papel img{display:block;margin:0 auto;max-width:100%;max-height:44vh;object-fit:contain;
          border:1px solid #eef2f7;border-radius:6px;background:#fff}
        .nuvem-papel canvas{max-width:100%;height:auto}
        .nuvem-legenda{font-size:11.5px;opacity:.75;margin-top:8px;border-top:1px dashed #e2e8f0;padding-top:6px}
        .nuvem-pre-block{font-size:11px;background:#f6f8fa;border-radius:8px;padding:8px;max-height:34vh;
          overflow:auto;white-space:pre-wrap;margin:0}
        .nuvem-acoes{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;justify-content:space-between;margin-top:16px}
        .nuvem-formato{display:flex;flex-direction:column;gap:4px}
        .nuvem-formato span{font-size:12px;font-weight:600}
        .nuvem-formato select{height:32px;font:inherit;font-size:13px;padding:0 8px;border-radius:var(--ui-raio);
          border:1px solid var(--ui-linha-forte);background:var(--ui-painel);color:var(--ui-texto)}
        .nuvem-acoes>button{height:32px;font:inherit;font-size:13px;padding:0 14px;border-radius:var(--ui-raio);cursor:pointer}
        .nuvem-acoes>button:disabled{opacity:.5;cursor:default}
        .nuvem-acoes .aviso{font-size:12px;opacity:.75}
        .nuvem-erro{color:#b3261e;font-size:12px;white-space:pre-line}
        .nuvem-erro:not(:empty){margin-top:10px;padding:8px 10px;background:#fef2f2;
          border:1px solid #fecaca;border-radius:8px}
        .vazio{opacity:.6;font-size:13px}
        .nuvem-papel .vazio{padding:28px 8px;text-align:center}
        }
      </style>
      <div class="nuvem-lado">
        <aside class="nuvem-menu">
          <h2>Recursos científicos</h2>
          <div class="nuvem-busca" data-busca-caixa>
            <input type="search" data-busca autocomplete="off" aria-label="Filtrar recursos"
              placeholder="Filtrar recursos…" title="Ex.: amostra, viga, pH, 3d">
            <p class="nuvem-resumo" data-resumo role="status" aria-live="polite"></p>
          </div>
          <div class="nuvem-corpo" data-corpo></div>
        </aside>
        <div class="nuvem-principal">
        <div class="nuvem-topo">
          <div class="nuvem-topo-texto">
            <h3 data-titulo>Biblioteca científica</h3>
            <p class="contagem" data-contagem></p>
          </div>
          <button class="nuvem-fechar" type="button" data-fechar title="Fechar (Esc)" aria-label="Fechar">&#10005;</button>
        </div>
        <div class="nuvem-detalhe" data-detalhe>
          <div>
            <div class="nuvem-campos" data-campos>
              <div class="vazio">Escolha um recurso na lista à esquerda.</div>
            </div>
            <div class="nuvem-acoes">
              <label class="nuvem-formato"><span>Formato da saída</span>
                <select data-formato>
                  <option value="tabela">Tabela</option>
                  <option value="texto">Texto corrido</option>
                  <option value="automatico">Automático (o que couber)</option>
                </select>
              </label>
              <button type="button" class="principal" data-inserir disabled>Inserir no documento</button>
            </div>
            <div class="nuvem-erro" data-erros></div>
          </div>
          <div class="nuvem-previa">
            <div class="nuvem-abas">
              <button type="button" data-aba="documento" class="ativa">Documento</button>
              <button type="button" data-aba="bloco">NDJSON</button>
            </div>
            <div class="nuvem-papel" data-previa-documento><div class="vazio">Escolha um recurso na lista à esquerda.</div></div>
            <pre class="nuvem-pre-block" data-previa-bloco hidden></pre>
            <div class="aviso" data-previa-estado style="font-size:12px;opacity:.75"></div>
          </div>
        </div>
        </div>
      </div>`;

    d.querySelector('[data-fechar]')?.addEventListener('click', () => d.close());
    d.querySelector('[data-busca]')?.addEventListener('input', (e) => {
      // Filtrar também muda a altura quando o resultado encurta: a animação
      // evita o "salto" da borda de baixo (o topo já é fixo).
      comAlturaAnimada(() => desenharLista((e.target as HTMLInputElement).value));
    });
    d.querySelector('[data-formato]')?.addEventListener('change', () => agendar(120));
    d.querySelector('[data-inserir]')?.addEventListener('click', () => { void inserir(); });
    for (const aba of d.querySelectorAll<HTMLButtonElement>('[data-aba]')) {
      aba.addEventListener('click', () => {
        const documento = aba.dataset.aba === 'documento';
        for (const outra of d.querySelectorAll<HTMLButtonElement>('[data-aba]')) {
          outra.classList.toggle('ativa', outra === aba);
        }
        el<HTMLElement>('[data-previa-documento]').hidden = !documento;
        el<HTMLElement>('[data-previa-bloco]').hidden = documento;
      });
    }
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('keydown', (e) => { if (e.key === 'Escape') d.close(); });
    d.addEventListener('close', () => {
      sequencia++;
      cancelarAgendamento();
      previaUrl.revogar();
      destruirVisualizador();
      consulta = null;
    });
    return d;
  }

  function destruirVisualizador(manterRotacao = false): void {
    // O palco WebGL segura contexto e geometria na GPU: fechar sem destruir é o
    // vazamento que derrubava o mockup depois de algumas trocas de recurso.
    if (visualizador) {
      visualizador.destruir();
      visualizador = null;
    }
    if (!manterRotacao) rotacaoControle = null;
  }

  /** Tira da tela o que a prévia anterior desenhou. */
  function limparPrevia(): void {
    previaUrl.revogar();
    // O controle de rotação é do FORMULÁRIO e continua valendo na próxima
    // prévia do mesmo recurso; só fechar/trocar de recurso o esquece.
    destruirVisualizador(true);
  }

  // -------------------------------------------------------------------------
  // O menu lateral — a lista de recursos
  // -------------------------------------------------------------------------

  function desenharLista(busca = ''): void {
    const corpo = el<HTMLElement>('[data-corpo]');
    const contagem = el<HTMLElement>('[data-resumo]');
    const itens = filtrarCatalogo(catalogo, busca);
    if (catalogo === null) {
      corpo.innerHTML = '<div class="vazio" style="padding:20px">O catálogo ainda não foi carregado.</div>';
      contagem.textContent = '';
      return;
    }
    if (!catalogo.length) {
      corpo.innerHTML = '<div class="vazio" style="padding:20px">O serviço não devolveu nenhum recurso.</div>';
      contagem.textContent = '0 recursos';
      return;
    }
    if (!itens.length) {
      corpo.innerHTML = '<div class="vazio" style="padding:20px">Nenhum recurso corresponde ao filtro.</div>';
      contagem.textContent = `Nenhum de ${catalogo.length}`;
      return;
    }

    // Agrupa por temática: 121 recursos numa lista corrida não se navega.
    const grupos = new Map<string, ItemCapacidade[]>();
    for (const item of itens) {
      const area = String(item.area || 'Outros');
      if (!grupos.has(area)) grupos.set(area, []);
      grupos.get(area)!.push(item);
    }
    const areas = [...grupos.keys()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    contagem.textContent = busca.trim()
      ? `${itens.length} de ${catalogo.length} recursos`
      : `${catalogo.length} recursos · ${areas.length} ${areas.length === 1 ? 'área' : 'áreas'}`;

    corpo.innerHTML = areas.map((area) => {
      const lista = grupos.get(area)!
        .slice()
        .sort((a, b) => String(a.titulo || a.id).localeCompare(String(b.titulo || b.id), 'pt-BR'));
      return `<div class="cat-grupo"><div class="cat-cabecalho">${esc(area)}<span class="qtd">${lista.length}</span></div>`
        + '<div class="cat-itens">'
        + lista.map((item) => `<button type="button" class="cat-item`
          + `${escolhido && escolhido.id === item.id ? ' ativo' : ''}" data-item="${esc(item.id)}" title="${esc(item.id)}">`
          + `<span class="titulo">${esc(item.titulo || item.id)}</span></button>`).join('')
        + '</div></div>';
    }).join('');

    for (const b of corpo.querySelectorAll<HTMLButtonElement>('[data-item]')) {
      b.addEventListener('click', () => {
        const item = (catalogo || []).find((i) => i.id === b.dataset.item) || null;
        if (item) abrirDetalhe(item);
      });
    }
  }

  /**
   * O estado de "nada escolhido": o menu continua à esquerda e o detalhe volta
   * ao texto de espera. É o ponto de partida do diálogo e para onde o fechar
   * deixa tudo pronto para a próxima abertura.
   */
  function mostrarInicial(): void {
    sequencia++;
    escolhido = null;
    consulta = null;
    destruirVisualizador();
    previaUrl.revogar();
    dialogo!.dataset.estado = 'inicial';
    el<HTMLElement>('[data-titulo]').textContent = 'Escolha um recurso';
    el<HTMLElement>('[data-contagem]').textContent = 'Figuras, tabelas, textos e objetos 3D gerados no servidor.';
    el<HTMLElement>('[data-erros]').textContent = '';
    el<HTMLElement>('[data-previa-bloco]').textContent = '';
    el<HTMLElement>('[data-previa-estado]').textContent = '';
    el<HTMLElement>('[data-previa-documento]').innerHTML =
      '<div class="vazio">Escolha um recurso na lista à esquerda.</div>';
    el<HTMLElement>('[data-campos]').innerHTML =
      '<div class="vazio">Escolha um recurso na lista para configurar e ver a prévia.</div>';
    el<HTMLButtonElement>('[data-inserir]').disabled = true;
    desenharLista(el<HTMLInputElement>('[data-busca]').value);
  }

  // -------------------------------------------------------------------------
  // O detalhe — formulário e prévia à direita do menu
  // -------------------------------------------------------------------------

  function abrirDetalhe(item: ItemCapacidade): void {
    comAlturaAnimada(() => {
      sequencia++;
      escolhido = item;
      consulta = null;
      previaUrl.revogar();
      destruirVisualizador();
      if (dialogo) dialogo.dataset.estado = 'escolhido';
      // A marcação do item no menu é o "fio" que diz onde a navegação está.
      for (const b of dialogo?.querySelectorAll<HTMLElement>('.cat-item') ?? []) {
        b.classList.toggle('ativo', b.dataset.item === item.id);
      }
      const formato = el<HTMLElement>('.nuvem-formato');
      const ehCudaLocal = item.id === ID_CUDA_LOCAL;
      formato.hidden = ehCudaLocal;
      el<HTMLElement>('[data-titulo]').textContent = String(item.titulo || item.id);
      el<HTMLElement>('[data-contagem]').textContent = ehCudaLocal
        ? 'Computação e GPU · recurso nativo (funciona offline)'
        : `${item.area ? `${item.area} · ` : ''}${item.id}`;
      el<HTMLElement>('[data-erros]').textContent = '';
      el<HTMLElement>('[data-previa-estado]').textContent = '';
      if (ehCudaLocal) {
        controles = [];
        el<HTMLElement>('[data-campos]').innerHTML =
          '<p style="margin:0 0 10px;font-size:13px;line-height:1.5">'
          + 'Insere um <strong>Diagrama CUDA</strong> editável direto na folha e no inspetor: '
          + 'grid e blocos em 1D, 2D ou 3D, destaque de threads/blocos, validação de limites (<code>i &lt; N</code>) e exportação vetorial em PDF/LaTeX.</p>'
          + '<p style="margin:0;font-size:12px;opacity:.75">Após inserir, clique no diagrama ou abra o Inspetor para ajustar dimensões, tamanho do problema e destaques.</p>';
        el<HTMLElement>('[data-previa-documento]').innerHTML =
          '<svg viewBox="0 0 320 120" role="img" aria-label="Prévia esquemática de um Diagrama CUDA" style="width:100%;max-width:320px;display:block;margin:8px auto">'
          + '<text x="12" y="16" font-size="10" fill="#475569" font-family="ui-monospace,monospace">i = blockIdx.x × blockDim.x + threadIdx.x</text>'
          + '<rect x="12" y="28" width="138" height="74" rx="5" fill="#f8fafc" stroke="#94a3b8"/>'
          + '<text x="18" y="42" font-size="10" font-weight="600" fill="#334155">blockIdx=(0)</text>'
          + '<rect x="18" y="48" width="38" height="44" rx="3" fill="#dbeafe" stroke="#2563eb"/>'
          + '<text x="37" y="73" font-size="10" text-anchor="middle" fill="#1e3a8a">t0</text>'
          + '<rect x="62" y="48" width="38" height="44" rx="3" fill="#eff6ff" stroke="#3b82f6"/>'
          + '<text x="81" y="73" font-size="10" text-anchor="middle" fill="#1e3a8a">t1</text>'
          + '<rect x="106" y="48" width="38" height="44" rx="3" fill="#eff6ff" stroke="#3b82f6"/>'
          + '<text x="125" y="73" font-size="10" text-anchor="middle" fill="#1e3a8a">t2</text>'
          + '<rect x="168" y="28" width="138" height="74" rx="5" fill="#f8fafc" stroke="#94a3b8"/>'
          + '<text x="174" y="42" font-size="10" font-weight="600" fill="#334155">blockIdx=(1)</text>'
          + '<rect x="174" y="48" width="38" height="44" rx="3" fill="#eff6ff" stroke="#3b82f6"/>'
          + '<text x="193" y="73" font-size="10" text-anchor="middle" fill="#1e3a8a">t0</text>'
          + '<rect x="218" y="48" width="38" height="44" rx="3" fill="#eff6ff" stroke="#3b82f6"/>'
          + '<text x="237" y="73" font-size="10" text-anchor="middle" fill="#1e3a8a">t1</text>'
          + '<rect x="262" y="48" width="38" height="44" rx="3" fill="#f1f5f9" stroke="#94a3b8" stroke-dasharray="3 2"/>'
          + '<text x="281" y="73" font-size="9" text-anchor="middle" fill="#64748b">fora</text>'
          + '</svg>'
          + '<div class="nuvem-legenda">Bloco nativo <strong>Diagrama CUDA</strong> — editável direto na folha.</div>';
        el<HTMLElement>('[data-previa-bloco]').textContent = JSON.stringify({ T: 'diagrama-cuda', d: { dimGrid: '1D', dimBloco: '1D', gridX: '2', blocoX: '3', n: '5' } }, null, 2);
        el<HTMLButtonElement>('[data-inserir]').disabled = false;
        return;
      }
      el<HTMLElement>('[data-previa-bloco]').textContent = '';
      el<HTMLElement>('[data-previa-documento]').innerHTML = '<div class="vazio">Gerando a prévia…</div>';
      el<HTMLButtonElement>('[data-inserir]').disabled = true;
      montarFormulario(item);
      void prever({ forcar: true });
    });
  }

  function montarFormulario(item: ItemCapacidade): void {
    const caixa = el<HTMLElement>('[data-campos]');
    caixa.innerHTML = '';
    controles = [];

    for (const campo of Array.isArray(item.campos) ? item.campos : []) {
      const div = document.createElement('div');
      div.className = 'campo';
      div.dataset.caixa = campo.nome;
      const label = document.createElement('label');
      label.textContent = `${String(campo.nome).replace(/_/g, ' ')}${campo.obrigatorio ? ' *' : ''}`;
      label.title = campo.nome;
      div.appendChild(label);

      const controle = montarControle(campo, campo.padrao, {
        aoMudar: () => agendar(),
        // O dicionário depende do campo `tipo`, que já foi montado (a ordem do
        // catálogo garante isso). Sem achá-lo, o widget cai nos subcampos fixos.
        controleDe: (nome) => controles.find((c) => c.nome === nome)?.controle ?? null,
      });
      div.appendChild(controle.elemento);

      const ajuda = [campo.formato, campo.descricao].filter(Boolean).join(' · ');
      if (ajuda) {
        const small = document.createElement('small');
        small.textContent = ajuda;
        div.appendChild(small);
      }
      caixa.appendChild(div);
      controles.push({ nome: campo.nome, controle, campo });
      if (campo.widget === 'rotacao') {
        rotacaoControle = controle as ControleDeCampo & { definir?: (r: readonly number[]) => void };
      }
    }

    if (!controles.length) {
      caixa.innerHTML = '<div class="vazio">Este recurso não pede nenhum dado.</div>';
    }
    el<HTMLElement>('[data-erros]').textContent = '';
  }

  /** Lê os controles e devolve os valores tipados + as mensagens do que falta. */
  function lerControles(): { valores: Record<string, unknown>; erros: string[] } {
    const valores: Record<string, unknown> = {};
    for (const { nome, controle, campo } of controles) {
      let valor: unknown;
      try {
        valor = controle.obter();
      } catch {
        // Um widget que estoura não pode derrubar a prévia inteira.
        continue;
      }
      // Um `lista_objetos` sai da grade como listas de listas: aqui vira
      // `[{peso, nota}]`, que é o que o serviço espera.
      if (campo.widget === 'lista_objetos' && Array.isArray(valor)) {
        valores[nome] = objetosDaLinha(valor, campo);
        continue;
      }
      valores[nome] = valor;
    }
    const erros = validarValores(escolhido, valores);
    return { valores, erros };
  }

  /** Marca no formulário os campos que o serviço recusou. */
  function marcarErros(mensagens: string[]): void {
    for (const caixa of el<HTMLElement>('[data-campos]').querySelectorAll('.campo-erro')) {
      caixa.classList.remove('campo-erro');
    }
    for (const pequeno of el<HTMLElement>('[data-campos]').querySelectorAll('small.erro')) pequeno.remove();
    const chaves = mensagens.map((m) => /"([^"]+)"/.exec(m)?.[1] ?? '');
    controles.forEach((c, i) => {
      if (!chaves.includes(c.nome)) return;
      const caixa = el<HTMLElement>('[data-campos]').children[i] as HTMLElement | undefined;
      if (!caixa) return;
      caixa.classList.add('campo-erro');
      const aviso = document.createElement('small');
      aviso.className = 'erro';
      aviso.textContent = mensagens.find((m) => m.includes(`"${c.nome}"`)) ?? '';
      caixa.appendChild(aviso);
    });
  }

  function agendar(atraso = 500): void {
    // A resposta anterior já perdeu a validade durante a espera pelo próximo pedido.
    sequencia++;
    el<HTMLButtonElement>('[data-inserir]').disabled = true;
    cancelarAgendamento();
    const estado = el<HTMLElement>('[data-previa-estado]');
    estado.textContent = 'atualizando…';
    timer = window.setTimeout(() => { void prever(); }, atraso);
  }

  function cancelarAgendamento(): void {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  }

  /** `POST` numa rota da nuvem, com o mesmo tratamento de erro em todo lugar. */
  async function pedir(url: string, corpo: unknown): Promise<Response> {
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(corpo),
    });
  }

  /** O que o formulário diz AGORA: o corpo do pedido, o formato e a assinatura. */
  interface Preparo {
    corpo: Record<string, unknown>;
    formato: string;
    /** Capacidade + formato + entradas: é o que decide se a consulta ainda vale. */
    assinatura: string;
  }

  /**
   * Lê o formulário e monta o pedido — SEM falar com o serviço.
   *
   * Existe separado do `calcular` porque a assinatura precisa ser conhecida
   * ANTES da rede: era este o defeito da primeira versão, que só comparava a
   * assinatura depois das duas chamadas e por isso não economizava nenhuma.
   * Numa matriz editada célula a célula, isso virava oito `stats/correlacao`
   * seguidos para o mesmo conteúdo (ver `testes/nuvem/modal-recursos.py`).
   *
   * Devolve `null` quando há erro de preenchimento — e aí quem chama já mostrou
   * a mensagem.
   */
  function preparar(): Preparo | null {
    const item = escolhido;
    if (!item) return null;
    const { valores, erros } = lerControles();
    if (erros.length) {
      el<HTMLElement>('[data-erros]').textContent = erros.join('\n');
      marcarErros(erros);
      el<HTMLElement>('[data-previa-estado]').textContent = 'corrija os campos destacados';
      return null;
    }
    el<HTMLElement>('[data-erros]').textContent = '';
    const corpo = corpoDaRequisicao(item, valores);
    const formato = el<HTMLSelectElement>('[data-formato]').value;
    return { corpo, formato, assinatura: `${item.id}|${formato}|${JSON.stringify(corpo)}` };
  }

  /**
   * Consulta o serviço e monta tudo o que a prévia e a inserção precisam.
   *
   * São DUAS chamadas por consulta, e elas são de propósito:
   *
   *   1. a capacidade em si (que devolve imagem, JSON ou geometria);
   *   2. `/apresentar`, que transforma o resultado no BLOCO do projeto.
   *
   * A alternativa — o painel decidir o bloco pelo formato do JSON — é
   * exatamente o que o mockup fazia, e é o que este painel abandonou: quem
   * conhece a forma do resultado de cada capacidade é quem o produziu.
   */
  async function calcular(preparo: Preparo): Promise<Consulta | null> {
    const seq = sequencia;
    function mostrarErro(mensagem: string): void {
      if (seq === sequencia) el<HTMLElement>('[data-erros]').textContent = mensagem;
    }
    const item = escolhido;
    if (!item) return null;
    const url = urlDaCapacidade(item);
    if (!url) {
      mostrarErro('Este recurso não declara rota.');
      return null;
    }
    const { corpo, formato, assinatura } = preparo;

    let resultado: unknown = null;
    let imagem: Blob | null = null;
    let cena: Cena | null = null;

    if (item.id.startsWith('3d.')) {
      // A capacidade `3d.*` devolve um PNG de um ângulo fixo. O que o editor
      // quer é a GEOMETRIA, para desenhar aqui e fotografar o ângulo que o
      // usuário escolheu — e é ela que fica guardada no bloco.
      const resposta = await pedir(`${PREFIXO_NUVEM}/3d/geometria`, { tipo: item.id.slice(3), ...corpo });
      if (!resposta.ok) {
        mostrarErro(mensagemDeErro(resposta.status, await resposta.text()));
        return null;
      }
      cena = ((await resposta.json()) as { cena?: Cena }).cena ?? null;
    } else {
      const resposta = await pedir(url, corpo);
      const tipo = resposta.headers.get('content-type') || '';
      if (!resposta.ok) {
        mostrarErro(mensagemDeErro(resposta.status, await resposta.text()));
        return null;
      }
      // Quem decide o que fazer com o corpo é o Content-Type REAL (e o
      // `item.figura` desempata) — ver `classificarResposta`. O SVG é o caso
      // que importa: `POST /api/imagens` o recusa, então ele é rasterizado aqui.
      const classe = classificarResposta(item, tipo);
      if (classe === 'imagem-png') {
        imagem = await resposta.blob();
      } else if (classe === 'imagem-svg') {
        imagem = await rasterizarSvg(await resposta.text());
      } else if (classe === 'json') {
        const dados = await resposta.json();
        // Algumas capacidades devolvem o payload na raiz, sem envelope.
        resultado = (dados as { resultado?: unknown })?.resultado ?? dados;
      } else {
        mostrarErro(mensagemDeErro(
          item.figura ? 502 : resposta.status,
          'O serviço não devolveu nem imagem nem dados reconhecíveis.',
        ));
        return null;
      }
    }

    const respostaAp = await pedir(`${PREFIXO_NUVEM}/apresentar`, {
      capacidade: item.id, resultado, corpo, formato,
    });
    if (!respostaAp.ok) {
      mostrarErro(mensagemDeErro(respostaAp.status, await respostaAp.text()));
      return null;
    }
    const apresentacao = ((await respostaAp.json()) as { apresentacao?: Apresentacao }).apresentacao ?? null;
    return { apresentacao, imagem, cena, corpo, assinatura };
  }

  async function prever({ forcar = false } = {}): Promise<void> {
    cancelarAgendamento();
    const estado = el<HTMLElement>('[data-previa-estado]');
    const papel = el<HTMLElement>('[data-previa-documento]');
    const botaoInserir = el<HTMLButtonElement>('[data-inserir]');
    const seq = ++sequencia;

    try {
      const preparo = preparar();
      if (!preparo) {
        botaoInserir.disabled = true;
        limparPrevia();
        consulta = null;
        papel.innerHTML = '<div class="vazio">Corrija os campos destacados.</div>';
        return;
      }
      // A guarda vem ANTES da rede: nada mudou desde a última consulta, então
      // não há por que gastar duas chamadas (e cota) para desenhar o mesmo.
      if (!forcar && consulta && preparo.assinatura === consulta.assinatura) {
        botaoInserir.disabled = false;
        estado.textContent = 'prévia atualizada';
        return;
      }
      botaoInserir.disabled = true;
      estado.textContent = 'gerando…';

      const nova = await calcular(preparo);
      // Chegou tarde: outra prévia foi pedida depois desta.
      if (seq !== sequencia) return;
      if (!nova) {
        limparPrevia();
        consulta = null;
        papel.innerHTML = '<div class="vazio">Não foi possível gerar a prévia.</div>';
        return;
      }
      consulta = nova;
      desenharPrevia(nova);
      botaoInserir.disabled = false;
      estado.textContent = 'prévia atualizada';
    } catch (erro) {
      if (seq !== sequencia) return;
      limparPrevia();
      consulta = null;
      papel.innerHTML = `<div class="vazio">Erro na prévia: ${esc(erro instanceof Error ? erro.message : String(erro))}</div>`;
      estado.textContent = 'falha na consulta';
    }
  }

  /**
   * Desenha a prévia do que vai para o documento.
   *
   * A ordem é a mesma da inserção, de propósito: o que se vê aqui é o bloco que
   * vai entrar — inclusive quando o serviço prometeu figura e não mandou imagem
   * (aí a prévia mostra a TABELA, que é o que será inserido).
   */
  function desenharPrevia(atual: Consulta): void {
    // Trocar a prévia (inclusive de um 3D para outro, ou para imagem/tabela)
    // tem de soltar o palco anterior: contexto WebGL vivo é vazamento na GPU.
    limparPrevia();
    const papel = el<HTMLElement>('[data-previa-documento]');
    papel.innerHTML = '';
    const ap = atual.apresentacao;
    const legenda = String((ap?.bloco?.d as Record<string, unknown> | undefined)?.legenda ?? '');
    const credito = String((ap?.bloco?.d as Record<string, unknown> | undefined)?.credito ?? '');

    if (atual.cena) {
      visualizador = criarVisualizador3D();
      visualizador.definir(atual.cena, rotacaoControle?.obter?.());
      // O arrasto manda de volta para os controles: sem isto, o ângulo enviado
      // ao serviço seria o do formulário, e não o que está na tela.
      visualizador.aoGirar = (rotacao) => {
        rotacaoControle?.definir?.(rotacao);
        // O retrato passa a ser outro: a próxima inserção usa o ângulo novo, e
        // a assinatura precisa mudar para a prévia não ser reaproveitada.
        if (consulta) consulta.assinatura = '';
      };
      papel.appendChild(visualizador.elemento);
      papel.insertAdjacentHTML('beforeend', `<div class="nuvem-legenda">Figura — ${esc(legenda)}`
        + `${credito ? ` Fonte: ${esc(credito)}` : ''}<br><small>Arraste para girar: o retrato do PDF sai deste ângulo.</small></div>`);
      el<HTMLElement>('[data-previa-bloco]').textContent = JSON.stringify(atual.apresentacao?.bloco ?? {}, null, 2);
      return;
    }

    if (atual.imagem) {
      const src = previaUrl.definir(atual.imagem);
      papel.innerHTML = `<img alt="${esc(legenda || 'Prévia do recurso')}" src="${src}">`
        + `<div class="nuvem-legenda">Figura — ${esc(legenda)}${credito ? ` Fonte: ${esc(credito)}` : ''}</div>`;
      el<HTMLElement>('[data-previa-bloco]').textContent = JSON.stringify(atual.apresentacao?.bloco ?? {}, null, 2);
      return;
    }

    const bloco = blocoDaApresentacao(escolhido, ap, atual.corpo, new Date().toISOString());
    if (!bloco) {
      papel.innerHTML = '<div class="vazio">O serviço não devolveu um bloco para este resultado.</div>';
      return;
    }

    if (precisaDeImagem(bloco.tipo) && !atual.imagem) {
      // Figura prometida sem imagem: em vez de inserir um caminho que não
      // existe (o PDF sairia com um quadro vazio), o painel insere os DADOS.
      const tabela = tabelaDoResultado(ap);
      if (tabela) {
        papel.innerHTML = tabelaHtml(tabela.linhas)
          + `<div class="nuvem-legenda">Tabela — ${esc(legenda)}<br><small>O serviço descreveu uma figura `
          + 'mas não devolveu a imagem; os dados vão como tabela.</small></div>';
        return;
      }
      papel.innerHTML = '<div class="vazio">O serviço prometeu uma figura e não devolveu a imagem.</div>';
      return;
    }

    papel.innerHTML = blocoHtml(bloco.tipo, bloco.dados)
      + `<div class="nuvem-legenda">${rotuloDoTipo(bloco.tipo)} — ${esc(legenda)}`
      + `${credito ? ` Fonte: ${esc(credito)}` : ''}</div>`;
    el<HTMLElement>('[data-previa-bloco]').textContent = JSON.stringify(ap?.bloco ?? {}, null, 2);
  }

  function rotuloDoTipo(tipo: string): string {
    if (tipo === TIPO_BLOCO.TABELA) return 'Tabela';
    if (tipo === TIPO_BLOCO.FIGURA) return 'Figura';
    if (tipo === TIPO_BLOCO.EQUACAO) return 'Equação';
    if (tipo === TIPO_BLOCO.CITACAO) return 'Citação';
    if (tipo === TIPO_BLOCO.LISTA) return 'Lista';
    return 'Texto';
  }

  /** O bloco como HTML simples, só para a prévia — a folha é quem pagina. */
  function blocoHtml(tipo: string, dados: Record<string, unknown>): string {
    if (tipo === TIPO_BLOCO.TABELA) {
      const tabela = dados.tabela as { linhas?: unknown[] } | undefined;
      const linhas = Array.isArray(tabela?.linhas) ? tabela.linhas as unknown[][] : [];
      return linhas.length ? tabelaHtml(linhas) : '<div class="vazio">Tabela sem linhas.</div>';
    }
    if (tipo === TIPO_BLOCO.EQUACAO) {
      return `<p style="font-family:ui-monospace,monospace;text-align:center">${esc(dados.latex ?? '')}</p>`;
    }
    if (tipo === TIPO_BLOCO.CITACAO) {
      return `<blockquote style="margin:0;padding-left:12px;border-left:3px solid #e2e8f0">${esc(dados.texto ?? '')}</blockquote>`;
    }
    if (tipo === TIPO_BLOCO.LISTA) {
      const itens = Array.isArray(dados.itens) ? dados.itens as unknown[] : [];
      return `<ul>${itens.map((i) => `<li>${esc(typeof i === 'object' ? JSON.stringify(i) : i)}</li>`).join('')}</ul>`;
    }
    return `<p>${esc(dados.texto ?? '')}</p>`;
  }

  function tabelaHtml(linhas: unknown[][]): string {
    if (!linhas.length) return '<div class="vazio">Sem dados.</div>';
    const [cabecalho, ...corpo] = linhas;
    return '<table><thead><tr>'
      + cabecalho.map((c) => `<th>${esc(c)}</th>`).join('')
      + '</tr></thead><tbody>'
      + corpo.map((linha) => `<tr>${linha.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')
      + '</tbody></table>';
  }

  // -------------------------------------------------------------------------
  // A inserção
  // -------------------------------------------------------------------------

  async function inserir(): Promise<void> {
    const erros = el<HTMLElement>('[data-erros]');
    const botaoInserir = el<HTMLButtonElement>('[data-inserir]');
    if (!escolhido) return;
    const seqInsercao = sequencia;
    erros.textContent = '';
    botaoInserir.disabled = true;
    if (escolhido.id === ID_CUDA_LOCAL && aoInserirCuda) {
      try {
        await aoInserirCuda();
        if (seqInsercao !== sequencia) return;
        dialogo?.close();
      } catch (erro) {
        if (seqInsercao !== sequencia) return;
        erros.textContent = `Erro ao inserir: ${erro instanceof Error ? erro.message : String(erro)}`;
        botaoInserir.disabled = false;
      }
      return;
    }
    try {
      // Sem consulta fresca (fechou e reabriu, mudou um campo), consulta agora:
      // inserir o resultado de uma consulta velha colocaria no documento um
      // bloco que não corresponde ao formulário na tela.
      if (!consulta) {
        const preparo = preparar();
        if (!preparo) { botaoInserir.disabled = false; return; }
        const nova = await calcular(preparo);
        if (seqInsercao !== sequencia) return;
        if (!nova) { botaoInserir.disabled = false; return; }
        consulta = nova;
      }

      let bloco = blocoDaApresentacao(escolhido, consulta.apresentacao, consulta.corpo, new Date().toISOString());
      if (!bloco && !consulta.cena) {
        erros.textContent = 'O serviço não devolveu um bloco para este resultado.';
        botaoInserir.disabled = false;
        return;
      }

      // Imagem: a cena 3D tem prioridade — é ela que o usuário acabou de
      // posicionar, e o retrato precisa sair do ângulo que está na tela.
      let arquivo: Blob | null = null;
      let nome = 'recurso-de-nuvem.png';
      if (consulta.cena && visualizador) {
        arquivo = await visualizador.retrato();
        if (seqInsercao !== sequencia) return;
        nome = 'objeto-3d.png';
        bloco = {
          tipo: TIPO_BLOCO.OBJETO_3D,
          dados: { ...(bloco?.dados ?? {}), cena: consulta.cena },
        };
      } else if (consulta.imagem) {
        arquivo = consulta.imagem;
        nome = 'figura-de-nuvem.png';
      }

      // Figura prometida sem imagem: os dados viram tabela, em vez de um
      // caminho de arquivo que ninguém gerou.
      if (bloco && precisaDeImagem(bloco.tipo) && !arquivo) {
        const tabela = tabelaDoResultado(consulta.apresentacao);
        if (!tabela || !bloco) {
          erros.textContent = 'O serviço prometeu uma figura e não devolveu a imagem.';
          botaoInserir.disabled = false;
          return;
        }
        const legenda = String((consulta.apresentacao?.bloco?.d as Record<string, unknown> | undefined)?.legenda ?? '');
        bloco = {
          tipo: TIPO_BLOCO.TABELA,
          dados: {
            tabela,
            legenda: legenda || 'Dados do recurso de nuvem.',
            credito: CREDITO_PADRAO,
            etiqueta: '',
            listrada: true,
            nuvem: bloco.dados.nuvem,
          },
        };
      }

      if (precisaDeImagem(bloco?.tipo) && arquivo) {
        if (avisoRapido) avisoRapido('Salvando a imagem no projeto…');
        const caminho = await guardarImagem(new File([arquivo], nome, { type: arquivo.type || 'image/png' }));
        if (seqInsercao !== sequencia) return;
        if (!caminho) {
          erros.textContent = 'A imagem não pôde ser guardada no projeto.';
          botaoInserir.disabled = false;
          return;
        }
        bloco!.dados.imagem = caminho;
      }

      if (!bloco) {
        erros.textContent = 'O serviço não devolveu um bloco para este resultado.';
        botaoInserir.disabled = false;
        return;
      }

      const indice = indiceInsercao(st.doc.blocks, st.selecao);
      const novoId = st.insertBlockAt(indice, bloco.tipo, bloco.dados);
      renderizar({ inspetor: true });
      const elemento = novoId ? document.querySelector(`[data-id="${novoId}"]`) : null;
      if (elemento && rolarAteBloco) rolarAteBloco(elemento, 'smooth');
      if (avisoRapido) avisoRapido(`${rotuloDoTipo(bloco.tipo)} inserido no documento`);
      dialogo?.close();
    } catch (erro) {
      if (seqInsercao !== sequencia) return;
      erros.textContent = `Erro ao inserir: ${erro instanceof Error ? erro.message : String(erro)}`;
      botaoInserir.disabled = false;
    }
  }

  // -------------------------------------------------------------------------
  // Abrir
  // -------------------------------------------------------------------------

  /**
   * Lê o catálogo de capacidades.
   *
   * Devolve `null` quando a instalação é self-host (o backend responde 403/404
   * em `/api/cloud/v1/*`): isso NÃO é erro, é o modo normal do editor offline —
   * o painel avisa e segue vivo em vez de derrubar o boot.
   */
  async function carregarCatalogo(): Promise<ItemCapacidade[] | null> {
    try {
      const resposta = await fetch(`${PREFIXO_NUVEM}/capacidades`, {
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      });
      if (!resposta.ok) return null;
      const dados = await resposta.json();
      return Array.isArray(dados?.capacidades) ? (dados.capacidades as ItemCapacidade[]) : [];
    } catch {
      return null;
    }
  }

  async function abrir(): Promise<void> {
    if (!dialogo) {
      dialogo = montarDialogo();
      document.body.appendChild(dialogo);
    }
    if (!dialogo.open) dialogo.showModal();
    mostrarInicial();
    if (catalogo === null) {
      el<HTMLElement>('[data-corpo]').innerHTML = '<div class="vazio" style="padding:20px">Carregando recursos…</div>';
      const nuvem = await carregarCatalogo();
      const locais = aoInserirCuda ? [ITEM_CUDA_LOCAL] : [];
      if (nuvem === null && !locais.length) {
        el<HTMLElement>('[data-corpo]').innerHTML = '<div class="vazio" style="padding:20px">'
          + 'Recursos científicos indisponíveis nesta instalação (modo self-host).</div>';
        el<HTMLElement>('[data-contagem]').textContent = '';
        return;
      }
      catalogo = [...locais, ...(nuvem ?? [])];
      comAlturaAnimada(() => desenharLista(''));
    }
    el<HTMLInputElement>('[data-busca]').focus();
  }
  abrirDialogo = () => { void abrir(); };
  botao.addEventListener('click', abrirDialogo);

  return { abrir: abrirDialogo };
}
