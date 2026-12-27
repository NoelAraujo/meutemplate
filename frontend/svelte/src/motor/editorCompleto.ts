import htmlEditor from '../../../editor.html?raw';
import '../../../css/artbook.css';
import '../../../css/fontes-inline.css';
import '../../../css/atividade.css';
import '../../../css/atividade-resposta.css';
import '../../../css/atividade-folha.css';
import '../../../css/folha-barra.css';
import '../../../css/comparar-versoes.css';
import '../../../css/cronograma.css';
import '../../../css/linha-tempo.css';
import '../../../css/ui.css';
import '../../../css/inspetor.css';
import '../../../css/mobile-editor.css';
import '../../../css/foco-ambiente.css';
import '../../../css/foco-controles.css';
import '../../../css/foco-inserir.css';
import '../../../css/modo-sugerir.css';
import '../../../css/fluxo-revisao.css';
import '../../../css/imagens-reparo.css';
import '../../../src/ui/modo-orientador.css';
import '../../../src/ui/redacao-metricas.css';
import '../../../css/ribbon-editor.css';
import '../../../css/aparencia-editor.css';
import '../../../css/bancada.css';
import '../../../css/abertura-paginas.css';
import '../../../css/reguas-pagina.css';
import academicoUrl from '../../../css/academico.css?url';
import itaUrl from '../../../css/tg-ita.css?url';
import fapespUrl from '../../../css/fapesp.css?url';
import unipUrl from '../../../css/tcc-unip.css?url';
import teseItaUrl from '../../../css/tese-ita.css?url';
import teseUnifespUrl from '../../../css/tese-unifesp.css?url';
import uspIfscUrl from '../../../css/usp-ifsc.css?url';
import paginaLimpaUrl from '../../../css/pagina-limpa.css?url';
import roseUrl from '../../../css/rose-editorial.css?url';
import roseCompactoUrl from '../../../css/rose-editorial-14x21.css?url';
import nuwellUrl from '../../../css/nuwell-report.css?url';
import posterBaseUrl from '../../../css/poster-base.css?url';
import posterClassicoUrl from '../../../css/poster-classico.css?url';
import posterModularUrl from '../../../css/poster-modular.css?url';
import posterEditorialUrl from '../../../css/poster-editorial.css?url';
import posterDadosUrl from '../../../css/poster-dados.css?url';

// O HTML e os módulos são os mesmos do editor principal. Svelte controla a
// montagem; o runtime existente controla seus nós e o documento. Nunca montar
// o adaptador mínimo ou a folha demonstrativa sobre este mesmo estado.
// Reserva a mesma faixa durante o carregamento dos comandos do motor.
const categoriasIniciais = `<nav class="ribbon-categorias" aria-busy="true" aria-label="Categorias de ferramentas">${['Arquivo','Início','Inserir','Layout','Revisão','Exibir','Aparência','IA'].map(nome => `<button type="button" disabled aria-pressed="${nome === 'Início'}">${nome}</button>`).join('')}</nav>`;
const ESPACO_DA_BARRA = '<span class="espaco"></span>';
const ribbonInicial = `<section id="ribbon-carregando" class="ribbon-editor" aria-busy="true" aria-label="Carregando ferramentas">
  <div class="ribbon-faixa-shell"><div class="ribbon-faixa"><div class="ribbon-grupo iluminado"><span class="ribbon-grupo-titulo">Carregando ferramentas…</span></div></div></div>
</section>`;

const PONTO_DE_MONTAGEM_DA_CONTA = 'conta-editor-svelte';

/** Corpo do index.html original, sem scripts e com o encaixe da conta. */
function extrairMarkupDoEditor(htmlCompleto: string): string {
  const corpo = htmlCompleto.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || '';
  return corpo
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(ESPACO_DA_BARRA, `${categoriasIniciais}${ESPACO_DA_BARRA}`)
    .replace('</header>', `<div id="${PONTO_DE_MONTAGEM_DA_CONTA}"></div><div id="voz-editor-svelte"></div></header>${ribbonInicial}`);
}

export const markupEditor = extrairMarkupDoEditor(htmlEditor);

async function carregarCssPerfil(caminho: string, url: string): Promise<void> {
  let link = document.querySelector<HTMLLinkElement>(`link[data-perfil-css="${caminho}"]`);
  if (link?.dataset.carregado === 'sim') return;
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    link.dataset.perfilCss = caminho;
  }
  await new Promise<void>((resolve, reject) => {
    link.onload = () => { link.dataset.carregado = 'sim'; resolve(); };
    link.onerror = () => { link.remove(); reject(new Error(`Não foi possível carregar ${caminho}`)); };
    document.head.append(link);
  });
}

function carregarCssMathlive(): Promise<void> {
  const caminho = '/vendor/mathlive/mathlive-static.css';
  let link = document.querySelector<HTMLLinkElement>('link[data-mathlive-css]');
  if (link?.dataset.carregado === 'sim') return Promise.resolve();
  if (!link) {
    link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = caminho;
    link.dataset.mathliveCss = 'sim';
  }
  return new Promise<void>((resolve, reject) => {
    link.onload = () => { link.dataset.carregado = 'sim'; resolve(); };
    link.onerror = () => { link.remove(); reject(new Error(`Não foi possível carregar ${caminho}`)); };
    document.head.append(link);
  });
}

let boot: Promise<void> | null = null;
export function iniciarEditorCompleto(): Promise<void> {
  // O runtime atual tem handlers globais: sua montagem é única durante a
  // vida da aplicação. Abrir menus/modais nunca remonta o editor.
  return boot ||= (async () => {
    // O CSS dos perfis NÃO bloqueia o boot: `prepararEstilosDoPerfil` (app.ts)
    // espera pela folha do perfil ativo antes de desenhar, e acha o <link> já
    // criado aqui. Só o MathLive e a base acadêmica seguram a subida.
    const emSegundoPlano = [
      ['css/fapesp.css', fapespUrl], ['css/tg-ita.css', itaUrl], ['css/tcc-unip.css', unipUrl],
      ['css/tese-ita.css', teseItaUrl], ['css/tese-unifesp.css', teseUnifespUrl],
      ['css/usp-ifsc.css', uspIfscUrl], ['css/pagina-limpa.css', paginaLimpaUrl],
      ['css/rose-editorial.css', roseUrl], ['css/rose-editorial-14x21.css', roseCompactoUrl],
      ['css/nuwell-report.css', nuwellUrl],
      ['css/poster-base.css', posterBaseUrl], ['css/poster-classico.css', posterClassicoUrl],
      ['css/poster-modular.css', posterModularUrl], ['css/poster-editorial.css', posterEditorialUrl],
      ['css/poster-dados.css', posterDadosUrl],
    ] as const;
    for (const [caminho, url] of emSegundoPlano) carregarCssPerfil(caminho, url).catch(() => {});
    // Os <link> já estão no DOM (é isso que o app.ts procura); a espera pelas
    // folhas acontece em paralelo com o download do JS, não antes dele.
    const folhasBase = Promise.all([carregarCssPerfil('css/academico.css', academicoUrl), carregarCssMathlive()]);
    // Os módulos abaixo não dependem uns dos outros: o download começa junto e a
    // ordem de avaliação segue a de antes (cada `await` espera o seu).
    await import('../../../src/bancada.ts');
    await import('../../../src/app.ts');
    const modulos = [
      import('../../../src/ui/mobile-editor.mts'),
      import('../../../src/ui/editar-com-ia.mts'),
      import('../../../src/ui/menus-barra.mts'),
      import('../../../src/ui/revisao-citacoes.mts'),
      import('../../../src/ui/auditoria-bibliografia.mts'),
      import('../../../src/ui/navegador-paginas.mts'),
      import('../../../src/ui/figura-plot.mts'),
      // As três abas são montadas pelo shell Svelte (incluindo Inspetor).
      import('../../../src/ui/empilhar-pretextuais.mts'),
      import('../../../src/ui/tooltip-campos.mts'),
      import('../../../src/ui/comodidades-campos.mts'),
    ];
    const bancadaInterface = import('../../../src/ui/bancada-interface.ts');
    for (const m of modulos) await m;
    await folhasBase;
    (await bancadaInterface).iniciarInterfaceBancada();
  })();
}
